// routes/users.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { notifyProfile, notifyApproved, notifyAdmins } = require('../sockets/chat.socket'); // [CHAT-PRIV3] báo duyệt hồ sơ đúng người
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { requireAdmin, requireUser, getAuthUserId } = require('../middlewares/auth');
const { cleanText } = require('../utils/validate');
const { logAdmin } = require('../utils/audit'); // [AUD1]
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimit');
const { resolveClassInfo, normalizeCohort, cohortKey, splitCohorts } = require('../rules/facts'); // [CL1][KH1][KH2]

const multer = require('multer');
const xlsx = require('xlsx');
const { NEVER_LOGGED_IN_SQL, rowsToText, knownClasses, planImport, saveImport } = require('../utils/studentImport'); // [DS1]
const { isApproved, diffProfile, saveRequest, decideRequest } = require('../utils/profileRequest'); // [HS1]

const listUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(xlsx|xls|csv)$/i.test(file.originalname || '');
    cb(ok ? null : new Error('Chỉ chấp nhận file Excel (.xlsx, .xls, .csv)!'), ok);
  },
});

// 1. LẤY DANH SÁCH SINH VIÊN ĐÃ ĐƯỢC DUYỆT
router.get('/', requireAdmin, async (req, res) => {
  const { search, major, cohort, year, class: classQuery, className } = req.query;
  const classNameFilter = className || classQuery;

  try {
    let query = `
      SELECT 
        u.id, 
        u.zalo_id AS "zaloId", 
        u.name, 
        COALESCE(u.email, '') AS "email",
        u.avatar, 
        u.role, 
        u.student_code AS "studentCode", 
        u.class_name AS "className",
        u.cohort,
        COALESCE(u.total_credits, 0) AS "totalCredits",
        u.faculty,
        COALESCE(u.is_verified, false) AS "isVerified",
        COALESCE(u.verification_status, 'pending') AS "verificationStatus",
        TO_CHAR(u.created_at, 'DD/MM/YYYY') AS "createdAt",
        COALESCE(u.current_streak, 0) AS "currentStreak",
        COALESCE(u.longest_streak, 0) AS "longestStreak",
        ${NEVER_LOGGED_IN_SQL('u')} AS "neverLoggedIn"
      FROM users u
      WHERE u.role = 'student' 
        AND u.is_verified = TRUE 
        AND u.verification_status = 'approved'
    `;
    const params = [];

    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (
        LOWER(u.name) ILIKE $${params.length} 
        OR LOWER(COALESCE(u.student_code, '')) ILIKE $${params.length} 
        OR LOWER(COALESCE(u.class_name, '')) ILIKE $${params.length}
        OR LOWER(COALESCE(u.email, '')) ILIKE $${params.length}
      )`;
    }

    if (major && major !== 'all' && major !== 'Tất cả ngành') {
      params.push(major);
      query += ` AND u.faculty = $${params.length}`;
    }

    if (cohort && cohort !== 'all' && cohort !== 'Tất cả khóa') {
      const cohortDigits = cohort.replace(/\D/g, '');
      if (cohortDigits) {
        params.push(`%${cohortDigits}%`);
        query += ` AND (u.class_name ILIKE $${params.length} OR u.student_code ILIKE $${params.length})`;
      }
    }

    if (classNameFilter && classNameFilter !== 'all') {
      params.push(`%${classNameFilter.trim()}%`);
      query += ` AND u.class_name ILIKE $${params.length}`;
    }

    if (year && year !== 'all') {
      const y = Number(year);
      if (y === 1) query += ` AND COALESCE(u.total_credits, 0) <= 35`;
      else if (y === 2) query += ` AND COALESCE(u.total_credits, 0) BETWEEN 30 AND 75`;
      else if (y === 3) query += ` AND COALESCE(u.total_credits, 0) BETWEEN 70 AND 115`;
      else if (y === 4) query += ` AND COALESCE(u.total_credits, 0) >= 110`;
    }

    query += ` ORDER BY u.created_at DESC`;

    const { rows } = await pool.query(query, params);
    res.json({ success: true, total: rows.length, data: rows });
  } catch (error) {
    console.error('Lỗi users.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// 2. LẤY DANH SÁCH CHỜ DUYỆT (PENDING / REJECTED)
router.get('/pending', requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT 
        u.id, 
        u.zalo_id AS "zaloId", 
        u.name, 
        COALESCE(u.email, '') AS "email",
        u.avatar, 
        u.student_code AS "studentCode", 
        u.class_name AS "className",
        u.cohort,
        COALESCE(u.total_credits, 0) AS "totalCredits",
        u.faculty,
        COALESCE(u.is_verified, false) AS "isVerified",
        COALESCE(u.verification_status, 'pending') AS "verificationStatus",
        TO_CHAR(u.created_at, 'DD/MM/YYYY HH24:MI') AS "createdAt",
        COALESCE(u.current_streak, 0) AS "currentStreak",
        COALESCE(u.longest_streak, 0) AS "longestStreak",
        CASE WHEN u.profile_request->>'status' = 'pending' THEN u.profile_request END AS "profileRequest"
       FROM users u
       WHERE (u.verification_status = 'pending' OR u.verification_status = 'rejected' OR u.is_verified = FALSE
              OR u.profile_request->>'status' = 'pending')
         AND u.role = 'student'
       ORDER BY COALESCE((u.profile_request->>'at')::timestamptz, u.created_at) DESC`
    );
    // [SC2][CL1] Lớp thuộc ngành/khóa nào theo CTĐT + lịch trường -> Admin đối chiếu trước khi duyệt
    const cache = new Map();
    for (const r of rows) {
      const key = String(r.profileRequest?.changes.className || r.className || '').trim().toUpperCase(); // [HS1] đối chiếu lớp SV xin chuyển tới
      if (!cache.has(key)) cache.set(key, await resolveClassInfo(key));
      const info = cache.get(key);
      r.classKnown = info.known;
      r.classMajors = info.majors.length ? info.majors.join(' | ') : null;
      r.classCohorts = info.cohorts.length ? info.cohorts.join(' | ') : null;
    }
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Lỗi users.routes:', err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err) });
  }
});

// [KH1] Danh mục cho form hồ sơ SV: ngành đang hoạt động + các khóa nhà trường đã khai (Ngành, Khung CTĐT, lịch trường).
// cohortsByMajor[ngành] = khóa của riêng ngành đó; ngành không có -> form hiện tất cả khóa.
router.get('/profile-options', requireUser, async (req, res) => {
  try {
    const [majorsRes, pairsRes] = await Promise.all([
      pool.query(`SELECT DISTINCT TRIM(major_name) AS name FROM faculty_majors
                  WHERE COALESCE(is_active, true) = TRUE AND major_name IS NOT NULL AND TRIM(major_name) <> '' ORDER BY name`),
      pool.query(`SELECT TRIM(m) AS major, c AS cohort FROM (
                    SELECT major_name AS m, applied_cohort AS c FROM faculty_majors WHERE COALESCE(is_active, true) = TRUE
                    UNION SELECT major_name, cohort FROM curriculum_plans
                    UNION SELECT faculty_major, cohort FROM schedules WHERE schedule_scope = 'academic'
                  ) x WHERE m IS NOT NULL AND TRIM(m) <> '' AND c IS NOT NULL`),
    ]);
    const majors = majorsRes.rows.map((r) => r.name);
    const byKey = new Map(majors.map((m) => [m.toLowerCase(), m]));
    const all = new Set();
    const perMajor = {};
    // [KH2] applied_cohort của ngành có thể là danh sách "K22, K23, KHÓA 2024" -> tách từng khóa
    pairsRes.rows.forEach((r) => {
      const m = byKey.get(String(r.major).toLowerCase());
      splitCohorts(r.cohort).forEach((c) => {
        const k = normalizeCohort(c);
        if (!k) return;
        all.add(k);
        if (m) (perMajor[m] = perMajor[m] || new Set()).add(k);
      });
    });
    const sortDesc = (set) => [...set].sort((a, b) => Number(cohortKey(b)) - Number(cohortKey(a)));
    const cohortsByMajor = {};
    Object.keys(perMajor).forEach((m) => { cohortsByMajor[m] = sortDesc(perMajor[m]); });
    res.json({ success: true, majors, cohorts: sortDesc(all), cohortsByMajor });
  } catch (err) {
    console.error('Lỗi /users/profile-options:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// [CL1] SV tra lớp khi sửa hồ sơ: lớp thuộc ngành/khóa nào (để tự chọn ngành, cảnh báo lớp chưa có dữ liệu)
router.get('/class-info', requireUser, async (req, res) => {
  try {
    const cls = cleanText(req.query.className, 50).toUpperCase();
    if (!cls) return res.json({ success: true, known: false, majors: [], cohorts: [] });
    const info = await resolveClassInfo(cls);
    res.json({ success: true, className: cls, known: info.known, majors: info.majors, cohorts: info.cohorts });
  } catch (err) {
    console.error('Lỗi /users/class-info:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 3. ADMIN DUYỆT / TỪ CHỐI
router.post('/verify', requireAdmin, async (req, res) => {
  const { userId, action } = req.body;
  try {
    const isApprove = action === 'approve';
    const newStatus = isApprove ? 'approved' : 'rejected';

    if (isApprove) {
      const chk = await pool.query(`SELECT student_code FROM users WHERE id = $1`, [userId]);
      if (chk.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy sinh viên!' });
      }
      if (!chk.rows[0].student_code) {
        return res.status(400).json({ success: false, message: 'Sinh viên chưa có MSSV, không thể phê duyệt vào lớp!' });
      }
    }

    const result = await pool.query(
      `UPDATE users 
       SET is_verified = $1, 
           verification_status = $2,
           profile_request = NULL
       WHERE id = $3 AND role = 'student'
       RETURNING id, name, student_code AS "studentCode", class_name AS "className", is_verified AS "isVerified", verification_status AS "verificationStatus"`,
      [isApprove, newStatus, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sinh viên!' });
    }

    const io = req.app.get('io');
    if (io) await notifyProfile(io, userId, { status: newStatus, isVerified: isApprove });
    const s = result.rows[0];
    await logAdmin(req, isApprove ? 'DUYỆT SINH VIÊN' : 'TỪ CHỐI SINH VIÊN', `${s.name || 'Sinh viên'} (#${s.id})`,
      `MSSV: ${s.studentCode || '—'} | Lớp: ${s.className || '—'}`);

    res.json({
      success: true,
      message: isApprove ? 'Đã duyệt sinh viên vào lớp thành công!' : 'Đã từ chối yêu cầu vào lớp!',
      data: result.rows[0],
    });
  } catch (err) {
    console.error('Lỗi users.routes:', err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err) });
  }
});

// [HS1] DUYỆT / TỪ CHỐI YÊU CẦU SỬA HỒ SƠ của sinh viên đã duyệt. body: { action: 'approve' | 'reject', at }
router.post('/:id/profile-request', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { action, at } = req.body || {};
  if (!Number.isInteger(id) || id <= 0 || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({ success: false, message: 'Yêu cầu không hợp lệ!' });
  }
  try {
    const done = await decideRequest(id, action, at);
    const approved = action === 'approve';
    const io = req.app.get('io');
    if (io) await notifyProfile(io, id, { status: 'approved', isVerified: true, studentCode: done.studentCode, request: approved ? 'approved' : 'rejected' });
    await logAdmin(req, approved ? 'DUYỆT SỬA HỒ SƠ' : 'TỪ CHỐI SỬA HỒ SƠ', `${done.name || 'Sinh viên'} (#${id})`, done.summary);
    res.json({ success: true, message: approved ? 'Đã duyệt, hồ sơ sinh viên đã đổi.' : 'Đã từ chối, hồ sơ sinh viên giữ nguyên.' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error('Lỗi /users/:id/profile-request:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// [DS1] NHẬP DANH SÁCH SINH VIÊN MỘT LƯỢT
// File Excel chỉ được đọc thành văn bản rồi đưa vào ô dán, chưa ghi gì vào CSDL
router.post('/import/read-file', requireAdmin, pool.keepScope(listUpload.single('file')), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Vui lòng chọn file Excel!' });
  try {
    let rows;
    try {
      const wb = /\.csv$/i.test(req.file.originalname)
        ? xlsx.read(req.file.buffer.toString('utf8'), { type: 'string', raw: true })
        : xlsx.read(req.file.buffer, { type: 'buffer' });
      rows = xlsx.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true });
    } catch {
      return res.status(400).json({ success: false, message: 'Không đọc được file Excel, hãy kiểm tra lại định dạng!' });
    }
    const known = await knownClasses();
    const list = rowsToText(rows, (c) => known.has(String(c).trim().toUpperCase()));
    if (!list.total) return res.status(400).json({ success: false, message: 'Không tìm thấy email sinh viên nào trong trang tính đầu tiên của file!' });
    res.json({ success: true, ...list });
  } catch (err) {
    console.error('Lỗi /users/import/read-file:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// Không có save = true thì chỉ xem trước. Lưu cũng phân loại lại từ đầu, không tin kết quả do trình duyệt gửi.
router.post('/import', requireAdmin, async (req, res) => {
  try {
    const { text, className, save } = req.body || {};
    if (typeof text !== 'string' || text.length > 500000) return res.status(400).json({ success: false, message: 'Danh sách không hợp lệ!' });
    const plan = await planImport({ text, className });
    const { rows, counts, unknownClasses } = plan;
    if (save !== true) return res.json({ success: true, rows, counts, unknownClasses });

    if (!(counts.add + counts.approve + counts.fill)) return res.status(400).json({ success: false, message: 'Không có sinh viên nào cần lưu!' });
    const { added, changed } = await saveImport(plan);
    await notifyApproved(req.app.get('io'), changed);
    await logAdmin(req, 'NHẬP DANH SÁCH SINH VIÊN', `Lớp ${Object.keys(plan.classes).join(', ')}`,
      `Thêm mới: ${added} | Duyệt: ${counts.approve} | Bổ sung MSSV: ${counts.fill} | Giữ nguyên: ${counts.keep} | Bỏ qua: ${counts.skip}`);
    res.json({ success: true, saved: added + changed.length, message: `Đã lưu ${added + changed.length} sinh viên. Các bạn đăng nhập đúng email là xem được lịch.` });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error('Lỗi /users/import:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 4. ADMIN CHỈNH SỬA HỒ SƠ SINH VIÊN
// [HS1] Lưu là có hiệu lực ngay, giữ nguyên trạng thái duyệt. Riêng khi admin xóa MSSV (thu hồi) thì về Chờ duyệt để SV khai lại.
router.put('/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, studentCode, className, totalCredits, faculty, cohort } = req.body;

  try {
    const cleanCohort = normalizeCohort(cohort); // [KH1]
    const cleanCode = studentCode ? studentCode.trim().toUpperCase() : null;
    const cleanClass = className ? className.trim().toUpperCase() : null;
    const cleanName = name ? name.trim() : null;

    if (cleanCode) {
      const conflict = await pool.query(
        `SELECT id, name FROM users WHERE UPPER(TRIM(student_code)) = $1 AND id != $2 LIMIT 1`,
        [cleanCode, id]
      );
      if (conflict.rows.length > 0) {
        return res.status(409).json({
          success: false,
          message: `MSSV ${cleanCode} đã được đăng ký bởi sinh viên ${conflict.rows[0].name}!`
        });
      }
    }

    const result = await pool.query(
      `UPDATE users 
       SET name = $1, 
           student_code = $2::text, 
           class_name = $3, 
           total_credits = $4, 
           faculty = $5,
           cohort = $7,
           is_verified = CASE WHEN student_code IS NOT NULL AND $2::text IS NULL THEN FALSE ELSE is_verified END,
           verification_status = CASE WHEN student_code IS NOT NULL AND $2::text IS NULL THEN 'pending' ELSE verification_status END,
           profile_request = CASE WHEN student_code IS NOT NULL AND $2::text IS NULL THEN NULL ELSE profile_request END
       WHERE id = $6 AND role = 'student'
       RETURNING id, name, student_code AS "studentCode", class_name AS "className", faculty, cohort,
                 is_verified AS "isVerified", verification_status AS "verificationStatus", profile_request AS "profileRequest"`,
      [cleanName, cleanCode, cleanClass, Number(totalCredits) || 0, faculty || null, id, cleanCohort]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }

    const saved = result.rows[0];
    // Admin đã tự sửa đúng những gì SV xin thì yêu cầu coi như xong
    const { profileRequest: request, ...data } = saved;
    const asked = request?.status === 'pending' ? request : null;
    if (asked && !diffProfile({ name: saved.name, student_code: saved.studentCode, class_name: saved.className, faculty: saved.faculty, cohort: saved.cohort }, asked.changes)) {
      await pool.query(`UPDATE users SET profile_request = NULL WHERE id = $1 AND profile_request->>'at' = $2`, [saved.id, asked.at]);
    }

    const revoked = !cleanCode && saved.verificationStatus === 'pending';
    const io = req.app.get('io');
    if (io) await notifyProfile(io, id, { status: saved.verificationStatus, isVerified: saved.isVerified, studentCode: cleanCode, ...(!revoked && { request: 'edited' }) });
    await logAdmin(req, 'SỬA HỒ SƠ SINH VIÊN', `${saved.name || 'Sinh viên'} (#${saved.id})`,
      `MSSV: ${cleanCode || '—'} | Lớp: ${cleanClass || '—'}${revoked ? ' | Về Chờ duyệt' : ''}`);

    res.json({ 
      success: true, 
      message: revoked ? 'Đã lưu. Sinh viên chưa có MSSV nên về Chờ duyệt.' : 'Đã lưu hồ sơ sinh viên.', 
      data,
    });
  } catch (error) {
    console.error('Lỗi users.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error, 'Lỗi máy chủ, vui lòng thử lại!') });
  }
});

// 5. XÓA VĨNH VIỄN SINH VIÊN
router.delete('/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const check = await pool.query(`SELECT id, role, name, student_code FROM users WHERE id = $1`, [id]);
    if (check.rows.length === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy sinh viên này!' });
    if (check.rows[0].role !== 'student') {
      return res.status(400).json({ success: false, message: 'Chỉ được xóa tài khoản sinh viên tại đây!' });
    }
    await pool.query(`DELETE FROM users WHERE id = $1`, [id]);
    await logAdmin(req, 'XÓA SINH VIÊN', `${check.rows[0].name || 'Sinh viên'} (#${check.rows[0].id})`, `MSSV: ${check.rows[0].student_code || '—'}`);
    res.json({ success: true, message: 'Đã xóa sinh viên và toàn bộ dữ liệu liên quan khỏi hệ thống!' });
  } catch (error) {
    console.error('Lỗi users.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error, 'Lỗi khi xóa, vui lòng thử lại!') });
  }
});

// 6. ĐỒNG BỘ HỒ SƠ TỪ APP SINH VIÊN
// [HS1] Hồ sơ chưa duyệt: lưu thẳng rồi chờ duyệt. Hồ sơ đã duyệt: chỉ ghi yêu cầu sửa, hồ sơ và lịch lớp giữ nguyên tới khi Admin duyệt.
router.post(['/student/link', '/sync'], requireUser, async (req, res) => {
  try {
    const { name, studentCode, className, faculty, cohort } = req.body;

    // [P2] Làm sạch & giới hạn độ dài theo cột trong DB (name 100, student_code 30, class_name 50, faculty 100)
    const cleanName = cleanText(name, 100);
    const cleanCode = cleanText(studentCode, 30).toUpperCase();
    const cleanClass = cleanText(className, 50).toUpperCase() || null;
    const cleanFaculty = cleanText(faculty, 100) || 'Hệ Thống Thông Tin';
    const cleanCohort = normalizeCohort(cohort); // [KH1] SV tự chọn khóa

    if (!cleanName || !cleanCode) {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp Họ tên và Mã số sinh viên (MSSV)!' });
    }
    if (!cleanCohort) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn Khóa tuyển sinh!' });
    }

    // [Bảo mật] Chỉ cập nhật hồ sơ của chính người đang đăng nhập (xác định qua JWT)
    const authId = getAuthUserId(req);
    const byId = await pool.query(`SELECT * FROM users WHERE id = $1 AND role = 'student' LIMIT 1`, [authId]);
    const existingUser = byId.rows[0] || null;
    if (!existingUser) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ sinh viên của bạn!' });
    }

    const curUserId = existingUser ? existingUser.id : -1;
    const conflict = await pool.query(
      `SELECT id, name, is_verified, verification_status 
       FROM users 
       WHERE UPPER(TRIM(student_code)) = $1 AND id != $2 
       LIMIT 1`,
      [cleanCode, curUserId]
    );

    if (conflict.rows.length > 0) {
      const cUser = conflict.rows[0];
      return res.status(409).json({
        success: false,
        message: (cUser.is_verified || cUser.verification_status === 'approved')
          ? `MSSV ${cleanCode} đã được đăng ký bởi sinh viên (${cUser.name}).`
          : `MSSV ${cleanCode} đang có hồ sơ chờ duyệt trên hệ thống!`
      });
    }

    if (isApproved(existingUser)) {
      const saved = await saveRequest(existingUser, {
        name: cleanName, studentCode: cleanCode, className: cleanClass, faculty: cleanText(faculty, 100), cohort: cleanCohort,
      });
      if (!saved) return res.status(409).json({ success: false, message: 'Hồ sơ vừa được thay đổi, vui lòng tải lại rồi thử lại!' });
      const io = req.app.get('io');
      if (io && (saved.profile_request || existingUser.profile_request)) await notifyAdmins(io);
      return res.json({
        success: true,
        requested: !!saved.profile_request,
        message: saved.profile_request ? 'Đã gửi yêu cầu sửa hồ sơ, chờ Admin duyệt.' : 'Hồ sơ không có gì thay đổi.',
        user: {
          id: saved.id, name: saved.name, email: saved.email, role: saved.role,
          student_code: saved.student_code, studentCode: saved.student_code, class_name: saved.class_name, className: saved.class_name,
          faculty: saved.faculty, cohort: saved.cohort, is_verified: true, isVerified: true,
          verification_status: 'approved', verificationStatus: 'approved', profile_request: saved.profile_request,
        },
      });
    }

    const updateRes = await pool.query(
      `UPDATE users 
       SET name = $1, 
           student_code = $2, 
           class_name = $3, 
           faculty = $4,
           cohort = $6,
           is_verified = FALSE,
           verification_status = 'pending',
           profile_request = NULL
       WHERE id = $5
       RETURNING id, name, email, student_code AS "studentCode", class_name AS "className", faculty, cohort,
                 avatar, avatar_version AS "avatarVersion", role, is_verified AS "isVerified", verification_status AS "verificationStatus"`,
      [cleanName, cleanCode, cleanClass, cleanFaculty, existingUser.id, cleanCohort]
    );
    const updatedUser = updateRes.rows[0];

    const io = req.app.get('io');
    if (io) await notifyProfile(io, updatedUser.id, { status: 'pending', isVerified: false });

    return res.json({
      success: true,
      message: 'Hồ sơ đã được lưu, vui lòng chờ Admin duyệt vào lớp!',
      user: updatedUser
    });
  } catch (err) {
    console.error("Lỗi /api/users/sync:", err);
    return res.status(errorStatus(err)).json({ success: false, message: publicError(err, 'Lỗi máy chủ, vui lòng thử lại!') });
  }
});

// [HS1] Sinh viên hủy yêu cầu đang chờ, hoặc tắt dòng báo bị từ chối
router.delete('/me/profile-request', requireUser, async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `UPDATE users SET profile_request = NULL WHERE id = $1 AND role = 'student' AND profile_request IS NOT NULL`, [getAuthUserId(req)]);
    if (rowCount) await notifyAdmins(req.app.get('io'));
    res.json({ success: true });
  } catch (err) {
    console.error('Lỗi /users/me/profile-request:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// [A3] ẢNH ĐẠI DIỆN DO SINH VIÊN TỰ TẢI LÊN (chỉ app sinh viên dùng; trang Admin vẫn đọc users.avatar như cũ)
// =============================================================================
const MAX_AVATAR_BYTES = 300 * 1024;
const avatarLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 10, keyFn: byUserOrIp, message: 'Bạn đổi ảnh quá nhiều lần, vui lòng thử lại sau!' });

// Nhận diện định dạng theo nội dung thật của file (không tin phần đuôi hay mime do client khai báo)
const sniffImageMime = (buf) => {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
};

router.put('/me/avatar', requireUser, avatarLimiter, async (req, res) => {
  const raw = String(req.body?.image || '');
  const m = raw.match(/^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return res.status(400).json({ success: false, message: 'Vui lòng chọn một tệp ảnh!' });
  if (m[1].length > Math.ceil(MAX_AVATAR_BYTES / 3) * 4 + 16) {
    return res.status(413).json({ success: false, message: 'Ảnh quá lớn (tối đa 300KB), hãy chọn ảnh khác!' });
  }
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length === 0 || buf.length > MAX_AVATAR_BYTES) {
    return res.status(413).json({ success: false, message: 'Ảnh quá lớn (tối đa 300KB), hãy chọn ảnh khác!' });
  }
  const mime = sniffImageMime(buf);
  if (!mime) return res.status(400).json({ success: false, message: 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP!' });

  const userId = getAuthUserId(req);
  const version = Date.now();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO user_avatars (user_id, mime, data, updated_at) VALUES ($1, $2, $3, NOW())
       ON CONFLICT (user_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = NOW()`,
      [userId, mime, buf]
    );
    await client.query(`UPDATE users SET avatar_version = $1 WHERE id = $2`, [version, userId]);
    await client.query('COMMIT');
    res.json({ success: true, message: 'Đã cập nhật ảnh đại diện!', avatarVersion: version });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Lỗi đổi ảnh đại diện:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err, 'Không lưu được ảnh, vui lòng thử lại!') });
  } finally {
    client.release();
  }
});

router.delete('/me/avatar', requireUser, async (req, res) => {
  const userId = getAuthUserId(req);
  try {
    await pool.query(`DELETE FROM user_avatars WHERE user_id = $1`, [userId]);
    await pool.query(`UPDATE users SET avatar_version = NULL WHERE id = $1`, [userId]);
    res.json({ success: true, message: 'Đã chuyển về ảnh mặc định!', avatarVersion: null });
  } catch (err) {
    console.error('Lỗi xóa ảnh đại diện:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// Ảnh công khai như trên bảng xếp hạng; URL kèm ?v=<phiên bản> nên được lưu đệm lâu mà không hiện ảnh cũ
router.get('/avatar/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).end();
  try {
    // [MT-A2] Thẻ <img> không gửi token nên không biết trường; ảnh vốn công khai và chỉ trả về đúng ảnh
    const { rows } = await pool.runAsPlatform(() => pool.query(`SELECT mime, data FROM user_avatars WHERE user_id = $1`, [id]));
    if (!rows[0]) return res.status(404).end();
    res.set({
      'Content-Type': rows[0].mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    res.send(rows[0].data);
  } catch (err) {
    console.error('Lỗi tải ảnh đại diện:', err);
    res.status(500).end();
  }
});

module.exports = router;
