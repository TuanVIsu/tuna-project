// utils/pendingStudents.js — [DTC1] Hàng chờ duyệt sinh viên: danh sách, cảnh báo đối chiếu lớp, duyệt một lượt.
// Quy tắc "hồ sơ nào duyệt được ngay" chỉ nằm ở đây; trang quản trị hiển thị `warnings` và `ready` do server trả về.
const pool = require('../config/db');
const { resolveClassInfo, normalizeCohort, cohortKey } = require('../rules/facts');

const cohortText = (c) => {
  const k = cohortKey(c);
  if (k.length < 2) return String(c || '');
  return Number(k) <= (new Date().getFullYear() + 1) % 100 ? `Khóa 20${k}` : `Khóa ${k}`;
};

/** [SC2][CL1] Đối chiếu lớp SV khai với Khung CTĐT và lịch trường. Đang xin sửa hồ sơ thì xét hồ sơ sau khi sửa. */
const profileWarnings = (row, info) => {
  const u = { ...row, ...row.profileRequest?.changes };
  const list = [];
  if (!u.cohort) list.push('SV chưa chọn khóa');
  if (!u.className) return list;
  if (!info.known) {
    list.push(`Lớp ${u.className} chưa có trong Khung CTĐT hay lịch nào: kiểm tra lại lớp, ngành, khóa SV khai`);
    return list;
  }
  const { majors, cohorts } = info;
  if (majors.length > 1 || cohorts.length > 1) {
    list.push(`Lớp ${u.className} đang thuộc nhiều ngành/khóa (${[...majors, ...cohorts.map(cohortText)].join(', ')}): kiểm tra lại dữ liệu nhập`);
  }
  const own = String(u.faculty || '').trim().toLowerCase();
  if (majors.length && !majors.some((m) => m.toLowerCase() === own)) {
    list.push(`Lớp ${u.className} thuộc ngành ${majors.join(', ')}, SV khai "${u.faculty || '(trống)'}"`);
  }
  if (u.cohort && cohorts.length && !cohorts.includes(normalizeCohort(u.cohort))) {
    list.push(`Lớp ${u.className} thuộc ${cohorts.map(cohortText).join(', ')}, SV khai ${cohortText(u.cohort)}`);
  }
  return list;
};

// Nội dung hồ sơ lúc xét: khi ghi phải còn y nguyên, SV vừa sửa thì để lại cho lần duyệt sau
const STAMP = `jsonb_build_array(u.name, u.student_code, u.class_name, u.faculty, u.cohort)::text`;

/** Hàng chờ duyệt: hồ sơ mới, hồ sơ bị từ chối và yêu cầu sửa hồ sơ. ready = duyệt được ngay, không cần admin xem lại. */
const listPending = async () => {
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
        CASE WHEN u.profile_request->>'status' = 'pending' THEN u.profile_request END AS "profileRequest",
        ${STAMP} AS stamp
       FROM users u
       WHERE (u.verification_status = 'pending' OR u.verification_status = 'rejected' OR u.is_verified = FALSE
              OR u.profile_request->>'status' = 'pending')
         AND u.role = 'student'
       ORDER BY COALESCE((u.profile_request->>'at')::timestamptz, u.created_at) DESC`
  );
  const cache = new Map();
  for (const r of rows) {
    const key = String(r.profileRequest?.changes.className || r.className || '').trim().toUpperCase(); // [HS1] đối chiếu lớp SV xin chuyển tới
    if (!cache.has(key)) cache.set(key, await resolveClassInfo(key));
    const info = cache.get(key);
    r.classKnown = info.known;
    r.classMajors = info.majors.length ? info.majors.join(' | ') : null;
    r.classCohorts = info.cohorts.length ? info.cohorts.join(' | ') : null;
    r.warnings = profileWarnings(r, info);
    r.ready = r.verificationStatus === 'pending' && !r.profileRequest && !r.warnings.length
      && [r.name, r.studentCode, r.className].every((v) => String(v || '').trim());
  }
  return rows;
};

/** Duyệt một lượt: chỉ những người trong ids mà server xét lại vẫn sẵn sàng. Trả về các sinh viên vừa được duyệt. */
const approveReady = async (ids) => {
  const wanted = new Set(ids);
  const ready = (await listPending()).filter((r) => r.ready && wanted.has(r.id));
  if (!ready.length) return [];
  const { rows } = await pool.query(
    `UPDATE users u SET is_verified = TRUE, verification_status = 'approved', profile_request = NULL
     FROM unnest($1::int[], $2::text[]) AS p(id, stamp)
     WHERE u.id = p.id AND u.role = 'student' AND COALESCE(u.verification_status, 'pending') = 'pending' AND ${STAMP} = p.stamp
     RETURNING u.id, u.name, u.student_code AS "studentCode", u.class_name AS "className"`,
    [ready.map((r) => r.id), ready.map((r) => r.stamp)]
  );
  return rows;
};

module.exports = { listPending, approveReady };
