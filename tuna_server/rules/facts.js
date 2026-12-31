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

// [ST1] So đúng tên. Trước đây coi hai tên chứa nhau là một môn -> "Cơ sở dữ liệu" bị gộp với "Cơ sở dữ liệu nâng cao".
const sameSubject = (a, b) => {
  const x = subjectKey(a);
  return Boolean(x) && x === subjectKey(b);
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
       SELECT faculty_major, cohort FROM schedule_classes WHERE UPPER(TRIM(class_name)) = UPPER($1) -- [LC1] lớp chỉ có buổi học chung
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

// [LC1] Mỗi dòng = một buổi + MỘT lớp học buổi đó, kèm mã và tên môn theo khung của chính lớp ấy (lớp chính và các lớp học cùng)
// [NGHI1] cancelled = buổi đã báo nghỉ: nơi kiểm tra trùng giờ hoặc đếm buổi sắp tới phải bỏ qua các dòng này
const CLASS_SESSIONS_SQL = `(
  SELECT s.id AS schedule_id, s.class_name, s.faculty_major, s.cohort, s.specific_date, s.start_period, s.end_period, (s.cancelled_at IS NOT NULL) AS cancelled,
         COALESCE(p.subject_code, s.subject_code) AS code, COALESCE(p.subject_name, s.title) AS name, p.semester_index
  FROM schedules s LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id
  WHERE s.schedule_scope = 'academic'
  UNION ALL
  SELECT s.id, c.class_name, c.faculty_major, c.cohort, s.specific_date, s.start_period, s.end_period, (s.cancelled_at IS NOT NULL),
         COALESCE(p.subject_code, b.subject_code, s.subject_code), COALESCE(p.subject_name, b.subject_name, s.title), COALESCE(p.semester_index, b.semester_index)
  FROM schedule_classes c JOIN schedules s ON s.id = c.schedule_id
  LEFT JOIN curriculum_plans p ON p.id = c.curriculum_plan_id
  LEFT JOIN curriculum_plans b ON b.id = s.curriculum_plan_id
  WHERE s.schedule_scope = 'academic'
)`;

/**
 * [GHEP1] Buổi học theo môn học ghép ĐÃ DUYỆT của SV (học vượt, học lại, cải thiện):
 *  - attend: buổi của đúng môn đó ở lớp học cùng (kể cả lịch chung ngành + khóa của lớp ấy, vd lịch thi) -> thêm vào lịch;
 *  - hide:   buổi của môn đó ở lớp gốc -> ẩn (SV học môn này với lớp khác, hoặc đã học/được miễn).
 */
const coursePlan = async (userId, className) => {
  const { rows: courses } = await pool.query(
    `SELECT subject_code, subject_name, class_name FROM student_courses WHERE user_id = $1 AND status = 'approved'`,
    [userId]
  );
  const plan = { attend: new Map(), hide: [] };
  if (!courses.length) return plan;
  const keys = [];
  for (const c of courses) {
    const pairs = c.class_name ? (await resolveClassInfo(c.class_name)).pairs : [];
    for (const p of pairs.length ? pairs : [{ major: '', cohortKey: '' }]) keys.push({ ...c, ...p });
  }
  const { rows } = await pool.query(
    `SELECT cs.schedule_id AS id, k.cls, k.label,
            (k.cls <> '' AND (UPPER(TRIM(cs.class_name)) = k.cls
              OR (COALESCE(TRIM(cs.class_name), '') = '' AND k.major <> '' AND LOWER(TRIM(cs.faculty_major)) = LOWER(k.major)
                  AND (k.ck = '' OR ${COHORT_KEY_SQL('cs.cohort')} IN ('', k.ck))))) AS attend,
            (COALESCE(TRIM(cs.class_name), '') = '' OR UPPER(TRIM(cs.class_name)) = $1) AS own
     FROM ${CLASS_SESSIONS_SQL} cs
     JOIN unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) AS k(code, label, cls, major, ck)
       ON (k.code <> '' AND UPPER(TRIM(cs.code)) = k.code) OR LOWER(TRIM(cs.name)) = LOWER(TRIM(k.label))`,
    [
      String(className || '').trim().toUpperCase(),
      keys.map((k) => String(k.subject_code || '').trim().toUpperCase()),
      keys.map((k) => k.subject_name),
      keys.map((k) => String(k.class_name || '').trim().toUpperCase()),
      keys.map((k) => k.major),
      keys.map((k) => k.cohortKey),
    ]
  );
  const hide = new Set();
  for (const r of rows) {
    if (r.attend) plan.attend.set(r.id, { name: r.label, className: r.cls });
    if (r.own) hide.add(r.id);
  }
  plan.hide = [...hide];
  return plan;
};

/**
 * [SC3][CL1] Điều kiện "lịch của chính sinh viên này" — dùng chung cho Thời khóa biểu (/student-schedule), hệ luật và WRR:
 * - lịch có user_id của SV: luôn tính (lịch cá nhân);
 * - lịch trường: chỉ khi hồ sơ đã duyệt, và
 *     + lịch ghi đúng lớp của SV, hoặc
 *     + lịch chung (để trống lớp) của NGÀNH + KHÓA SV đã khai và được duyệt [KH1];
 *       hồ sơ cũ chưa có khóa -> ngành + khóa tra từ dữ liệu lớp (CTĐT/lịch); lớp chưa có dữ liệu -> không có lịch chung, hoặc
 *     + [LC1] buổi của lớp khác mà lớp SV học cùng (schedule_classes), hoặc
 *     + [GHEP1] buổi của môn học ghép đã duyệt; buổi cùng môn ở lớp gốc thì ẩn.
 * Mỗi buổi chỉ là một dòng schedules nên không bao giờ hiện hai lần.
 * Trả về { sql, params ($1..$7, bí danh bảng "sch"), titleSql (tên môn theo khung của lớp SV; cần LEFT JOIN curriculum_plans cp), attend, user, classInfo }.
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
  const courses = u.approved ? await coursePlan(userId, u.class_name) : { attend: new Map(), hide: [] };
  return {
    sql: `(
           sch.user_id = $1
           OR (
             $2::boolean AND sch.schedule_scope = 'academic'
             AND (
               sch.id = ANY($6::int[])
               OR (
                 sch.id <> ALL($7::int[])
                 AND (
                   ($3::text <> '' AND UPPER(TRIM(sch.class_name)) = $3)
                   OR ($3::text <> '' AND EXISTS (SELECT 1 FROM schedule_classes sc WHERE sc.schedule_id = sch.id AND UPPER(TRIM(sc.class_name)) = $3))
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
             )
           )
         )`,
    params: [
      userId,
      !!u.approved,
      String(u.class_name || '').trim().toUpperCase(),
      pairs.map((p) => p.major),
      pairs.map((p) => p.cohortKey),
      [...courses.attend.keys()],
      courses.hide,
    ],
    titleSql: `COALESCE((SELECT scp.subject_name FROM schedule_classes sc JOIN curriculum_plans scp ON scp.id = sc.curriculum_plan_id
                         WHERE sc.schedule_id = sch.id AND UPPER(TRIM(sc.class_name)) = $3 LIMIT 1), cp.subject_name, sch.title)`,
    codeSql: `COALESCE((SELECT scp.subject_code FROM schedule_classes sc JOIN curriculum_plans scp ON scp.id = sc.curriculum_plan_id
                        WHERE sc.schedule_id = sch.id AND UPPER(TRIM(sc.class_name)) = $3 LIMIT 1), cp.subject_code, sch.subject_code)`,
    attend: courses.attend, // id buổi -> { name, className } của môn học ghép
    user: u,
    classInfo,
  };
};

/**
 * [NGHI1] Chiều ngược của ownScheduleFilter: MỘT buổi học trường -> id mọi sinh viên có buổi đó trong thời khóa biểu
 * (lớp chính, lớp học cùng, lịch chung ngành + khóa, môn học ghép đã duyệt; trừ người đã ẩn môn này ở lớp gốc).
 * Hai hàm phải luôn khớp nhau: sửa điều kiện ở một bên thì sửa bên kia (bộ test TC-NG so từng sinh viên).
 */
const studentsOfSession = async (scheduleId) => {
  const { rows: parts } = await pool.query(
    `SELECT UPPER(TRIM(COALESCE(class_name, ''))) AS cls, LOWER(TRIM(COALESCE(faculty_major, ''))) AS major, TRIM(COALESCE(cohort, '')) AS cohort,
            UPPER(TRIM(COALESCE(code, ''))) AS code, LOWER(TRIM(COALESCE(name, ''))) AS name
     FROM ${CLASS_SESSIONS_SQL} cs WHERE cs.schedule_id = $1`,
    [scheduleId]
  );
  if (!parts.length) return [];
  const common = parts.find((x) => !x.cls) || null; // buổi để trống lớp = lịch chung ngành + khóa
  const key = cohortKey(common?.cohort);
  // Lịch chung: tìm trước các lớp có dữ liệu (CTĐT/lịch) thuộc đúng ngành + khóa này (cùng quy tắc với resolveClassInfo)
  const classes = common?.major ? (await pool.query(
    `SELECT cls, COALESCE(BOOL_OR(ck = $2) OR BOOL_AND(ck = ''), FALSE) AS same_cohort
     FROM (
       SELECT UPPER(TRIM(class_name)) AS cls, faculty_major AS m, ${COHORT_KEY_SQL('cohort')} AS ck FROM schedules WHERE schedule_scope = 'academic'
       UNION ALL SELECT UPPER(TRIM(class_name)), faculty_major, ${COHORT_KEY_SQL('cohort')} FROM schedule_classes
       UNION ALL SELECT UPPER(TRIM(class_name)), major_name, ${COHORT_KEY_SQL('cohort')} FROM curriculum_plans
     ) x WHERE COALESCE(cls, '') <> '' AND LOWER(TRIM(m)) = $1 GROUP BY cls`,
    [common.major, key || '-']
  )).rows : [];
  const pick = (anyCohort) => classes.filter((c) => anyCohort || c.same_cohort).map((c) => c.cls);

  const { rows } = await pool.query(
    `WITH parts AS (SELECT * FROM unnest($1::text[], $2::text[], $3::text[]) AS p(cls, code, name)),
     st AS (
       SELECT id, UPPER(TRIM(COALESCE(class_name, ''))) AS cls, LOWER(TRIM(COALESCE(faculty, ''))) AS major, ${COHORT_KEY_SQL('cohort')} AS ck
       FROM users WHERE role = 'student' AND COALESCE(is_active, TRUE) AND COALESCE(is_verified, FALSE) AND COALESCE(verification_status, 'pending') = 'approved'
     ),
     mine AS ( -- môn học ghép đã duyệt trùng môn của buổi này
       SELECT st.id,
              BOOL_OR(sc.class_name IS NOT NULL AND (UPPER(TRIM(sc.class_name)) = p.cls OR (p.cls = '' AND UPPER(TRIM(sc.class_name)) = ANY($4::text[])))) AS attend,
              BOOL_OR(p.cls = '' OR p.cls = st.cls) AS own
       FROM student_courses sc JOIN st ON st.id = sc.user_id
       JOIN parts p ON (COALESCE(TRIM(sc.subject_code), '') <> '' AND UPPER(TRIM(sc.subject_code)) = p.code) OR LOWER(TRIM(sc.subject_name)) = p.name
       WHERE sc.status = 'approved' GROUP BY st.id
     )
     SELECT st.id FROM st LEFT JOIN mine m ON m.id = st.id
     WHERE m.attend IS TRUE OR (m.own IS NOT TRUE AND (
       (st.cls <> '' AND EXISTS (SELECT 1 FROM parts p WHERE p.cls = st.cls))
       OR ($5::boolean AND CASE WHEN LENGTH(st.ck) = 2 AND st.major <> '' THEN st.major = $6 AND ($7::boolean OR st.ck = $8)
                                ELSE st.cls = ANY($9::text[]) END)
     ))
     ORDER BY st.id`,
    [
      parts.map((x) => x.cls), parts.map((x) => x.code), parts.map((x) => x.name),
      pick(!key), Boolean(common), common?.major || '', !common?.cohort, key, pick(!common?.cohort),
    ]
  );
  return rows.map((r) => r.id);
};

/**
 * @param {number} userId
 * @param {{ subjects?: string[], targetGoal?: string }} input  môn trong hồ sơ học tập của SV (app gửi lên)
 */
const buildFacts = async (userId, { subjects = [], targetGoal = 'KhaGioi' } = {}) => {
  const own = await ownScheduleFilter(userId);
  const [schedRes, statRes, lastRes, streakRes] = await Promise.all([
    pool.query(
      `SELECT ${own.titleSql} AS title, sch.schedule_type,
              TO_CHAR(sch.specific_date, 'YYYY-MM-DD') AS d, (sch.specific_date - ${TODAY_VN}) AS days
       FROM schedules sch
       LEFT JOIN curriculum_plans cp ON sch.curriculum_plan_id = cp.id
       WHERE ${own.sql}
         AND sch.cancelled_at IS NULL -- [NGHI1] buổi nghỉ không nhắc "hôm nay có tiết", "sắp thi"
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

// [ST1] Môn SV đang học: có buổi (lịch lớp, buổi học chung, môn học ghép, lịch cá nhân) trong khoảng 3 tuần trước đến 5 tuần tới.
// Dùng để gợi ý học liệu, đề thi. codes: mã môn theo khung của lớp SV và mã ở lớp học cùng (cùng một buổi học).
const currentSubjects = async (userId) => {
  const own = await ownScheduleFilter(userId);
  const { rows } = await pool.query(
    `SELECT DISTINCT ${own.titleSql} AS name, ${own.codeSql} AS code, COALESCE(cp.subject_name, sch.title) AS base_name,
            COALESCE(cp.subject_code, sch.subject_code) AS base_code
     FROM schedules sch LEFT JOIN curriculum_plans cp ON cp.id = sch.curriculum_plan_id
     WHERE ${own.sql} AND sch.specific_date BETWEEN ${TODAY_VN} - 21 AND ${TODAY_VN} + 35`,
    own.params
  );
  return {
    majors: [...new Set([own.user.faculty, ...own.classInfo.majors].map((m) => String(m || '').trim()).filter(Boolean))], // [APP1] ngành SV khai và ngành của lớp
    names: new Set(rows.flatMap((r) => [subjectKey(r.name), subjectKey(r.base_name)]).filter(Boolean)),
    codes: new Set(rows.flatMap((r) => [r.code, r.base_code]).map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)),
  };
};

module.exports = { CLASS_SESSIONS_SQL, currentSubjects, buildFacts, sameSubject, subjectKey, ownScheduleFilter, studentsOfSession, resolveClassInfo, cohortKey, normalizeCohort, splitCohorts, isAllCohorts };
