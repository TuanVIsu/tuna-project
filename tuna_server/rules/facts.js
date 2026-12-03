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

// [CL1] Khóa chuẩn hóa = 2 số cuối: "K23", "2023", "Khóa 23" -> "23" (cùng cách validateMajorAndCohort đang dùng)
const cohortKey = (c) => String(c || '').replace(/\D/g, '').slice(-2);
// [KH1] Dạng lưu chuẩn của khóa: "K23"; không đọc được 2 chữ số -> null
const normalizeCohort = (c) => (cohortKey(c).length === 2 ? `K${cohortKey(c)}` : null);
// [KH2] Một ngành áp dụng cho nhiều khóa: faculty_majors.applied_cohort lưu danh sách "K22, K23, KHÓA 2024" (hoặc ALL).
// Giữ nguyên từng chuỗi Admin nhập (Khung CTĐT cũ so khớp theo chuỗi), chỉ tách danh sách khi đọc.
const splitCohorts = (raw) => String(raw || '').split(/[,;|\n]+/).map((s) => s.trim()).filter(Boolean);
const isAllCohorts = (raw) => {
  const list = splitCohorts(raw);
  return list.length === 0 || list.some((s) => s.toUpperCase() === 'ALL');
};
const COHORT_KEY_SQL = (col) => `RIGHT(REGEXP_REPLACE(COALESCE(${col}, ''), '[^0-9]', '', 'g'), 2)`;

/**
 * [CL1] LỚP LÀ GỐC: tra lớp trong dữ liệu Admin đã nhập (Khung CTĐT + lịch trường) để biết lớp thuộc ngành nào, khóa nào.
 * Không đoán khóa từ chữ số trong tên lớp, không tin ngành SV tự khai.
 * @returns {{ known: boolean, pairs: {major: string, cohortKey: string}[], majors: string[], cohorts: string[] }}
 */
const resolveClassInfo = async (className) => {
  const cls = String(className || '').trim();
  if (!cls) return { known: false, pairs: [], majors: [], cohorts: [] };
  const { rows } = await pool.query(
    `SELECT MIN(TRIM(m)) AS major, ${COHORT_KEY_SQL('c')} AS ck
     FROM (
       SELECT faculty_major AS m, cohort AS c FROM schedules
        WHERE schedule_scope = 'academic' AND UPPER(TRIM(class_name)) = UPPER($1)
       UNION ALL
       SELECT major_name, cohort FROM curriculum_plans WHERE UPPER(TRIM(class_name)) = UPPER($1)
     ) x
     WHERE m IS NOT NULL AND TRIM(m) <> ''
     GROUP BY LOWER(TRIM(m)), ${COHORT_KEY_SQL('c')}`,
    [cls]
  );
  // Ngành đã có khóa cụ thể thì bỏ dòng "không ghi khóa" của cùng ngành (tránh mở lịch chung của mọi khóa)
  const withKey = new Set(rows.filter((r) => r.ck).map((r) => r.major.toLowerCase()));
  const pairs = rows
    .filter((r) => r.ck || !withKey.has(r.major.toLowerCase()))
    .map((r) => ({ major: r.major, cohortKey: r.ck || '' }));
  const majors = [...new Map(pairs.map((p) => [p.major.toLowerCase(), p.major])).values()];
  const cohorts = [...new Set(pairs.map((p) => p.cohortKey).filter(Boolean))].map((k) => `K${k}`);
  return { known: pairs.length > 0, pairs, majors, cohorts };
};

/**
 * [SC3][CL1] Điều kiện "lịch của chính sinh viên này" — dùng chung cho Thời khóa biểu (/student-schedule), hệ luật và WRR:
 * - lịch có user_id của SV: luôn tính (lịch cá nhân);
 * - lịch trường: chỉ khi hồ sơ đã duyệt, và
 *     + lịch ghi đúng lớp của SV, hoặc
 *     + lịch chung (để trống lớp) của NGÀNH + KHÓA SV đã khai và được duyệt [KH1];
 *       hồ sơ cũ chưa có khóa -> ngành + khóa tra từ dữ liệu lớp (CTĐT/lịch); lớp chưa có dữ liệu -> không có lịch chung.
 * Trả về { sql, params ($1..$5, bí danh bảng "sch"), user, classInfo }.
 */
const ownScheduleFilter = async (userId) => {
  const u = (await pool.query(
    `SELECT COALESCE(faculty, '') AS faculty, class_name, student_code, cohort,
            (COALESCE(is_verified, false) AND COALESCE(verification_status, 'pending') = 'approved') AS approved
     FROM users WHERE id = $1`,
    [userId]
  )).rows[0] || {};
  const classInfo = u.approved ? await resolveClassInfo(u.class_name) : { known: false, pairs: [], majors: [], cohorts: [] };
  // [KH1] SV đã chọn ngành + khóa (Admin duyệt xác nhận) -> lịch chung theo đúng ngành + khóa đã khai.
  // Hồ sơ cũ chưa có khóa -> dùng ngành/khóa tra từ dữ liệu lớp (cách cũ) để không mất lịch.
  const declaredKey = cohortKey(u.cohort);
  const pairs = u.approved && declaredKey.length === 2 && String(u.faculty || '').trim()
    ? [{ major: String(u.faculty).trim(), cohortKey: declaredKey }]
    : classInfo.pairs;
  return {
    sql: `(
           sch.user_id = $1
           OR (
             $2::boolean AND sch.schedule_scope = 'academic'
             AND (
               ($3::text <> '' AND UPPER(TRIM(sch.class_name)) = $3)
               OR (
                 (sch.class_name IS NULL OR TRIM(sch.class_name) = '')
                 AND EXISTS (
                   SELECT 1 FROM unnest($4::text[], $5::text[]) AS p(m, k)
                   WHERE LOWER(TRIM(sch.faculty_major)) = LOWER(p.m)
                     AND (p.k = '' OR sch.cohort IS NULL OR TRIM(sch.cohort) = '' OR ${COHORT_KEY_SQL('sch.cohort')} = p.k)
                 )
               )
             )
           )
         )`,
    params: [
      userId,
      !!u.approved,
      String(u.class_name || '').trim().toUpperCase(),
      pairs.map((p) => p.major),
      pairs.map((p) => p.cohortKey),
    ],
    user: u,
    classInfo,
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

module.exports = { buildFacts, sameSubject, subjectKey, ownScheduleFilter, resolveClassInfo, cohortKey, normalizeCohort, splitCohorts, isAllCohorts };
