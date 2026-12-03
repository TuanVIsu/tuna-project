// rules/facts.js
// [RB-2] BỘ NHỚ LÀM VIỆC của hệ thống dựa trên luật: gom các sự kiện về một sinh viên từ CSDL.
// Chỉ ĐỌC dữ liệu, không ghi gì.
const pool = require('../config/db');
const { TODAY_VN } = require('../config/streak');

const MAX_SUBJECTS = 12;

// Khóa so khớp tên môn: bỏ tiền tố "[Hôm nay]", đuôi file, hoa/thường, khoảng trắng
const subjectKey = (s) =>
  String(s || '')
    .normalize('NFC')
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .replace(/\.(pdf|docx?|pptx?|txt)$/i, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const sameSubject = (a, b) => {
  const x = subjectKey(a);
  const y = subjectKey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 6 && (x.includes(y) || y.includes(x));
};

/**
 * [SC3] Điều kiện "lịch của chính sinh viên này" — dùng chung cho hệ luật, lộ trình WRR (và khớp GET /schedules/student-schedule):
 * lịch có user_id của SV luôn tính; lịch trường chỉ khi hồ sơ đã duyệt và khớp ngành + khóa + lớp (lớp trống = lịch chung ngành/khóa).
 * Trước đây lọc "faculty_major ILIKE %ngành%" -> lấy lịch của mọi lớp cùng ngành, kể cả khi SV đang chờ duyệt / vừa đổi lớp.
 * Trả về { sql, params } dùng bí danh bảng "sch" và tham số $1..$6.
 */
const ownScheduleFilter = async (userId) => {
  const u = (await pool.query(
    `SELECT COALESCE(faculty, '') AS faculty, class_name, student_code,
            (COALESCE(is_verified, false) AND COALESCE(verification_status, 'pending') = 'approved') AS approved
     FROM users WHERE id = $1`,
    [userId]
  )).rows[0] || {};
  const cohortMatch = (u.class_name || '').match(/K?(\d{2})/i) || (u.student_code || '').match(/(\d{2})/);
  const cohort = cohortMatch ? `K${cohortMatch[1]}` : 'K23';
  return {
    sql: `(
           sch.user_id = $1
           OR (
             $2::boolean AND $3 <> '' AND sch.schedule_scope = 'academic'
             AND sch.faculty_major ILIKE $3
             AND (sch.cohort ILIKE $4 OR sch.cohort IS NULL OR sch.cohort = '' OR sch.cohort ILIKE '%' || $5 || '%')
             AND ($6::text IS NULL OR sch.class_name IS NULL OR sch.class_name = '' OR sch.class_name = $6)
           )
         )`,
    params: [userId, !!u.approved, u.faculty || '', cohort, cohort.replace(/\D/g, ''), u.class_name || null],
  };
};

/**
 * @param {number} userId
 * @param {{ subjects?: string[], targetGoal?: string }} input  môn trong hồ sơ học tập của SV (app gửi lên)
 */
const buildFacts = async (userId, { subjects = [], targetGoal = 'KhaGioi' } = {}) => {
  const own = await ownScheduleFilter(userId);
  const [schedRes, statRes, lastRes, streakRes] = await Promise.all([
    pool.query(
      `SELECT COALESCE(cp.subject_name, sch.title) AS title, sch.schedule_type,
              TO_CHAR(sch.specific_date, 'YYYY-MM-DD') AS d, (sch.specific_date - ${TODAY_VN}) AS days
       FROM schedules sch
       LEFT JOIN curriculum_plans cp ON sch.curriculum_plan_id = cp.id
       WHERE ${own.sql}
         AND sch.specific_date BETWEEN ${TODAY_VN} AND ${TODAY_VN} + 14
       ORDER BY sch.specific_date`,
      own.params
    ),
    pool.query(
      `SELECT subject, COUNT(*)::int AS total, SUM(CASE WHEN is_correct THEN 1 ELSE 0 END)::int AS correct
       FROM quiz_answer_attempts
       WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '14 days'
       GROUP BY subject`,
      [userId]
    ),
    pool.query(
      `SELECT subject, (${TODAY_VN} - MAX((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)) AS days
       FROM quiz_answer_attempts WHERE user_id = $1 GROUP BY subject`,
      [userId]
    ),
    pool.query(
      `SELECT u.current_streak,
              TO_CHAR(${TODAY_VN}, 'YYYY-MM-DD') AS today,
              EXTRACT(HOUR FROM NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS hour,
              EXTRACT(DOY FROM ${TODAY_VN})::int AS doy,
              EXISTS (SELECT 1 FROM streak_logs l WHERE l.user_id = u.id AND l.activity_date = ${TODAY_VN}) AS has_today,
              EXISTS (SELECT 1 FROM streak_logs l WHERE l.user_id = u.id AND l.activity_date = ${TODAY_VN} - 1) AS has_yesterday
       FROM users u WHERE u.id = $1`,
      [userId]
    ),
  ]);

  // Tập môn: hồ sơ học tập + môn có lịch trong 14 ngày tới (không trùng)
  const names = [];
  const add = (n) => {
    const name = String(n || '').trim().slice(0, 150);
    if (name && !names.some((x) => sameSubject(x, name))) names.push(name);
  };
  subjects.forEach(add);
  schedRes.rows.forEach((r) => add(r.title));

  const s0 = streakRes.rows[0] || {};
  const facts = {
    today: s0.today,
    hour: Number(s0.hour) || 0,
    dayOfYear: Number(s0.doy) || 1,
    goal: targetGoal,
    streak: { current: Number(s0.current_streak) || 0, hasToday: Boolean(s0.has_today), hasYesterday: Boolean(s0.has_yesterday) },
    subjects: names.slice(0, MAX_SUBJECTS).map((name) => {
      const exams = schedRes.rows.filter((r) => r.schedule_type === 'exam' && sameSubject(r.title, name));
      const stats = statRes.rows.filter((r) => sameSubject(r.subject, name));
      const total = stats.reduce((a, r) => a + r.total, 0);
      const correct = stats.reduce((a, r) => a + r.correct, 0);
      const last = lastRes.rows.filter((r) => sameSubject(r.subject, name)).map((r) => Number(r.days));
      return {
        name,
        examDate: exams[0]?.d || null,
        daysToExam: exams.length ? Number(exams[0].days) : null,
        hasClassToday: schedRes.rows.some((r) => Number(r.days) === 0 && r.schedule_type !== 'exam' && sameSubject(r.title, name)),
        attempts14: total,
        correct14: correct,
        accuracy: total ? correct / total : null,
        daysSinceStudy: last.length ? Math.min(...last) : null,
      };
    }),
  };
  return facts;
};

module.exports = { buildFacts, sameSubject, subjectKey, ownScheduleFilter };
