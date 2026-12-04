// tests/seed/gen.js
// Sinh dữ liệu kiểm thử toàn diện cho CSDL TUNA (23 bảng) -> 02_du_lieu_mau.sql (cùng thư mục).
// Chạy: node tests/seed/gen.js            (trong tuna_server)
// Ngày tháng viết tương đối theo CURRENT_DATE để dữ liệu luôn "mới" bất kể ngày nạp.
// 01_tao_bang.sql = pg_dump --schema-only --no-owner --no-privileges của CSDL kiểm thử (đã bỏ dòng \restrict, SET, CREATE SCHEMA).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const CONTENT = require('./content');
const { buildSchool } = require('./school');

const OUT = process.argv[2] || __dirname;
fs.mkdirSync(OUT, { recursive: true });
const PASSWORD = 'TunaTest@2026';
// bcrypt của PASSWORD, cố định để mỗi lần sinh lại tài khoản mặc định không đổi (bcryptjs.compareSync(PASSWORD, HASH) === true)
const HASH = '$2b$10$ONe48YxuAj3wHKAXtpIz7.4ULd66emU3CZWQn020aZHU.hWlbCXFW';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---- tiện ích SQL ----
const raw = (s) => ({ raw: s });
const J = (v) => ({ raw: `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`, v });
const lit = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (v && v.raw) return v.raw;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return `ARRAY[${v.map(lit).join(', ')}]::text[]`;
  if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
};
const day = (n) => raw(n === 0 ? 'CURRENT_DATE' : `CURRENT_DATE ${n > 0 ? '+' : '-'} ${Math.abs(n)}`);
const ts = (dayOffset, hh = 8, mm = 0) => raw(`(CURRENT_DATE ${dayOffset >= 0 ? '+' : '-'} ${Math.abs(dayOffset)} + TIME '${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'`);
const dow = (n) => raw(`(EXTRACT(ISODOW FROM CURRENT_DATE ${n >= 0 ? '+' : '-'} ${Math.abs(n)})::int + 1)`);
const sections = [];
const insert = (table, rows, comment) => {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  rows.forEach((r) => { if (Object.keys(r).join() !== cols.join()) throw new Error(`${table}: cột lệch ${Object.keys(r)} vs ${cols}`); });
  sections.push(`-- ${table}: ${comment} (${rows.length} dòng)\nINSERT INTO public.${table} (${cols.join(', ')}) VALUES\n${rows.map((r) => '  (' + cols.map((c) => lit(r[c])).join(', ') + ')').join(',\n')};\n`);
};
// số giả ngẫu nhiên cố định (chạy lại ra cùng dữ liệu)
let seed = 20261204;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

// =============== 1. Đào tạo ===============
// key: mã ngắn dùng trong school.js (không phải cột của bảng)
const MAJORS = [
  { id: 1, key: 'HTTT', major_code: '7480104', major_name: 'Hệ Thống Thông Tin', total_years: 4, semesters_per_year: 3, total_credits_required: 130, is_active: true, applied_cohort: 'K23, K24' },
  { id: 2, key: 'CNTT', major_code: '7480201', major_name: 'Công Nghệ Thông Tin', total_years: 4, semesters_per_year: 3, total_credits_required: 135, is_active: true, applied_cohort: 'ALL' },
  { id: 3, key: 'KTPM', major_code: '7480103', major_name: 'Kỹ Thuật Phần Mềm', total_years: 4.5, semesters_per_year: 2, total_credits_required: 140, is_active: true, applied_cohort: 'K24, Khóa 2025' },
  { id: 4, key: 'QTKD', major_code: '7340101', major_name: 'Quản Trị Kinh Doanh', total_years: 3.5, semesters_per_year: 2, total_credits_required: 120, is_active: false, applied_cohort: 'K22' },
  { id: 5, key: 'ANM', major_code: '7480202', major_name: 'An Ninh Mạng', total_years: 4, semesters_per_year: 3, total_credits_required: 132, is_active: true, applied_cohort: 'K26' },
  { id: 6, key: 'KHMT', major_code: '7480101', major_name: 'Khoa Học Máy Tính', total_years: 4, semesters_per_year: 3, total_credits_required: 135, is_active: true, applied_cohort: 'K25, K26' },
];
insert('faculty_majors', MAJORS.map(({ key, ...m }) => ({ ...m, created_at: ts(m.id > 4 ? -20 : -200) })),
  '5 ngành đang mở (danh sách khóa, ALL, khóa viết kiểu "Khóa 2025"; KHMT chưa có lớp) + 1 ngành đã ngừng');

insert('academic_cohorts', [
  { id: 1, cohort_code: 'K22', admission_year: 2022, is_active: false, created_at: ts(-900) },
  { id: 2, cohort_code: 'K23', admission_year: 2023, is_active: true, created_at: ts(-600) },
  { id: 3, cohort_code: 'K24', admission_year: 2024, is_active: true, created_at: ts(-300) },
  { id: 4, cohort_code: 'K25', admission_year: 2025, is_active: true, created_at: ts(-60) },
  { id: 5, cohort_code: 'K26', admission_year: 2026, is_active: true, created_at: ts(-30) },
], 'K22 đã đóng, K23-K26 đang học');

// Khung CTĐT đủ 4 năm của 8 lớp + thời khóa biểu học kỳ hiện tại (năm học 2026-2027, HK1) -> school.js
const SCHOOL = buildSchool({ MAJORS, refYear: 2026 });
const PLANS = SCHOOL.plans.map((p, i) => ({ id: i + 1, ...p, created_at: ts(-150) }));
// trường hợp biên giữ từ bộ cũ: khung CTĐT ghi khóa kiểu chữ "Khóa 2025" và không ghi lớp
[[1, 'TT101', 'Tin học đại cương', 3, 'mandatory', null], [1, 'KTPM101', 'Nhập môn công nghệ phần mềm', 3, 'mandatory', null],
  [2, 'CNTT301', 'Lập trình Web', 3, 'mandatory', 'TT101'], [2, 'KTPM202', 'Kiểm thử phần mềm', 3, 'elective', 'KTPM101']].forEach(([si, code, name, cr, type, pre], i, all) => {
  PLANS.push({ id: PLANS.length + 1, major_code: MAJORS[2].major_code, major_name: MAJORS[2].major_name, cohort: 'Khóa 2025', class_name: null, academic_year: '2025-2026',
    semester_index: si, semester_name: `Học kỳ ${si}`, subject_code: code, subject_name: name, credits_structure: `${cr}(${cr - 1},1,${cr * 2})`, credits: cr,
    subject_type: type, difficulty_base: type === 'elective' ? 1.0 : 1.5, prerequisite: pre, cumulative_credits: all.slice(0, i + 1).reduce((s, x) => s + x[3], 0), created_at: ts(-150) });
});
insert('curriculum_plans', PLANS, 'khung CTĐT đủ 4 năm của 8 lớp (4 ngành), có môn tự chọn, môn tiên quyết, 1 khung ghi "Khóa 2025" không ghi lớp');
const planOfName = (cls, name) => PLANS.find((p) => p.class_name === cls && p.subject_name === name);

// =============== 2. Người dùng ===============
const U = [];
const user = (o) => {
  const base = {
    id: U.length + 1, auth_user_id: null, zalo_id: null, google_id: null, email: null, password_hash: null, name: '', avatar: null,
    role: 'student', custom_permissions: [], student_code: null, class_name: null, faculty: null, total_credits: 0, assigned_subject: null,
    is_active: true, is_verified: true, verification_status: 'approved', is_locked: false, lock_until: null, lock_reason: null,
    warning_count: 0, warning_reason: null, xp_points: 0, current_streak: 0, longest_streak: 0, streak_freeze_count: 1,
    last_active_date: day(0), otp_code: null, otp_expires_at: null, created_at: ts(-120), last_warning_reason: null, avatar_version: null, cohort: null,
  };
  const u = { ...base, ...o };
  U.push(u);
  return u;
};
const admin = user({ email: 'admin@tuna.test', password_hash: HASH, name: 'Quản trị hệ thống', role: 'super_admin', custom_permissions: ['all'], student_code: 'admin', created_at: ts(-400) });
const gv1 = user({ email: 'gv.csdl@tuna.test', password_hash: HASH, name: 'ThS. Trần Minh Khoa', role: 'teacher', custom_permissions: ['curriculum', 'schedules', 'users', 'library', 'community'], student_code: 'gv_khoa', assigned_subject: 'Cơ sở dữ liệu' });
const gv2 = user({ email: 'gv.web@tuna.test', password_hash: HASH, name: 'TS. Lê Thu Hà', role: 'teacher', custom_permissions: ['library', 'community'], student_code: 'gv_ha', assigned_subject: 'Lập trình Web' });
const gvPending = user({ email: 'gv.moi@tuna.test', password_hash: HASH, name: 'Nguyễn Văn Mới (GV chờ duyệt)', role: 'teacher', custom_permissions: ['library'], student_code: 'gv_moi', is_verified: false, verification_status: 'pending' });
const sv = (n, o) => user({ zalo_id: `zalo_test_${String(n).padStart(3, '0')}`, email: `sv${String(n).padStart(3, '0')}@student.tuna.test`, student_code: `23${String(n).padStart(8, '0')}`, ...o });
const S1 = sv(1, { student_code: 'HTTT2311001', name: 'Phạm Gia Bảo', class_name: 'HTTT2311', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', total_credits: 26, xp_points: 1840, current_streak: 6, longest_streak: 14, avatar_version: 1733300000000 });
const S2 = sv(2, { student_code: 'HTTT2311002', name: 'Võ Ngọc Anh', class_name: 'HTTT2311', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', total_credits: 20, xp_points: 960, current_streak: 2, longest_streak: 9 });
const S3 = sv(3, { student_code: 'HTTT2311003', name: 'Đặng Hoàng Long', class_name: 'HTTT2311', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', total_credits: 23, xp_points: 420, current_streak: 0, longest_streak: 4, last_active_date: day(-9), warning_count: 1, warning_reason: 'Ngôn từ không phù hợp trong cộng đồng', last_warning_reason: 'Ngôn từ không phù hợp trong cộng đồng' });
const S4 = sv(4, { student_code: 'HTTT2411001', name: 'Huỳnh Thị Mai', class_name: 'HTTT2411', faculty: 'Hệ Thống Thông Tin', cohort: 'K24', total_credits: 9, xp_points: 300, current_streak: 1, longest_streak: 3 });
const S5 = sv(5, { student_code: 'CNTT2411001', name: 'Lý Quốc Thịnh', class_name: 'CNTT2411', faculty: 'Công Nghệ Thông Tin', cohort: 'K24', total_credits: 13, xp_points: 2210, current_streak: 21, longest_streak: 21, streak_freeze_count: 0 });
const S6 = sv(6, { student_code: 'CNTT2411002', name: 'Trương Bảo Ngọc', class_name: 'CNTT2411', faculty: 'Công Nghệ Thông Tin', cohort: 'K24', total_credits: 6, xp_points: 80 });
const S7 = sv(7, { student_code: 'KTPM2511001', name: 'Ngô Đức Tài', class_name: null, faculty: 'Kỹ Thuật Phần Mềm', cohort: 'K25', total_credits: 0, xp_points: 40 }); // chưa có lớp
const S8 = sv(8, { student_code: 'KTPM2511002', name: 'Bùi Thanh Tâm (chờ duyệt)', class_name: 'KTPM2511', faculty: 'Kỹ Thuật Phần Mềm', cohort: 'K25', is_verified: false, verification_status: 'pending' });
const S9 = sv(9, { student_code: 'HTTT2399001', name: 'Châu Minh Khang (bị từ chối)', class_name: 'HTTT2399', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', is_verified: false, verification_status: 'rejected' });
const S10 = sv(10, { student_code: 'HTTT2311004', name: 'Tạ Văn Phúc (bị khóa chat)', class_name: 'HTTT2311', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', is_locked: true, lock_until: raw("NOW() + INTERVAL '3 days'"), lock_reason: 'Spam liên tục trong nhóm cộng đồng', warning_count: 3, warning_reason: 'Spam', last_warning_reason: 'Spam liên tục trong nhóm cộng đồng', xp_points: 150 });
const S11 = sv(11, { student_code: 'HTTT2311005', name: 'Lâm Thị Hồng (ngừng hoạt động)', class_name: 'HTTT2311', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', is_active: false, last_active_date: day(-60) });
const S12 = sv(12, { student_code: 'HTTT2311006', name: 'Đoàn Khánh Vy (hồ sơ cũ, chưa có khóa)', class_name: 'HTTT2311', faculty: 'Hệ Thống Thông Tin', cohort: null, xp_points: 610, current_streak: 3, longest_streak: 7 });
const S13 = sv(13, { student_code: 'CNTT2411003', name: 'Hồ Tuấn Kiệt (đăng nhập Google)', zalo_id: null, google_id: 'google_test_013', class_name: 'CNTT2411', faculty: 'Công Nghệ Thông Tin', cohort: 'K24', otp_code: '482913', otp_expires_at: raw("NOW() + INTERVAL '5 minutes'") });
// ---- [SEED2] tài khoản thêm (id 18+), không đổi 17 tài khoản mặc định ở trên ----
const gvTu = user({ email: 'gv.tu@tuna.test', password_hash: HASH, name: 'ThS. Nguyễn Đình Tứ', role: 'teacher', custom_permissions: ['schedules', 'library', 'community'], student_code: 'gv_tu', assigned_subject: 'Hệ thống phân tán', created_at: ts(-100) });
const gvVinh = user({ email: 'gv.vinh@tuna.test', password_hash: HASH, name: 'ThS. Võ Thanh Vinh', role: 'teacher', custom_permissions: ['library', 'community'], student_code: 'gv_vinh', assigned_subject: 'An toàn mạng', created_at: ts(-100) });
const gvHanh = user({ email: 'gv.hanh@tuna.test', password_hash: HASH, name: 'ThS. Nguyễn Thị Hồng Hạnh', role: 'teacher', custom_permissions: ['curriculum', 'schedules', 'users'], student_code: 'gv_hanh', assigned_subject: 'Quản trị dự án CNTT', created_at: ts(-100) });
// số giả ngẫu nhiên riêng cho phần thêm, để không làm lệch dữ liệu cũ (rnd) của tài khoản mặc định
let seed2 = 20261205;
const rnd2 = () => ((seed2 = (seed2 * 1103515245 + 12345) % 2147483648) / 2147483648);
const HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đỗ', 'Bùi', 'Đặng', 'Phan', 'Huỳnh', 'Dương', 'Lương', 'Mai', 'Cao'];
const DEM = ['Văn', 'Thị', 'Minh', 'Thanh', 'Quốc', 'Ngọc', 'Hữu', 'Gia', 'Thu', 'Đức', 'Khánh', 'Hoài'];
const TEN = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hiếu', 'Khôi', 'Linh', 'Nam', 'Nhi', 'Phong', 'Quân', 'Sơn', 'Trang', 'Uyên', 'Việt', 'Yến', 'Hải', 'Lan', 'Toàn', 'Thư', 'Kiên', 'Duy', 'Hà', 'Tú'];
const MAJOR_NAME = { HTTT: 'Hệ Thống Thông Tin', CNTT: 'Công Nghệ Thông Tin', KTPM: 'Kỹ Thuật Phần Mềm', ANM: 'An Ninh Mạng' };
const NEW_SV = [];
let svN = 100;
for (const [cls, firstSeq, count] of [['HTTT2312', 1, 6], ['HTTT2411', 2, 5], ['CNTT2411', 4, 3], ['KTPM2511', 3, 5], ['ANM2611', 1, 6]]) {
  const c = SCHOOL.CLASSES.find((x) => x.name === cls);
  for (let i = 0; i < count; i++) {
    svN += 1;
    const k = svN - 101;
    const u = sv(svN, {
      student_code: `${cls}${String(firstSeq + i).padStart(3, '0')}`, name: `${HO[k % HO.length]} ${DEM[(k * 5) % DEM.length]} ${TEN[k % TEN.length]}`,
      class_name: cls, faculty: MAJOR_NAME[c.major], cohort: c.cohort, xp_points: 50 + Math.floor(rnd2() * 1500), created_at: ts(-110 + k),
      current_streak: k % 4, longest_streak: (k % 4) + (k % 7), last_active_date: day(-(k % 3)),
    });
    u.skill = 0.45 + rnd2() * 0.5;
    u.major = c.major;
    NEW_SV.push(u);
  }
}
// [SEED4] SV của 2 lớp thêm (CNTT2311 = CNTT K23, KTPM2411 = KTPM K24): dãy ngẫu nhiên riêng (rnd3) và mảng riêng,
// để điểm / lượt làm bài / id của 45 tài khoản cũ giữ nguyên từng byte
let seed3 = 20261206;
const rnd3 = () => ((seed3 = (seed3 * 1103515245 + 12345) % 2147483648) / 2147483648);
const NEW_SV2 = [];
for (const [cls, count] of [['CNTT2311', 5], ['KTPM2411', 5]]) {
  const c = SCHOOL.CLASSES.find((x) => x.name === cls);
  for (let i = 0; i < count; i++) {
    svN += 1;
    const k = svN - 101;
    const u = sv(svN, {
      student_code: `${cls}${String(i + 1).padStart(3, '0')}`, name: `${HO[(k * 3) % HO.length]} ${DEM[(k * 7) % DEM.length]} ${TEN[(k * 11) % TEN.length]}`,
      class_name: cls, faculty: MAJOR_NAME[c.major], cohort: c.cohort, xp_points: 50 + Math.floor(rnd3() * 1500), created_at: ts(-80 + i),
      current_streak: k % 4, longest_streak: (k % 4) + (k % 5), last_active_date: day(-(k % 3)),
    });
    u.skill = 0.45 + rnd3() * 0.5;
    u.major = c.major;
    NEW_SV2.push(u);
  }
}
// điểm các học kỳ đã qua (tổng tín chỉ đạt = total_credits)
const LETTERS = [['A', 4, 0.9], ['B+', 3.5, 0.78], ['B', 3, 0.66], ['C+', 2.5, 0.54], ['C', 2, 0.42], ['D+', 1.5, 0.3], ['D', 1, 0.18], ['F', 0, 0]];
const NEW_GRADES = [];
for (const u of NEW_SV) {
  const cur = SCHOOL.curOf[u.class_name];
  for (const p of PLANS.filter((x) => x.class_name === u.class_name && x.semester_index < cur)) {
    const score = Math.min(1, Math.max(0, u.skill + (rnd2() - 0.5) * 0.45));
    const [letter, num] = LETTERS.find(([, , min]) => score >= min);
    NEW_GRADES.push({ u, code: p.subject_code, name: p.subject_name, cr: p.credits, letter, num, passed: letter !== 'F', sem: p.semester_index, yr: p.academic_year });
  }
  u.total_credits = NEW_GRADES.filter((g) => g.u === u && g.passed).reduce((sum, g) => sum + g.cr, 0);
}
for (const u of NEW_SV2) { // [SEED4] cùng cách tính, dùng rnd3
  const cur = SCHOOL.curOf[u.class_name];
  for (const p of PLANS.filter((x) => x.class_name === u.class_name && x.semester_index < cur)) {
    const score = Math.min(1, Math.max(0, u.skill + (rnd3() - 0.5) * 0.45));
    const [letter, num] = LETTERS.find(([, , min]) => score >= min);
    NEW_GRADES.push({ u, code: p.subject_code, name: p.subject_name, cr: p.credits, letter, num, passed: letter !== 'F', sem: p.semester_index, yr: p.academic_year });
  }
  u.total_credits = NEW_GRADES.filter((g) => g.u === u && g.passed).reduce((sum, g) => sum + g.cr, 0);
}
insert('users', U.map(({ skill, major, ...u }) => u), '1 super_admin, 5 GV đã duyệt + 1 GV chờ duyệt, 13 SV mặc định với đủ trạng thái (duyệt/chờ/từ chối/khóa chat/ngừng/chưa có khóa/chưa có lớp/Google+OTP) + 35 SV thêm cho 8 lớp');
const ACTIVE = [S1, S2, S3, S4, S5, S6, S12, S13];

// 1x1 PNG xanh
insert('user_avatars', [{ user_id: S1.id, mime: 'image/png', data: raw("decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAEVgH/1qOvIAAAAABJRU5ErkJggg==', 'base64')"), updated_at: ts(-5) }], 'ảnh đại diện tự tải lên (1-1 với users)');

// =============== 3. Lịch & tiến độ ===============
const SCH = [];
const sch = (o) => SCH.push({
  id: SCH.length + 1, schedule_scope: 'academic', user_id: null, student_code: null, faculty_major: null, class_name: null, cohort: null,
  title: '', subject_code: null, curriculum_plan_id: null, credits: 3, teacher_name: null, room: null, schedule_type: 'study',
  day_of_week: null, specific_date: null, start_period: null, end_period: null, time_slot: null, note: null, created_at: ts(-30), ...o,
});
// Ngày học = thứ Hai của tuần hiện tại + 7*w + (thứ - 2); tuần bắt đầu từ thứ Hai nên lịch luôn đúng thứ
const weekDay = (w, d) => { const n = 7 * w + (d - 2); return raw(`date_trunc('week', CURRENT_DATE)::date ${n >= 0 ? '+' : '-'} ${Math.abs(n)}`); };
// lịch lớp của học kỳ hiện tại do school.js xếp (đã kiểm tra không trùng lớp / giảng viên / phòng)
for (const r of SCHOOL.schedules) {
  const planId = r.plan ? SCHOOL.plans.indexOf(r.plan) + 1 : null;
  sch({ faculty_major: r.faculty_major, class_name: r.class_name, cohort: r.cohort, title: r.title, subject_code: r.subject_code, curriculum_plan_id: planId,
    credits: r.credits, teacher_name: r.teacher_name, room: r.room, schedule_type: r.schedule_type, day_of_week: r.d,
    specific_date: r.w === null ? null : weekDay(r.w, r.d), start_period: r.sp, end_period: r.ep, time_slot: `Tiết ${r.sp} - ${r.ep}`, note: r.note });
}
// lịch cá nhân
sch({ schedule_scope: 'personal', user_id: S1.id, student_code: S1.student_code, title: 'Học nhóm ôn CSDL', schedule_type: 'custom', day_of_week: dow(1), specific_date: day(1), time_slot: '19:30 - 21:00', note: 'Thư viện tầng 2', credits: null });
sch({ schedule_scope: 'personal', user_id: S1.id, student_code: S1.student_code, title: 'Tự luyện đề Mạng máy tính', schedule_type: 'practice', day_of_week: dow(3), specific_date: day(3), time_slot: '20:00 - 21:00', credits: null });
sch({ schedule_scope: 'personal', user_id: S5.id, student_code: S5.student_code, title: 'Làm đồ án Web', schedule_type: 'custom', day_of_week: dow(0), specific_date: day(0), time_slot: '19:00 - 21:30', credits: null });
insert('schedules', SCH, 'TKB học kỳ 15 tuần của 8 lớp (lý thuyết hằng tuần, thực hành 2 tuần/lần, nghỉ lễ + học bù, sinh hoạt lớp), thi giữa kỳ tuần tới, thi cuối kỳ, lịch chung ngành-khóa, lịch lặp theo thứ, lịch cá nhân buổi tối');

const GRADES = [];
const grade = (u, code, name, cr, letter, num, passed, sem, yr) => GRADES.push({ id: GRADES.length + 1, user_id: u.id, subject_code: code, subject_name: name, credits: cr, grade_letter: letter, grade_number: num, is_passed: passed, semester_learned: sem, academic_year: yr, created_at: ts(-90) });
for (const [u, g] of [[S1, ['A', 'B+', 'A', 'B']], [S2, ['B', 'C+', 'B+', 'A']], [S3, ['C', 'D+', 'F', 'B']], [S12, ['B+', 'B', 'C', 'A']]]) {
  const subs = [[1, , 'TT101', 'Tin học đại cương', 3], [1, , 'TT102', 'Toán rời rạc', 3], [2, , 'TT201', 'Cấu trúc dữ liệu và giải thuật', 4], [2, , 'TT202', 'Kỹ năng mềm', 2]];
  subs.forEach(([si, , code, name, cr], i) => {
    const map = { A: 4, 'B+': 3.5, B: 3, 'C+': 2.5, C: 2, 'D+': 1.5, D: 1, F: 0 };
    grade(u, code, name, cr, g[i], map[g[i]], g[i] !== 'F', si, '2023-2024');
  });
}
grade(S5, 'TT101', 'Tin học đại cương', 3, 'A', 4, true, 1, '2024-2025');
grade(S5, 'TT103', 'Giải tích', 3, 'B+', 3.5, true, 1, '2024-2025');
for (const g of NEW_GRADES) grade(g.u, g.code, g.name, g.cr, g.letter, g.num, g.passed, g.sem, g.yr);
insert('student_course_grades', GRADES, 'điểm học phần của SV mặc định (có 1 môn F) + điểm mọi học kỳ đã qua của SV thêm (tổng tín chỉ đạt = total_credits)');

const TL = [];
const SLOTS = ['19:30 - 20:15', '20:30 - 21:15', '08:00 - 08:45', '14:30 - 15:15'];
for (const [u, goal] of [[S1, 'HocBong'], [S5, 'KhaGioi'], [S2, 'QuaMon']]) {
  for (let d = -3; d <= 4; d++) {
    const type = ['doc_study', 'quiz', 'flashcard'][(d + 3) % 3];
    const subj = (d + 10) % 2 ? 'Cơ sở dữ liệu' : 'Mạng máy tính';
    TL.push({ id: TL.length + 1, user_id: u.id, subject: u === S5 ? 'Lập trình Web' : subj, goal_level: goal, timeline_date: day(d), time_slot: SLOTS[(d + 3) % 4], task_type: type,
      title: `${type === 'doc_study' ? 'Đọc tài liệu' : type === 'quiz' ? 'Làm trắc nghiệm' : 'Ôn thẻ ghi nhớ'}: ${u === S5 ? 'Lập trình Web' : subj}`,
      description: type === 'doc_study' ? 'Đọc hiểu kiến thức nền tảng & slide lý thuyết' : type === 'quiz' ? 'Thực hành làm đề trắc nghiệm củng cố kiến thức' : 'Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi',
      duration_minutes: type === 'doc_study' ? 30 : 15, is_completed: d < 0 || (d === 0 && u === S5), action_target: type === 'doc_study' ? 'docs' : 'tasks', created_at: ts(-4) });
  }
}
insert('learning_timelines', TL, 'lộ trình 8 ngày (3 ngày trước -> 4 ngày tới) của 3 SV, 3 mục tiêu khác nhau');

const STREAK = [];
const streak = (u, days) => days.forEach((d) => STREAK.push({ id: STREAK.length + 1, user_id: u.id, activity_date: day(-d), xp_earned: 20 + (d % 3) * 10, created_at: ts(-d, 21) }));
streak(S1, [0, 1, 2, 3, 4, 5, 8, 9, 10]); // chuỗi 6 ngày tính cả hôm nay
streak(S2, [1, 2, 6]); // hôm qua có học, hôm nay chưa -> chuỗi 2
streak(S3, [9, 10, 11, 12]); // đã đứt chuỗi
streak(S4, [0]);
streak(S5, Array.from({ length: 21 }, (_, i) => i));
streak(S12, [0, 1, 2]);
insert('streak_logs', STREAK, 'ngày có học, khớp current_streak của SV');

// =============== 4. Học liệu, tài liệu & ngân hàng câu hỏi ===============
const LIB = CONTENT.map((c) => ({
  id: c.libId, faculty_majors: c.subject === 'Cơ sở dữ liệu' ? ['Hệ Thống Thông Tin'] : ['Hệ Thống Thông Tin', 'Công Nghệ Thông Tin', 'Kỹ Thuật Phần Mềm'],
  academic_year: c.year, semester: c.semester, subject_name: c.subject, is_reference: false, resource_type: 'doc', title: c.title, file_type: 'PDF',
  file_size: `${(1.2 + c.libId * 0.7).toFixed(1)} MB`, download_url: `https://example.com/tuna-test/${c.code}.pdf`, embed_url: null, duration: null,
  author: c.libId === 2 ? gv2.name : gv1.name, created_at: ts(-40 + c.libId), sub_category: 'lecture_slide', is_published: true,
  view_count: 30 * c.libId, download_count: 7 * c.libId, curriculum_subject_code: c.code,
}));
LIB.push({ ...LIB[0], id: 4, title: 'Video: Chuẩn hóa dữ liệu 1NF - 3NF', resource_type: 'video', file_type: 'MP4', file_size: null, download_url: '#', embed_url: 'https://www.youtube.com/embed/tuna-test', duration: '18:42', sub_category: 'video_lecture', view_count: 12, download_count: 0, created_at: ts(-10) });
LIB.push({ ...LIB[1], id: 5, title: 'Tài liệu tham khảo: MDN Web Docs (bản nháp, chưa đăng)', is_reference: true, sub_category: 'reference', is_published: false, view_count: 0, download_count: 0, created_at: ts(-2) });
// [SEED3] Học liệu môn của học kỳ đang học (HTTT2311 = Năm 4 Kỳ 1, HTTT2411 = Năm 3 Kỳ 1), mã môn khớp khung CTĐT
const curLib = (id, code, subject, year, title, o = {}) => LIB.push({ ...LIB[0], id, faculty_majors: ['Hệ Thống Thông Tin'], academic_year: year, semester: 1,
  subject_name: subject, title, curriculum_subject_code: code, download_url: `https://example.com/tuna-test/${code}.pdf`, file_size: '2.4 MB',
  author: gv1.name, view_count: 5 * id, download_count: id, created_at: ts(-20 + id), ...o });
curLib(6, 'HT4103', 'Phát triển ứng dụng IoT', 4, 'Bài giảng Phát triển ứng dụng IoT - Chương 1-3');
curLib(7, 'HT4101', 'Hệ thống phân tán', 4, 'Slide Hệ thống phân tán - Mô hình client/server và RPC', { author: gv2.name });
curLib(8, 'HT3101', 'Phát triển ứng dụng Web', 3, 'Giáo trình Phát triển ứng dụng Web (HTML, CSS, JavaScript)', { author: gv2.name });
curLib(9, 'HT3103', 'Khai phá dữ liệu (Data Mining)', 3, 'Video: Thuật toán phân cụm K-Means', { resource_type: 'video', file_type: 'MP4', file_size: null,
  download_url: '#', embed_url: 'https://www.youtube.com/embed/tuna-test-kmeans', duration: '22:10', sub_category: 'video_lecture' });
insert('admin_library_resources', LIB, '3 bài giảng có nội dung, 1 video, 1 tài liệu tham khảo chưa đăng, 4 học liệu môn học kỳ hiện tại của HTTT2311/HTTT2411');

const DOCS = [
  { id: 'doc_test_s1_ghichu', user_id: S1.id, name: 'Ghi chú SQL của Bảo.txt', subject: 'Cơ sở dữ liệu', type: 'TXT',
    content: 'Ghi chú cá nhân về SQL. INNER JOIN chỉ lấy các dòng khớp ở cả hai bảng. Hàm COUNT(*) đếm mọi dòng, COUNT(cột) bỏ qua giá trị NULL. Giao dịch (transaction) đảm bảo tính nguyên tử: hoặc tất cả câu lệnh thành công, hoặc không câu nào được ghi.' },
  { id: 'doc_test_s5_tomtat', user_id: S5.id, name: 'Tóm tắt AI - Lập trình Web', subject: 'Lập trình Web', type: 'AI_SUMMARY',
    content: 'Tóm tắt: HTML tạo cấu trúc, CSS tạo giao diện, JavaScript tạo tương tác. Dùng fetch để gọi API, xử lý mã trạng thái 401/403/404.' },
  { id: 'doc_test_s2_rong', user_id: S2.id, name: 'Đề cương rỗng.docx', subject: null, type: 'DOCX', content: '' },
];
insert('user_documents', DOCS.map((d) => ({ id: d.id, user_id: d.user_id, name: d.name, size: `${Math.max(1, Math.round(d.content.length / 100))} KB`, content: d.content, download_url: '', created_at: ts(-6), subject: d.subject, type: d.type })), 'tài liệu SV tải lên (có 1 tài liệu rỗng)');

// doc_index / doc_chunks / chunk_texts
const DI = []; const DC = []; const CT = [];
const indexDoc = (key, owner, vis, title, subject, chunks, storeText) => {
  DI.push({ doc_key: key, owner_user_id: owner, visibility: vis, title, subject, doc_hash: sha(chunks.join('\n')), chunk_count: chunks.length, updated_at: ts(-5) });
  chunks.forEach((t, i) => {
    const h = sha(t);
    DC.push({ doc_key: key, position: i, chunk_hash: h, char_count: t.length });
    if (storeText && !CT.find((c) => c.chunk_hash === h)) CT.push({ chunk_hash: h, text: t, created_at: ts(-5) });
  });
};
CONTENT.forEach((c) => indexDoc(`lib:${c.libId}`, null, 'public', c.title, c.subject, c.chunks.map((x) => x.text), true));
const privChunk = DOCS[0].content;
indexDoc(`user:${DOCS[0].id}`, S1.id, 'private', DOCS[0].name, DOCS[0].subject, [privChunk], false); // tài liệu riêng: không lưu chữ
// tài liệu dán thẳng (content:<hash>) dùng lại đoạn 1 của môn CSDL -> chia sẻ câu hỏi
const shared = CONTENT[0].chunks[0].text;
indexDoc(`content:${sha(shared).slice(0, 16)}`, S2.id, 'private', 'Nội dung dán: Tổng quan CSDL', 'Cơ sở dữ liệu', [shared], false);
insert('doc_index', DI, 'học liệu công khai lib:<id>, tài liệu riêng user:<id>, nội dung dán content:<hash>');
insert('chunk_texts', CT, 'chữ của các đoạn thuộc học liệu công khai (tài liệu riêng không lưu chữ)');
insert('doc_chunks', DC, 'thứ tự đoạn của từng tài liệu');

const Q = [];
const LEVEL = ['Dễ', 'Căn bản', 'Nâng cao'];
const optList = (arr) => arr.map((o, i) => `${'ABCD'[i]}. ${o}`);
const opts = (arr) => J(optList(arr));
CONTENT.forEach((c) => c.chunks.forEach((ch, ci) => {
  const h = sha(ch.text);
  ch.quiz.forEach(([qq, o, a, e], li) => Q.push({
    id: Q.length + 1, subject: c.subject, subject_code: c.code, difficulty: LEVEL[li], question: qq, options: opts(o), answer: a, explain: e,
    flashcard_data: null, is_verified: li === 0, usage_count: Math.floor(rnd() * 40), created_at: ts(-30 + ci), chunk_hash: h, kind: 'quiz',
    prompt_version: 1, status: 'active', visibility: 'public', origin: 'ai', report_count: 0,
  }));
  Q.push({ id: Q.length + 1, subject: c.subject, subject_code: c.code, difficulty: 'Dễ', question: ch.card[0], options: J([]), answer: '', explain: '',
    flashcard_data: { front: ch.card[0], back: ch.card[1] }, is_verified: false, usage_count: Math.floor(rnd() * 20), created_at: ts(-30 + ci), chunk_hash: h,
    kind: 'flashcard', prompt_version: 1, status: 'active', visibility: 'public', origin: 'ai', report_count: 0 });
  // thẻ bậc Căn bản (thẻ hằng ngày lấy theo bậc hiện tại của SV)
  Q.push({ ...Q[Q.length - 1], id: Q.length + 1, difficulty: 'Căn bản', question: `${ch.card[0]} là gì?`, flashcard_data: { front: `${ch.card[0]} là gì?`, back: ch.card[1] } });
}));
// trường hợp đặc biệt
const qx = (o) => Q.push({ id: Q.length + 1, subject: 'Cơ sở dữ liệu', subject_code: 'HTTT204', difficulty: 'Căn bản', question: '', options: J([]), answer: 'A', explain: '',
  flashcard_data: null, is_verified: true, usage_count: 0, created_at: ts(-100), chunk_hash: null, kind: 'quiz', prompt_version: 1, status: 'active', visibility: 'public', origin: 'legacy', report_count: 0, ...o });
qx({ question: 'Câu lệnh nào dùng để xóa toàn bộ dữ liệu của bảng nhưng giữ cấu trúc?', options: opts(['TRUNCATE', 'DROP', 'ALTER', 'CREATE']), answer: 'A', explain: 'DROP xóa cả bảng; TRUNCATE chỉ xóa dữ liệu.', origin: 'legacy', usage_count: 55 });
qx({ question: 'Chuẩn 1NF yêu cầu điều gì?', options: opts(['Mỗi ô chứa một giá trị nguyên tố', 'Mỗi bảng có hai khóa chính', 'Không có khóa ngoại', 'Mọi cột kiểu số']), answer: 'A', explain: 'Không có thuộc tính đa trị hay lặp nhóm.', origin: 'legacy' });
qx({ question: 'Câu hỏi do giảng viên soạn tay: SQL là viết tắt của gì?', options: opts(['Structured Query Language', 'Simple Question List', 'System Quality Level', 'Sequential Query Logic']), answer: 'A', explain: '', origin: 'legacy', is_verified: true });
qx({ question: 'Câu bị báo lỗi nhiều: Khóa chính có thể chứa NULL đúng không?', options: opts(['Đúng', 'Sai', 'Tùy hệ quản trị', 'Chỉ trong MySQL']), answer: 'A', explain: 'Đáp án đang sai (đúng phải là B) nên bị đánh dấu nghi vấn.', origin: 'ai', is_verified: false, status: 'suspect', report_count: 4, chunk_hash: sha(CONTENT[0].chunks[2].text), difficulty: 'Dễ' });
const privQ = Q.length + 1;
qx({ question: 'COUNT(cột) khác COUNT(*) ở điểm nào?', options: opts(['COUNT(cột) bỏ qua giá trị NULL', 'COUNT(cột) đếm cả NULL', 'Hai hàm luôn cho cùng kết quả', 'COUNT(*) chỉ đếm dòng NULL']), answer: 'A', explain: 'COUNT(*) đếm mọi dòng.', chunk_hash: sha(privChunk), visibility: 'private', origin: 'ai', is_verified: false, created_at: ts(-6) });
qx({ question: 'Giao dịch có tính nguyên tử nghĩa là gì?', options: opts(['Hoặc tất cả câu lệnh thành công, hoặc không câu nào được ghi', 'Chạy nhanh như nguyên tử', 'Chỉ chạy một câu lệnh', 'Không cần khóa dữ liệu']), answer: 'A', explain: 'Atomicity trong ACID.', chunk_hash: sha(privChunk), visibility: 'private', origin: 'ai', is_verified: false, difficulty: 'Nâng cao', created_at: ts(-6) });
qx({ question: 'Đoạn đã sửa nhẹ: Ưu điểm của DBMS là gì?', options: opts(['Giảm dư thừa và đảm bảo nhất quán', 'Tăng số bản sao', 'Không cần sao lưu', 'Không cần phân quyền']), answer: 'A', explain: 'Câu được chuyển từ phiên bản cũ của đoạn (origin carried).', chunk_hash: sha(CONTENT[0].chunks[0].text), origin: 'carried', difficulty: 'Căn bản', is_verified: false, created_at: ts(-3) });
insert('questions', Q, `${CONTENT.length * 12} câu trắc nghiệm + ${CONTENT.length * 8} thẻ ghi nhớ (bậc Dễ và Căn bản) gắn đoạn, cùng câu cũ/soạn tay/nghi vấn/riêng tư/chuyển tiếp`);
const quizOf = (subject) => Q.filter((q) => q.subject === subject && q.kind === 'quiz' && q.status === 'active' && q.visibility === 'public');

const EX = [
  { id: 1, title: 'Đề kiểm tra giữa kỳ Cơ sở dữ liệu', subject_name: 'Cơ sở dữ liệu', subject_code: 'HTTT204', faculty_major: 'Hệ Thống Thông Tin', academic_year: 2, semester: 1, duration_minutes: 30, pass_score: 5, is_published: true, exam_type: 'multiple_choice', created_at: ts(-14) },
  { id: 2, title: 'Luyện tập Lập trình Web - Chương 1-4', subject_name: 'Lập trình Web', subject_code: 'CNTT301', faculty_major: 'Công Nghệ Thông Tin', academic_year: 3, semester: 1, duration_minutes: 20, pass_score: 6, is_published: true, exam_type: 'multiple_choice', created_at: ts(-12) },
  { id: 3, title: 'Bộ thẻ ôn tập Mạng máy tính', subject_name: 'Mạng máy tính', subject_code: 'CNTT205', faculty_major: 'Hệ Thống Thông Tin', academic_year: 2, semester: 2, duration_minutes: 15, pass_score: 5, is_published: true, exam_type: 'flashcard', created_at: ts(-11) },
  { id: 4, title: 'Đề cuối kỳ CSDL (bản nháp, chưa công bố)', subject_name: 'Cơ sở dữ liệu', subject_code: 'HTTT204', faculty_major: 'Hệ Thống Thông Tin', academic_year: 2, semester: 1, duration_minutes: 60, pass_score: 5, is_published: false, exam_type: 'multiple_choice', created_at: ts(-1) },
];
const ITEMS = [];
const addItems = (exam, qs) => qs.forEach((q, i) => ITEMS.push({ id: ITEMS.length + 1, exam_id: exam, question_id: q.id, order_index: i + 1 }));
addItems(1, [...quizOf('Cơ sở dữ liệu').slice(0, 10), Q.find((q) => q.origin === 'legacy')]);
addItems(2, quizOf('Lập trình Web').slice(0, 8));
addItems(3, Q.filter((q) => q.subject === 'Mạng máy tính' && q.kind === 'flashcard'));
EX.forEach((e) => (e.total_questions = ITEMS.filter((i) => i.exam_id === e.id).length));
insert('exam_tests', EX, 'đề trắc nghiệm, bộ thẻ, đề nháp chưa công bố (0 câu)');
insert('exam_test_items', ITEMS, 'câu hỏi trong đề');

// lượt trả lời: SV giỏi đúng nhiều, SV yếu sai nhiều; có lượt trả lời câu đã bị xóa (question_id NULL)
const ATT = [];
const skill = { [S1.id]: 0.85, [S2.id]: 0.6, [S3.id]: 0.35, [S4.id]: 0.7, [S5.id]: 0.9, [S6.id]: 0.5, [S12.id]: 0.65, [S13.id]: 0.55 };
const subjOf = (u) => (u.faculty === 'Công Nghệ Thông Tin' ? ['Lập trình Web', 'Mạng máy tính'] : ['Cơ sở dữ liệu', 'Mạng máy tính']);
for (const u of ACTIVE) {
  const n = u === S1 || u === S5 ? 40 : u === S6 || u === S13 ? 8 : 20;
  for (let i = 0; i < n; i++) {
    const pool = quizOf(subjOf(u)[i % 2]);
    // đi theo thứ tự đoạn, độ khó tăng dần
    const q = pool[Math.min(pool.length - 1, Math.floor(i / 2))];
    const ok = rnd() < skill[u.id];
    const wrong = 'ABCD'.replace(q.answer, '')[Math.floor(rnd() * 3)];
    const back = Math.floor((n - i) / 3);
    ATT.push({ id: ATT.length + 1, user_id: u.id, question_id: q.id, subject: q.subject, is_correct: ok, selected_answer: ok ? q.answer : wrong, created_at: ts(-back, 20, (i * 7) % 60) });
  }
}
ATT.push({ id: ATT.length + 1, user_id: S2.id, question_id: null, subject: 'Cơ sở dữ liệu', is_correct: false, selected_answer: 'C', created_at: ts(-30, 20) });
ATT.push({ id: ATT.length + 1, user_id: S1.id, question_id: privQ, subject: 'Cơ sở dữ liệu', is_correct: true, selected_answer: 'A', created_at: ts(-1, 21) });
// SV thêm: làm bài môn có học liệu mà lớp đang học (KTPM K25 học CSDL, HTTT K24/CNTT K24 học Web, HTTT2312 ôn Mạng máy tính)
const STUDY_SUBJ = { HTTT2312: 'Mạng máy tính', HTTT2411: 'Lập trình Web', CNTT2411: 'Lập trình Web', KTPM2511: 'Cơ sở dữ liệu' };
for (const u of NEW_SV) {
  const subj = STUDY_SUBJ[u.class_name];
  if (!subj) continue; // ANM2611 năm nhất: chưa làm bài
  const pool = quizOf(subj);
  const n = 6 + Math.floor(rnd2() * 10);
  for (let i = 0; i < n; i++) {
    const q = pool[Math.min(pool.length - 1, Math.floor(i / 2))];
    const ok = rnd2() < u.skill;
    const wrong = 'ABCD'.replace(q.answer, '')[Math.floor(rnd2() * 3)];
    ATT.push({ id: ATT.length + 1, user_id: u.id, question_id: q.id, subject: q.subject, is_correct: ok, selected_answer: ok ? q.answer : wrong, created_at: ts(-Math.floor((n - i) / 2), 21, (i * 11) % 60) });
  }
}
insert('quiz_answer_attempts', ATT, 'lịch sử làm bài theo năng lực từng SV, có lượt trả lời câu đã xóa (question_id NULL)');

// =============== 5. AI ===============
const today = raw('CURRENT_DATE');
const asTask = (q) => ({ id: `q${q.id}`, question: q.question, options: q.options.v, answer: q.answer, explain: q.explain, difficulty: q.difficulty });
const TASKS = [
  { id: 'daily_quiz_test_s1_today', user_id: S1.id, feature_id: 'quiz', content_hash: null, doc_name: '[Hôm nay] Cơ sở dữ liệu', status: 'done', config: { difficulty: 'Căn bản' },
    result_data: J(quizOf('Cơ sở dữ liệu').slice(3, 8).map(asTask)), error_message: null, is_saved: false, hidden_in_history: false, is_daily: true, daily_date: today, created_at: ts(0, 7), source: 'Bài giảng Cơ sở dữ liệu - Chương 1-4 · đoạn 2/4' },
  { id: 'daily_flash_test_s1_today', user_id: S1.id, feature_id: 'flashcard', content_hash: null, doc_name: '[Thuật ngữ] Cơ sở dữ liệu', status: 'done', config: { difficulty: 'Căn bản' },
    result_data: J(Q.filter((q) => q.kind === 'flashcard' && q.subject === 'Cơ sở dữ liệu').map((q) => q.flashcard_data)), error_message: null, is_saved: false, hidden_in_history: false, is_daily: true, daily_date: today, created_at: ts(0, 7), source: 'Bài giảng Cơ sở dữ liệu - Chương 1-4' },
  { id: 'task_test_s1_saved', user_id: S1.id, feature_id: 'quiz', content_hash: sha('ghichu-s1'), doc_name: 'Ghi chú SQL của Bảo.txt', status: 'done', config: { difficulty: 'Nâng cao', count: 2 },
    result_data: J(Q.filter((q) => q.visibility === 'private').map(asTask)), error_message: null, is_saved: true, hidden_in_history: false, is_daily: false, daily_date: null, created_at: ts(-6, 21), source: 'Ghi chú SQL của Bảo.txt' },
  { id: 'task_test_s1_hidden', user_id: S1.id, feature_id: 'summary', content_hash: sha('summary-s1'), doc_name: 'Tóm tắt Mạng máy tính', status: 'done', config: {},
    result_data: { summary: 'OSI 7 tầng, TCP/IP 4 tầng; TCP tin cậy, UDP nhanh.' }, error_message: null, is_saved: false, hidden_in_history: true, is_daily: false, daily_date: null, created_at: ts(-10), source: 'Kiến thức chung AI' },
  { id: 'task_test_s5_loading', user_id: S5.id, feature_id: 'quiz', content_hash: sha('web-s5'), doc_name: 'Tóm tắt AI - Lập trình Web', status: 'loading', config: { difficulty: 'Dễ' },
    result_data: null, error_message: null, is_saved: false, hidden_in_history: false, is_daily: false, daily_date: null, created_at: raw("NOW() - INTERVAL '2 minutes'"), source: 'Tóm tắt AI - Lập trình Web' },
  { id: 'task_test_s2_error', user_id: S2.id, feature_id: 'flashcard', content_hash: sha('empty-s2'), doc_name: 'Đề cương rỗng.docx', status: 'error', config: {},
    result_data: null, error_message: 'Tài liệu không có nội dung để tạo câu hỏi', is_saved: false, hidden_in_history: false, is_daily: false, daily_date: null, created_at: ts(-2), source: 'Đề cương rỗng.docx' },
  { id: 'daily_quiz_test_s5_yesterday', user_id: S5.id, feature_id: 'quiz', content_hash: null, doc_name: '[Hôm nay] Lập trình Web', status: 'done', config: { difficulty: 'Nâng cao' },
    result_data: J(quizOf('Lập trình Web').slice(6, 11).map(asTask)), error_message: null, is_saved: false, hidden_in_history: false, is_daily: true, daily_date: raw('CURRENT_DATE - 1'), created_at: ts(-1, 7), source: 'Giáo trình Lập trình Web căn bản · đoạn 3/4' },
];
insert('ai_tasks', TASKS, 'bài hằng ngày, bài đã lưu, bài ẩn, đang tạo, bị lỗi');

const TOK = [];
const tok = (u, f, p, c, d, h = 10) => TOK.push({ id: TOK.length + 1, user_id: u.id, feature_type: f, prompt_tokens: p, completion_tokens: c, total_tokens: p + c, cost_usd: Number(((p * 0.075 + c * 0.3) / 1e6).toFixed(6)), created_at: ts(d, h) });
for (let d = -6; d <= 0; d++) { tok(S1, 'bank_quiz', 2400, 1600, d, 7); tok(S1, 'bank_flashcard', 1200, 500, d, 7); }
tok(S1, 'chat', 800, 400, 0, 15);
tok(S5, 'quiz', 9000, 5200, 0, 9); // S5 gần chạm hạn mức 15.000 token/ngày
tok(S2, 'summary', 3000, 700, -2, 16);
tok(admin, 'test_api', 50, 10, 0, 8);
tok(gv1, 'bank_quiz', 5200, 3100, -1, 10);
insert('ai_token_logs', TOK, 'token AI theo ngày; S5 đã dùng 14.200/15.000 token hôm nay (để thử chặn hạn mức)');

insert('system_ai_settings', [{ id: 1, daily_token_limit_per_user: 15000, max_questions_per_gen: 5, enable_ai_global: true, cache_ttl_hours: 24, updated_at: ts(-20) }], 'cấu hình AI (1 dòng)');

// =============== 6. Cộng đồng & nhật ký ===============
const MSG = [];
const msg = (u, content, o = {}) => MSG.push({ id: MSG.length + 1, user_id: u.id, category: 'all', content, image_url: null, is_ai: false, reply_to: null, is_recalled: false, created_at: ts(o.d ?? -1, o.h ?? 20, o.m ?? MSG.length * 3), ...o.x });
msg(S1, 'Mọi người ơi, có ai có đề cương ôn thi giữa kỳ CSDL không?', { d: -2 });
msg(S2, 'Mình có nè, chiều nay mình gửi vào nhóm nhé.', { d: -2, x: { reply_to: { id: 1, userName: S1.name, textSnippet: 'Mọi người ơi, có ai có đề cương ôn thi giữa kỳ CSDL không?', imageUrl: null } } });
msg(S5, 'Có ai học nhóm Lập trình Web tối nay không?', { d: -1, x: { category: 'Lập trình Web' } });
msg(S5, '@TUNA giải thích giúp mình mã 401 và 403 khác nhau thế nào?', { d: -1, h: 21, x: { category: 'Lập trình Web' } });
msg(S5, '401 nghĩa là bạn chưa đăng nhập; 403 nghĩa là đã đăng nhập nhưng không có quyền với tài nguyên đó.', { d: -1, h: 21, x: { category: 'Lập trình Web', is_ai: true } });
msg(S3, 'Tin nhắn này đã bị thu hồi', { d: -1, x: { is_recalled: true } });
msg(S1, 'Sơ đồ ER buổi hôm nay', { d: 0, h: 9, x: { image_url: 'https://example.com/tuna-test/er-diagram.png' } });
msg(S10, 'Tin nhắn trước khi bị khóa chat', { d: -4 });
msg(S12, 'Tin nhắn gửi ẩn danh (nội dung thử nghiệm)', { d: 0, h: 10 });
insert('community_messages', MSG, 'trả lời tin nhắn, tin của AI, tin thu hồi, tin có ảnh, nhiều nhóm chat');

const AUD = [
  { actor_id: admin.id, actor_name: admin.name, actor_role: 'super_admin', action: 'APPROVE_USER', target: `user:${S1.id}`, details: 'Duyệt hồ sơ sinh viên ' + S1.student_code, created_at: ts(-100) },
  { actor_id: admin.id, actor_name: admin.name, actor_role: 'super_admin', action: 'REJECT_USER', target: `user:${S9.id}`, details: 'Lớp HTTT2399 không tồn tại trong dữ liệu đào tạo', created_at: ts(-50) },
  { actor_id: gv1.id, actor_name: gv1.name, actor_role: 'teacher', action: 'LOCK_CHAT', target: `user:${S10.id}`, details: 'Khóa chat 3 ngày: spam', created_at: ts(0, 8) },
  { actor_id: gv1.id, actor_name: gv1.name, actor_role: 'teacher', action: 'RECALL_MESSAGE', target: 'message:6', details: 'Thu hồi tin nhắn vi phạm', created_at: ts(-1, 22) },
  { actor_id: gv2.id, actor_name: gv2.name, actor_role: 'teacher', action: 'CREATE_LIBRARY', target: 'library:2', details: 'Đăng học liệu Lập trình Web', created_at: ts(-38) },
  { actor_id: null, actor_name: 'Tài khoản đã xóa', actor_role: 'teacher', action: 'DELETE_SCHEDULE', target: 'schedule:999', details: 'Nhật ký còn lại sau khi người thao tác bị xóa (actor_id NULL)', created_at: ts(-200) },
].map((a, i) => ({ id: i + 1, ...a }));
insert('admin_audit_logs', AUD, 'thao tác quản trị, có dòng mà người thao tác đã bị xóa');

// =============== Ghép file ===============
const SEQ = { academic_cohorts: 'id', admin_audit_logs: 'id', admin_library_resources: 'id', ai_token_logs: 'id', community_messages: 'id', curriculum_plans: 'id',
  exam_test_items: 'id', exam_tests: 'id', faculty_majors: 'id', learning_timelines: 'id', questions: 'id', quiz_answer_attempts: 'id', schedules: 'id',
  streak_logs: 'id', student_course_grades: 'id', system_ai_settings: 'id', users: 'id' };
const header = `-- =====================================================================
-- TUNA - DỮ LIỆU KIỂM THỬ TOÀN DIỆN (23 bảng)
-- Chạy SAU 01_tao_bang.sql, trên CSDL TRỐNG (chỉ dùng cho môi trường test).
-- Mọi ngày tháng tính theo CURRENT_DATE nên dữ liệu luôn "mới".
-- Mật khẩu chung của tài khoản quản trị / giảng viên: ${PASSWORD}
--   admin@tuna.test (super_admin) · gv.csdl@tuna.test · gv.web@tuna.test · gv.moi@tuna.test (chờ duyệt)
--   gv.tu@tuna.test · gv.vinh@tuna.test · gv.hanh@tuna.test (GV thêm ở SEED2)
-- Sinh viên đăng nhập bằng Zalo/Google nên không có mật khẩu (zalo_id: zalo_test_001..012, zalo_test_101..135).
-- Lớp theo quy ước <NGÀNH><năm vào><số lớp> (HTTT2311, HTTT2312, HTTT2411, CNTT2411, KTPM2511, ANM2611); MSSV = <lớp><3 số>.
-- Toàn bộ tên, email, mã SV là dữ liệu giả.
-- =====================================================================
BEGIN;
SET LOCAL search_path = public;
`;
const footer = `
-- Đặt lại bộ đếm id để bản ghi tạo mới từ app không trùng id
${Object.entries(SEQ).map(([t, c]) => `SELECT setval(pg_get_serial_sequence('public.${t}', '${c}'), (SELECT COALESCE(MAX(${c}), 1) FROM public.${t}));`).join('\n')}

COMMIT;
`;
fs.writeFileSync(path.join(OUT, '02_du_lieu_mau.sql'), header + '\n' + sections.join('\n') + footer);
console.log('rows', { users: U.length, grades: GRADES.length, plans: PLANS.length, schedules: SCH.length, questions: Q.length, attempts: ATT.length, items: ITEMS.length, chunks: DC.length, texts: CT.length });
