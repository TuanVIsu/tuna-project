// routes/courses.routes.js — [GHEP1] Môn học ghép: SV học vượt, học lại, cải thiện cùng lớp khác, hoặc đã học/được miễn.
// SV gửi yêu cầu -> không trùng giờ thì tự duyệt, trùng giờ thì chờ admin [DTC1] -> lịch của SV tự thêm buổi của lớp học cùng và ẩn buổi cùng môn ở lớp gốc (rules/facts.js coursePlan).
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError');
const { requireAdmin, requireUser, getAuthUserId } = require('../middlewares/auth');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimit');
const { cleanText } = require('../utils/validate');
const { logAdmin } = require('../utils/audit');
const { CLASS_SESSIONS_SQL, ownScheduleFilter } = require('../rules/facts');

const REASONS = { hoc_vuot: 'Học vượt', hoc_lai: 'Học lại', cai_thien: 'Cải thiện', da_hoc: 'Đã học hoặc được miễn' };
const MAX_COURSES = 20;
const TODAY_VN = `(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
const writeLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 30, keyFn: byUserOrIp, message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau!' });

const COLUMNS = `sc.id, sc.user_id AS "userId", sc.subject_code AS "subjectCode", sc.subject_name AS "subjectName", sc.class_name AS "className",
  sc.reason, sc.status, sc.note, TO_CHAR(sc.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') AS "createdAt",
  (sc.status = 'approved' AND sc.decided_by IS NULL AND sc.decided_at = sc.created_at) AS auto`; // [DTC1] hệ thống tự duyệt ngay lúc gửi

const fail = (res, err, where) => {
  console.error(`Lỗi ${where}:`, err.message);
  res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
};
const httpError = (status, message) => Object.assign(new Error(message), { httpStatus: status });
const readId = (raw) => {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
};

// Môn của từng lớp: từ Khung CTĐT và từ lịch đã xếp. $1 = lớp (viết hoa) hoặc NULL
const CLASS_SUBJECTS_SQL = `(
  SELECT TRIM(class_name) AS class_name, TRIM(major_name) AS major, TRIM(subject_code) AS code, TRIM(subject_name) AS name FROM curriculum_plans
  UNION
  SELECT TRIM(cs.class_name), TRIM(cs.faculty_major), TRIM(cs.code), TRIM(cs.name) FROM ${CLASS_SESSIONS_SQL} cs
)`;

/** Kiểm tra dữ liệu gửi lên và lấy đúng tên/mã môn theo dữ liệu của trường (không tin tên client gõ). */
const readCourse = async (body, userId) => {
  const reason = String(body?.reason || '');
  if (!REASONS[reason]) throw httpError(400, 'Vui lòng chọn lý do!');
  const code = cleanText(body?.subjectCode, 30).toUpperCase();
  const name = cleanText(body?.subjectName, 255);
  if (!code && !name) throw httpError(400, 'Vui lòng chọn môn học!');

  const { rows: users } = await pool.query(
    `SELECT id, name, class_name, (is_verified = TRUE AND verification_status = 'approved') AS approved FROM users WHERE id = $1 AND role = 'student'`,
    [userId]
  );
  const user = users[0];
  if (!user) throw httpError(404, 'Không tìm thấy sinh viên!');
  if (!user.approved) throw httpError(403, 'Hồ sơ chưa được duyệt vào lớp nên chưa thể thêm môn học ghép!');

  const own = String(user.class_name || '').trim();
  const target = reason === 'da_hoc' ? own : cleanText(body?.className, 50);
  if (!target) throw httpError(400, reason === 'da_hoc' ? 'Sinh viên chưa có lớp!' : 'Vui lòng chọn lớp học cùng!');
  if (reason !== 'da_hoc' && target.toUpperCase() === own.toUpperCase()) throw httpError(400, 'Đây là lớp của sinh viên, môn này đã có sẵn trong lịch!');

  const { rows } = await pool.query(
    `SELECT class_name, code, name FROM ${CLASS_SUBJECTS_SQL} x
     WHERE UPPER(x.class_name) = UPPER($1) AND (($2 <> '' AND UPPER(x.code) = $2) OR LOWER(x.name) = LOWER($3))
     ORDER BY (UPPER(x.code) = $2)::int + (LOWER(x.name) = LOWER($3))::int DESC, x.name LIMIT 1`,
    [target, code, name]
  );
  if (!rows[0]) throw httpError(400, `Lớp ${target} không có môn này trong Khung CTĐT hay Thời khóa biểu!`);
  return {
    user,
    subjectCode: rows[0].code || null,
    subjectName: rows[0].name,
    className: reason === 'da_hoc' ? null : rows[0].class_name,
    reason,
    note: cleanText(body?.note, 300) || null,
  };
};

// Số buổi sắp tới của môn ghép trùng giờ với lịch hiện tại của SV (không tính chính môn đó ở lớp gốc) -> để admin và SV cân nhắc
const countClashes = async (userId, c) => {
  if (!c.className) return 0;
  const own = await ownScheduleFilter(userId);
  const n = own.params.length;
  const { rows } = await pool.query(
    `SELECT COUNT(DISTINCT cs.schedule_id)::int AS n FROM ${CLASS_SESSIONS_SQL} cs
     JOIN schedules sch ON sch.specific_date = cs.specific_date AND sch.id <> cs.schedule_id
       AND sch.start_period <= cs.end_period AND sch.end_period >= cs.start_period
     LEFT JOIN curriculum_plans cp ON cp.id = sch.curriculum_plan_id
     WHERE ${own.sql} AND cs.specific_date >= ${TODAY_VN} AND NOT cs.cancelled AND sch.cancelled_at IS NULL
       AND UPPER(TRIM(cs.class_name)) = UPPER($${n + 1})
       AND (UPPER(TRIM(cs.code)) = UPPER($${n + 2}) OR LOWER(TRIM(cs.name)) = LOWER($${n + 3}))
       AND LOWER(TRIM(${own.titleSql})) <> LOWER($${n + 3})
       AND UPPER(TRIM(COALESCE(${own.codeSql}, ''))) <> UPPER($${n + 2})`,
    [...own.params, c.className, c.subjectCode || '-', c.subjectName]
  );
  return rows[0].n;
};
const clashText = (n) => (n ? ` Lưu ý: ${n} buổi trùng giờ với lịch hiện tại.` : '');

// [DTC1] Admin từng từ chối hoặc gỡ môn này của SV thì gửi lại phải chờ admin. Tra nhật ký vì SV hủy yêu cầu là dòng cũ bị xóa.
const LOG_REJECT = 'TỪ CHỐI MÔN HỌC GHÉP';
const LOG_REMOVE = 'GỠ MÔN HỌC GHÉP';
const wasRefused = async (userId, c) => (await pool.query(
  `SELECT 1 FROM admin_audit_logs WHERE action = ANY($1::text[]) AND RIGHT(target, LENGTH($2)) = $2 AND LEFT(details, LENGTH($3)) = $3 LIMIT 1`,
  [[LOG_REJECT, LOG_REMOVE], `(#${userId})`, `${c.subjectName} | `]
)).rows.length > 0;

const saveCourse = async (c, status, decidedBy) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [c.user.id]); // hai yêu cầu cùng lúc không vượt được giới hạn
    const { rows: mine } = await client.query(`SELECT id, status, subject_name, subject_code FROM student_courses WHERE user_id = $1`, [c.user.id]);
    const same = mine.find((m) => m.subject_name.trim().toLowerCase() === c.subjectName.toLowerCase()
      || (c.subjectCode && String(m.subject_code || '').toUpperCase() === c.subjectCode.toUpperCase()));
    if (same && same.status !== 'rejected') {
      throw httpError(409, same.status === 'approved' ? 'Môn này đã có trong danh sách môn học ghép!' : 'Môn này đang chờ duyệt!');
    }
    if (!same && mine.length >= MAX_COURSES) throw httpError(400, `Mỗi sinh viên tối đa ${MAX_COURSES} môn học ghép!`);
    if (same) await client.query('DELETE FROM student_courses WHERE id = $1', [same.id]); // bị từ chối trước đó -> gửi lại
    const { rows } = await client.query(
      `INSERT INTO student_courses (user_id, subject_code, subject_name, class_name, reason, note, status, decided_by, decided_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::varchar, $8::int, CASE WHEN $7::varchar = 'pending' THEN NULL ELSE NOW() END) RETURNING id`,
      [c.user.id, c.subjectCode, c.subjectName, c.className, c.reason, c.note, status, decidedBy]
    );
    await client.query('COMMIT');
    return rows[0].id;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

const handle = (where, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err.httpStatus) return res.status(err.httpStatus).json({ success: false, message: err.message });
    if (err.code === '23505') return res.status(409).json({ success: false, message: 'Môn này đã có trong danh sách môn học ghép!' });
    fail(res, err, where);
  }
};

const describe = (c) => `${c.subjectName}${c.className ? ` | Lớp học cùng: ${c.className}` : ''} | ${REASONS[c.reason]}`;

// Tìm môn + lớp để học cùng: gõ tên môn, mã môn hoặc tên lớp, có dấu hay không dấu đều được.
// scope=own: chỉ môn của lớp mình (báo đã học); scope=other: chỉ lớp khác. className: lớp của SV khi admin tìm hộ.
const plain = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
router.get('/search', requireUser, handle('/courses/search', async (req, res) => {
  const words = plain(String(req.query.q || '').slice(0, 100)).split(/\s+/).filter(Boolean);
  if (words.join('').length < 2) return res.json({ success: true, data: [] });
  const scope = ['own', 'other'].includes(req.query.scope) ? req.query.scope : null;
  const own = scope ? (await pool.query('SELECT UPPER(TRIM(class_name)) AS c FROM users WHERE id = $1', [getAuthUserId(req)])).rows[0]?.c || '' : cleanText(req.query.className, 50).toUpperCase();
  const [subjects, sessions] = await Promise.all([
    pool.query(`SELECT class_name AS "className", MIN(major) AS major, code AS "subjectCode", name AS "subjectName" FROM ${CLASS_SUBJECTS_SQL} x
                WHERE COALESCE(class_name, '') <> '' AND COALESCE(name, '') <> '' GROUP BY class_name, code, name`),
    pool.query(`SELECT UPPER(TRIM(class_name)) AS c, UPPER(TRIM(COALESCE(code, ''))) AS code, TRIM(name) AS name, COUNT(*)::int AS n
                FROM ${CLASS_SESSIONS_SQL} cs WHERE specific_date >= ${TODAY_VN} AND NOT cancelled AND COALESCE(class_name, '') <> '' GROUP BY 1, 2, 3`),
  ]);
  const byClass = new Map();
  sessions.rows.forEach((r) => byClass.set(r.c, [...(byClass.get(r.c) || []), r]));
  const data = subjects.rows
    .filter((r) => {
      const mine = r.className.toUpperCase() === own;
      if ((scope === 'own' || (!scope && own)) && !mine) return false;
      if (scope === 'other' && mine) return false;
      const text = plain(`${r.subjectName} ${r.subjectCode} ${r.className}`);
      return words.every((w) => text.includes(w));
    })
    .map((r) => ({
      ...r,
      upcoming: (byClass.get(r.className.toUpperCase()) || [])
        .filter((x) => (r.subjectCode && x.code === r.subjectCode.toUpperCase()) || plain(x.name) === plain(r.subjectName))
        .reduce((a, x) => a + x.n, 0),
    }))
    .sort((a, b) => (b.upcoming > 0) - (a.upcoming > 0) || a.subjectName.localeCompare(b.subjectName, 'vi') || a.className.localeCompare(b.className))
    .slice(0, 40);
  res.json({ success: true, data });
}));

// ---------------- Quản trị ----------------
router.get('/admin', requireAdmin, handle('/courses/admin', async (req, res) => {
  const userId = req.query.userId === undefined ? null : readId(req.query.userId);
  if (req.query.userId !== undefined && !userId) throw httpError(400, 'Mã sinh viên không hợp lệ!');
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : null;
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}, u.name AS "studentName", u.student_code AS "studentCode", u.class_name AS "studentClass"
     FROM student_courses sc JOIN users u ON u.id = sc.user_id
     WHERE ($1::int IS NULL OR sc.user_id = $1) AND ($2::text IS NULL OR sc.status = $2)
     ORDER BY (sc.status = 'pending') DESC, sc.created_at DESC LIMIT 300`,
    [userId, status]
  );
  for (const r of rows.filter((x) => x.status === 'pending').slice(0, 50)) r.clashes = await countClashes(r.userId, r);
  res.json({ success: true, data: rows });
}));

router.post('/admin', requireAdmin, writeLimiter, handle('/courses/admin', async (req, res) => {
  const userId = readId(req.body?.userId);
  if (!userId) throw httpError(400, 'Mã sinh viên không hợp lệ!');
  const c = await readCourse(req.body, userId);
  const clashes = await countClashes(userId, c);
  const id = await saveCourse(c, 'approved', getAuthUserId(req));
  await logAdmin(req, 'THÊM MÔN HỌC GHÉP', `${c.user.name || 'Sinh viên'} (#${userId})`, describe(c));
  res.json({ success: true, id, clashes, message: `Đã thêm môn ${c.subjectName}.${clashText(clashes)}` });
}));

router.patch('/admin/:id', requireAdmin, handle('/courses/admin/:id', async (req, res) => {
  const id = readId(req.params.id);
  const status = { approve: 'approved', reject: 'rejected' }[req.body?.action];
  if (!id || !status) throw httpError(400, 'Yêu cầu không hợp lệ!');
  // Chỉ xử lý yêu cầu đang chờ: hai admin bấm cùng lúc thì người sau được báo, không ghi đè
  const { rows } = await pool.query(
    `UPDATE student_courses sc SET status = $2, decided_by = $3, decided_at = NOW() FROM users u
     WHERE sc.id = $1 AND u.id = sc.user_id AND sc.status = 'pending' RETURNING ${COLUMNS}, u.name AS "studentName"`,
    [id, status, getAuthUserId(req)]
  );
  const c = rows[0];
  if (!c) throw httpError(409, 'Yêu cầu này đã được xử lý hoặc đã bị hủy!');
  await logAdmin(req, status === 'approved' ? 'DUYỆT MÔN HỌC GHÉP' : LOG_REJECT, `${c.studentName || 'Sinh viên'} (#${c.userId})`, describe(c));
  res.json({ success: true, message: status === 'approved' ? 'Đã duyệt, lịch của sinh viên được cập nhật!' : 'Đã từ chối yêu cầu!' });
}));

router.delete('/admin/:id', requireAdmin, handle('/courses/admin/:id', async (req, res) => {
  const id = readId(req.params.id);
  if (!id) throw httpError(400, 'Yêu cầu không hợp lệ!');
  const { rows } = await pool.query(
    `DELETE FROM student_courses sc USING users u WHERE sc.id = $1 AND u.id = sc.user_id RETURNING ${COLUMNS}, u.name AS "studentName"`,
    [id]
  );
  if (!rows[0]) throw httpError(404, 'Không tìm thấy môn học ghép này!');
  await logAdmin(req, LOG_REMOVE, `${rows[0].studentName || 'Sinh viên'} (#${rows[0].userId})`, describe(rows[0]));
  res.json({ success: true, message: 'Đã gỡ môn học ghép, lịch trở về như lớp gốc!' });
}));

// ---------------- Sinh viên (chỉ dữ liệu của chính mình) ----------------
router.get('/', requireUser, handle('/courses', async (req, res) => {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM student_courses sc WHERE sc.user_id = $1 ORDER BY sc.created_at DESC, sc.id DESC`, [getAuthUserId(req)]);
  res.json({ success: true, data: rows });
}));

router.post('/', requireUser, writeLimiter, handle('/courses', async (req, res) => {
  const userId = getAuthUserId(req);
  const c = await readCourse(req.body, userId);
  let clashes = await countClashes(userId, c);
  const refused = await wasRefused(userId, c);
  let status = clashes || refused ? 'pending' : 'approved';
  const id = await saveCourse(c, status, null);
  // Hai môn trùng giờ nhau gửi cùng lúc: lúc kiểm tra chưa thấy nhau, nên đếm lại sau khi lưu
  if (status === 'approved') {
    clashes = await countClashes(userId, c);
    if (clashes) {
      await pool.query(`UPDATE student_courses SET status = 'pending', decided_at = NULL WHERE id = $1 AND status = 'approved' AND decided_by IS NULL`, [id]);
      status = 'pending';
    }
  }
  const message = status === 'approved' ? (c.className ? `Đã thêm môn ${c.subjectName}, lịch của bạn đã cập nhật.` : `Đã ẩn môn ${c.subjectName} khỏi lịch của bạn.`)
    : clashes ? `Đã gửi yêu cầu. Có ${clashes} buổi trùng giờ với lịch hiện tại nên cần nhà trường duyệt.`
      : 'Đã gửi yêu cầu. Nhà trường từng từ chối hoặc gỡ môn này nên cần duyệt lại.';
  res.json({ success: true, id, status, clashes, message });
}));

router.delete('/:id', requireUser, handle('/courses/:id', async (req, res) => {
  const id = readId(req.params.id);
  if (!id) throw httpError(400, 'Yêu cầu không hợp lệ!');
  const { rowCount } = await pool.query('DELETE FROM student_courses WHERE id = $1 AND user_id = $2', [id, getAuthUserId(req)]);
  if (!rowCount) throw httpError(404, 'Không tìm thấy môn học ghép này!');
  res.json({ success: true, message: 'Đã bỏ môn học ghép.' });
}));

module.exports = router;
