// routes/reports.routes.js — [RP1] Báo cáo học tập của trường (admin, giảng viên). Chỉ đọc, không đổi dữ liệu.
// Phạm vi: SV đã duyệt của trường (RLS), lọc theo ngành (users.faculty), khóa, lớp và số ngày gần đây.
// "Hoạt động" = có làm bài, điểm danh streak hoặc dùng AI. Xuất Excel 4 trang: Tổng quan, Theo môn, Theo lớp, SV ít hoạt động.
const express = require('express');
const xlsx = require('xlsx');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError');
const { requireAdmin } = require('../middlewares/auth');
const { TODAY_VN } = require('../config/streak');
const { NEVER_LOGGED_IN_SQL } = require('../utils/studentImport'); // [DS1]

router.use(requireAdmin);

const PERIODS = [7, 14, 30, 60, 90, 180];
const INACTIVE_LIMIT = 500;
const clean = (v, max) => String(v ?? '').trim().slice(0, max);

const parseFilters = (q) => ({
  days: PERIODS.includes(Number(q.days)) ? Number(q.days) : 30,
  faculty: clean(q.faculty, 100),
  cohort: clean(q.cohort, 20).toUpperCase(),
  className: clean(q.className, 50).toUpperCase(),
});

// Tham số: $1 = số ngày; lọc thêm từ $2
const buildStudentFilter = (f) => {
  const params = [f.days];
  // [DS1] Tài khoản tạo sẵn từ danh sách mà chủ nhân chưa vào lần nào thì chưa tính vào số liệu học tập
  const conds = [`u.role = 'student'`, `u.verification_status = 'approved'`, `NOT ${NEVER_LOGGED_IN_SQL('u')}`];
  if (f.faculty) { params.push(f.faculty); conds.push(`u.faculty = $${params.length}`); }
  if (f.cohort) { params.push(f.cohort); conds.push(`UPPER(TRIM(u.cohort)) = $${params.length}`); }
  if (f.className) { params.push(f.className); conds.push(`UPPER(TRIM(u.class_name)) = $${params.length}`); }
  return { params, where: conds.join(' AND ') };
};

const STUDENTS_CTE = (where) => `
  st AS (
    SELECT u.id, u.name, u.student_code, u.class_name, u.cohort, u.faculty, COALESCE(u.current_streak, 0) AS streak,
           GREATEST(la.d, ls.d, lt.d) AS last_active
    FROM users u
    LEFT JOIN LATERAL (SELECT MAX((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS d FROM quiz_answer_attempts WHERE user_id = u.id) la ON TRUE
    LEFT JOIN LATERAL (SELECT MAX(activity_date) AS d FROM streak_logs WHERE user_id = u.id) ls ON TRUE
    LEFT JOIN LATERAL (SELECT MAX((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS d FROM ai_token_logs WHERE user_id = u.id) lt ON TRUE
    WHERE ${where}
  ),
  att AS (
    SELECT a.user_id, a.subject, a.is_correct FROM quiz_answer_attempts a JOIN st ON st.id = a.user_id
    WHERE (a.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date > ${TODAY_VN} - $1::int
  )`;

const rate = (correct, total) => (total ? Math.round((Number(correct) / Number(total)) * 100) : null);

const buildReport = async (f) => {
  const { params, where } = buildStudentFilter(f);
  const cte = STUDENTS_CTE(where);
  const [summary, bySubject, byClass, inactive, options] = await Promise.all([
    pool.query(
      `WITH ${cte}
       SELECT (SELECT COUNT(*) FROM st)::int AS students,
              (SELECT COUNT(*) FROM st WHERE last_active > ${TODAY_VN} - $1::int)::int AS active,
              (SELECT COUNT(*) FROM att)::int AS attempts,
              (SELECT COUNT(*) FILTER (WHERE is_correct) FROM att)::int AS correct,
              (SELECT COALESCE(ROUND(AVG(streak), 1), 0) FROM st)::float AS avg_streak`,
      params
    ),
    pool.query(
      `WITH ${cte}
       SELECT subject, COUNT(*)::int AS attempts, COUNT(*) FILTER (WHERE is_correct)::int AS correct, COUNT(DISTINCT user_id)::int AS students
       FROM att GROUP BY subject ORDER BY attempts DESC LIMIT 100`,
      params
    ),
    pool.query(
      `WITH ${cte}
       SELECT COALESCE(NULLIF(TRIM(st.class_name), ''), '(Chưa có lớp)') AS class_name,
              MAX(st.faculty) AS faculty, MAX(st.cohort) AS cohort,
              COUNT(*)::int AS students,
              COUNT(*) FILTER (WHERE st.last_active > ${TODAY_VN} - $1::int)::int AS active,
              COALESCE(SUM(a.n), 0)::int AS attempts, COALESCE(SUM(a.c), 0)::int AS correct,
              ROUND(AVG(st.streak), 1)::float AS avg_streak
       FROM st LEFT JOIN (SELECT user_id, COUNT(*) AS n, COUNT(*) FILTER (WHERE is_correct) AS c FROM att GROUP BY user_id) a ON a.user_id = st.id
       GROUP BY 1 ORDER BY 1`,
      params
    ),
    pool.query(
      `WITH ${cte}
       SELECT id, name, student_code, class_name, cohort, faculty, streak,
              TO_CHAR(last_active, 'DD/MM/YYYY') AS last_active,
              CASE WHEN last_active IS NULL THEN NULL ELSE (${TODAY_VN} - last_active)::int END AS idle_days
       FROM st WHERE last_active IS NULL OR last_active <= ${TODAY_VN} - $1::int
       ORDER BY last_active ASC NULLS FIRST, class_name, name LIMIT ${INACTIVE_LIMIT}`,
      params
    ),
    pool.query(
      `SELECT ARRAY(SELECT DISTINCT faculty FROM users WHERE role = 'student' AND COALESCE(TRIM(faculty), '') <> '' ORDER BY 1) AS faculties,
              ARRAY(SELECT DISTINCT UPPER(TRIM(cohort)) FROM users WHERE role = 'student' AND COALESCE(TRIM(cohort), '') <> '' ORDER BY 1) AS cohorts,
              ARRAY(SELECT DISTINCT UPPER(TRIM(class_name)) FROM users WHERE role = 'student' AND COALESCE(TRIM(class_name), '') <> '' ORDER BY 1) AS classes`
    ),
  ]);
  const s = summary.rows[0];
  return {
    filters: f,
    summary: { students: s.students, active: s.active, attempts: s.attempts, correctRate: rate(s.correct, s.attempts), avgStreak: s.avg_streak },
    bySubject: bySubject.rows.map((r) => ({ ...r, correctRate: rate(r.correct, r.attempts) })),
    byClass: byClass.rows.map((r) => ({ ...r, correctRate: rate(r.correct, r.attempts) })),
    inactive: inactive.rows,
    inactiveLimit: INACTIVE_LIMIT,
    options: options.rows[0],
  };
};

router.get('/', async (req, res) => {
  try {
    res.json({ success: true, ...(await buildReport(parseFilters(req.query))) });
  } catch (err) {
    console.error('Lỗi reports:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// aoa_to_sheet lưu chuỗi thành ô chữ (kiểu 's'), không bao giờ thành công thức, nên tên SV tự khai dạng "=HYPERLINK(...)"
// không chạy được trong Excel (TC-RP04 kiểm). KHÔNG đổi sang xuất CSV: CSV thì Excel lại hiểu "=" là công thức.
const sheet = (rows) => xlsx.utils.aoa_to_sheet(rows);

router.get('/export', async (req, res) => {
  try {
    const f = parseFilters(req.query);
    const r = await buildReport(f);
    const wb = xlsx.utils.book_new();
    const scope = [f.faculty && `Ngành: ${f.faculty}`, f.cohort && `Khóa: ${f.cohort}`, f.className && `Lớp: ${f.className}`].filter(Boolean).join(' | ') || 'Toàn trường';
    xlsx.utils.book_append_sheet(wb, sheet([
      ['Báo cáo học tập TUNA'], ['Phạm vi', scope], ['Khoảng thời gian', `${f.days} ngày gần nhất`], [],
      ['Sinh viên đã duyệt', r.summary.students], ['Hoạt động trong kỳ', r.summary.active],
      ['Lượt làm bài', r.summary.attempts], ['Tỉ lệ đúng (%)', r.summary.correctRate ?? ''], ['Chuỗi ngày học trung bình', r.summary.avgStreak],
    ]), 'Tổng quan');
    xlsx.utils.book_append_sheet(wb, sheet([
      ['Môn', 'Lượt làm', 'Số câu đúng', 'Tỉ lệ đúng (%)', 'Số SV làm'],
      ...r.bySubject.map((x) => [x.subject, x.attempts, x.correct, x.correctRate ?? '', x.students]),
    ]), 'Theo môn');
    xlsx.utils.book_append_sheet(wb, sheet([
      ['Lớp', 'Ngành', 'Khóa', 'Số SV', 'SV hoạt động', 'Lượt làm', 'Tỉ lệ đúng (%)', 'Chuỗi TB'],
      ...r.byClass.map((x) => [x.class_name, x.faculty || '', x.cohort || '', x.students, x.active, x.attempts, x.correctRate ?? '', x.avg_streak ?? 0]),
    ]), 'Theo lớp');
    xlsx.utils.book_append_sheet(wb, sheet([
      ['Họ tên', 'MSSV', 'Lớp', 'Ngành', 'Khóa', 'Hoạt động gần nhất', 'Số ngày không hoạt động', 'Chuỗi hiện tại'],
      ...r.inactive.map((x) => [x.name, x.student_code || '', x.class_name || '', x.faculty || '', x.cohort || '', x.last_active || 'Chưa từng', x.idle_days ?? '', x.streak]),
    ]), 'SV ít hoạt động');
    const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const stamp = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="bao-cao-hoc-tap-${stamp}.xlsx"`);
    res.send(buf);
  } catch (err) {
    console.error('Lỗi xuất báo cáo:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;
