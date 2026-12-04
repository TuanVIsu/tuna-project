// tests/seed/gen.js
// Sinh dữ liệu kiểm thử toàn diện cho CSDL TUNA (23 bảng) -> 02_du_lieu_mau.sql (cùng thư mục).
// Chạy: node tests/seed/gen.js            (trong tuna_server)
// Ngày tháng viết tương đối theo CURRENT_DATE để dữ liệu luôn "mới" bất kể ngày nạp.
// 01_tao_bang.sql = pg_dump --schema-only --no-owner --no-privileges của CSDL kiểm thử (đã bỏ dòng \restrict, SET, CREATE SCHEMA).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const CONTENT = require('./content');

const OUT = process.argv[2] || __dirname;
fs.mkdirSync(OUT, { recursive: true });
const PASSWORD = 'TunaTest@2026';
const HASH = bcrypt.hashSync(PASSWORD, 10);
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
const MAJORS = [
  { id: 1, major_code: '7480104', major_name: 'Hệ Thống Thông Tin', total_years: 4, semesters_per_year: 3, total_credits_required: 130, is_active: true, applied_cohort: 'K23, K24' },
  { id: 2, major_code: '7480201', major_name: 'Công Nghệ Thông Tin', total_years: 4, semesters_per_year: 3, total_credits_required: 135, is_active: true, applied_cohort: 'ALL' },
  { id: 3, major_code: '7480103', major_name: 'Kỹ Thuật Phần Mềm', total_years: 4.5, semesters_per_year: 2, total_credits_required: 140, is_active: true, applied_cohort: 'K24, Khóa 2025' },
  { id: 4, major_code: '7340101', major_name: 'Quản Trị Kinh Doanh', total_years: 3.5, semesters_per_year: 2, total_credits_required: 120, is_active: false, applied_cohort: 'K22' },
];
insert('faculty_majors', MAJORS.map((m) => ({ ...m, created_at: ts(-200) })), '3 ngành đang mở (danh sách khóa, ALL, khóa viết kiểu "Khóa 2025") + 1 ngành đã ngừng');

insert('academic_cohorts', [
  { id: 1, cohort_code: 'K22', admission_year: 2022, is_active: false, created_at: ts(-900) },
  { id: 2, cohort_code: 'K23', admission_year: 2023, is_active: true, created_at: ts(-600) },
  { id: 3, cohort_code: 'K24', admission_year: 2024, is_active: true, created_at: ts(-300) },
  { id: 4, cohort_code: 'K25', admission_year: 2025, is_active: true, created_at: ts(-60) },
], 'K22 đã đóng, K23-K25 đang học');

const SUBJ = {
  HTTT: [
    [1, 'Học kỳ 1', 'TT101', 'Tin học đại cương', 3, 'mandatory', null],
    [1, 'Học kỳ 1', 'TT102', 'Toán rời rạc', 3, 'mandatory', null],
    [2, 'Học kỳ 2', 'TT201', 'Cấu trúc dữ liệu và giải thuật', 4, 'mandatory', 'TT101'],
    [2, 'Học kỳ 2', 'TT202', 'Kỹ năng mềm', 2, 'elective', null],
    [3, 'Học kỳ 3', 'HTTT204', 'Cơ sở dữ liệu', 3, 'mandatory', 'TT201'],
    [3, 'Học kỳ 3', 'CNTT205', 'Mạng máy tính', 3, 'mandatory', null],
    [4, 'Học kỳ 4', 'CNTT301', 'Lập trình Web', 3, 'mandatory', 'HTTT204'],
    [4, 'Học kỳ 4', 'HTTT305', 'Phân tích thiết kế hệ thống', 3, 'mandatory', 'HTTT204'],
  ],
  CNTT: [
    [1, 'Học kỳ 1', 'TT101', 'Tin học đại cương', 3, 'mandatory', null],
    [1, 'Học kỳ 1', 'TT103', 'Giải tích', 3, 'mandatory', null],
    [2, 'Học kỳ 2', 'TT201', 'Cấu trúc dữ liệu và giải thuật', 4, 'mandatory', 'TT101'],
    [2, 'Học kỳ 2', 'CNTT205', 'Mạng máy tính', 3, 'mandatory', null],
    [3, 'Học kỳ 3', 'CNTT301', 'Lập trình Web', 3, 'mandatory', null],
    [3, 'Học kỳ 3', 'CNTT302', 'Trí tuệ nhân tạo', 3, 'elective', 'TT201'],
  ],
  KTPM: [
    [1, 'Học kỳ 1', 'TT101', 'Tin học đại cương', 3, 'mandatory', null],
    [1, 'Học kỳ 1', 'KTPM101', 'Nhập môn công nghệ phần mềm', 3, 'mandatory', null],
    [2, 'Học kỳ 2', 'CNTT301', 'Lập trình Web', 3, 'mandatory', 'TT101'],
    [2, 'Học kỳ 2', 'KTPM202', 'Kiểm thử phần mềm', 3, 'elective', 'KTPM101'],
  ],
};
const PLANS = [];
const addPlans = (m, list, cohort, className, startYear) => list.forEach(([si, sn, code, name, cr, type, pre]) => {
  PLANS.push({
    id: PLANS.length + 1, major_code: m.major_code, major_name: m.major_name, cohort, class_name: className,
    academic_year: `${startYear + Math.floor((si - 1) / m.semesters_per_year)}-${startYear + 1 + Math.floor((si - 1) / m.semesters_per_year)}`,
    semester_index: si, semester_name: sn, subject_code: code, subject_name: name, credits_structure: `${cr}(${cr - 1},1,${cr * 2})`,
    credits: cr, subject_type: type, difficulty_base: type === 'elective' ? 1.0 : 1.5, prerequisite: pre, cumulative_credits: 0, created_at: ts(-150),
  });
});
addPlans(MAJORS[0], SUBJ.HTTT, 'K23', 'DH23HTTT01', 2023);
addPlans(MAJORS[0], SUBJ.HTTT.slice(0, 4), 'K24', 'DH24HTTT01', 2024);
addPlans(MAJORS[1], SUBJ.CNTT, 'K24', 'DH24CNTT01', 2024);
addPlans(MAJORS[2], SUBJ.KTPM, 'Khóa 2025', null, 2025); // khóa ghi kiểu chữ, không ghi lớp
let cum = {};
PLANS.forEach((p) => { const k = p.cohort + p.class_name; cum[k] = (cum[k] || 0) + p.credits; p.cumulative_credits = cum[k]; });
insert('curriculum_plans', PLANS, 'khung CTĐT 3 ngành, có môn tự chọn, môn tiên quyết, 1 khung không ghi lớp');
const planOf = (cls, code) => PLANS.find((p) => p.class_name === cls && p.subject_code === code);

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
const S1 = sv(1, { name: 'Phạm Gia Bảo', class_name: 'DH23HTTT01', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', total_credits: 26, xp_points: 1840, current_streak: 6, longest_streak: 14, avatar_version: 1733300000000 });
const S2 = sv(2, { name: 'Võ Ngọc Anh', class_name: 'DH23HTTT01', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', total_credits: 20, xp_points: 960, current_streak: 2, longest_streak: 9 });
const S3 = sv(3, { name: 'Đặng Hoàng Long', class_name: 'DH23HTTT01', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', total_credits: 23, xp_points: 420, current_streak: 0, longest_streak: 4, last_active_date: day(-9), warning_count: 1, warning_reason: 'Ngôn từ không phù hợp trong cộng đồng', last_warning_reason: 'Ngôn từ không phù hợp trong cộng đồng' });
const S4 = sv(4, { name: 'Huỳnh Thị Mai', class_name: 'DH24HTTT01', faculty: 'Hệ Thống Thông Tin', cohort: 'K24', total_credits: 9, xp_points: 300, current_streak: 1, longest_streak: 3 });
const S5 = sv(5, { name: 'Lý Quốc Thịnh', class_name: 'DH24CNTT01', faculty: 'Công Nghệ Thông Tin', cohort: 'K24', total_credits: 13, xp_points: 2210, current_streak: 21, longest_streak: 21, streak_freeze_count: 0 });
const S6 = sv(6, { name: 'Trương Bảo Ngọc', class_name: 'DH24CNTT01', faculty: 'Công Nghệ Thông Tin', cohort: 'K24', total_credits: 6, xp_points: 80 });
const S7 = sv(7, { name: 'Ngô Đức Tài', class_name: null, faculty: 'Kỹ Thuật Phần Mềm', cohort: 'K25', total_credits: 0, xp_points: 40 }); // chưa có lớp
const S8 = sv(8, { name: 'Bùi Thanh Tâm (chờ duyệt)', class_name: 'DH25KTPM01', faculty: 'Kỹ Thuật Phần Mềm', cohort: 'K25', is_verified: false, verification_status: 'pending' });
const S9 = sv(9, { name: 'Châu Minh Khang (bị từ chối)', class_name: 'DH23ABC99', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', is_verified: false, verification_status: 'rejected' });
const S10 = sv(10, { name: 'Tạ Văn Phúc (bị khóa chat)', class_name: 'DH23HTTT01', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', is_locked: true, lock_until: raw("NOW() + INTERVAL '3 days'"), lock_reason: 'Spam liên tục trong nhóm cộng đồng', warning_count: 3, warning_reason: 'Spam', last_warning_reason: 'Spam liên tục trong nhóm cộng đồng', xp_points: 150 });
const S11 = sv(11, { name: 'Lâm Thị Hồng (ngừng hoạt động)', class_name: 'DH23HTTT01', faculty: 'Hệ Thống Thông Tin', cohort: 'K23', is_active: false, last_active_date: day(-60) });
const S12 = sv(12, { name: 'Đoàn Khánh Vy (hồ sơ cũ, chưa có khóa)', class_name: 'DH23HTTT01', faculty: 'Hệ Thống Thông Tin', cohort: null, xp_points: 610, current_streak: 3, longest_streak: 7 });
const S13 = sv(13, { name: 'Hồ Tuấn Kiệt (đăng nhập Google)', zalo_id: null, google_id: 'google_test_013', class_name: 'DH24CNTT01', faculty: 'Công Nghệ Thông Tin', cohort: 'K24', otp_code: '482913', otp_expires_at: raw("NOW() + INTERVAL '5 minutes'") });
insert('users', U, '1 super_admin, 2 GV đã duyệt + 1 GV chờ duyệt, 13 SV với đủ trạng thái (duyệt/chờ/từ chối/khóa chat/ngừng/chưa có khóa/chưa có lớp/Google+OTP)');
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
const classLesson = (cls, major, cohort, code, d, sp, ep, room, teacher, type = 'study') => {
  const p = planOf(cls, code);
  sch({ faculty_major: major, class_name: cls, cohort, title: p ? p.subject_name : code, subject_code: code, curriculum_plan_id: p ? p.id : null,
    credits: p ? p.credits : 3, teacher_name: teacher, room, schedule_type: type, day_of_week: dow(d), specific_date: day(d), start_period: sp, end_period: ep, time_slot: `Tiết ${sp} - ${ep}` });
};
for (const d of [-7, -5, -2, 0, 2, 5, 7, 9]) classLesson('DH23HTTT01', 'Hệ Thống Thông Tin', 'K23', d % 2 === 0 ? 'HTTT204' : 'CNTT205', d, 1, 4, 'B2.104', d % 2 === 0 ? gv1.name : 'ThS. Phan Quang Vinh');
classLesson('DH23HTTT01', 'Hệ Thống Thông Tin', 'K23', 'HTTT204', 3, 7, 9, 'Phòng máy A3', gv1.name, 'practice');
classLesson('DH23HTTT01', 'Hệ Thống Thông Tin', 'K23', 'HTTT204', 10, 1, 3, 'Hội trường C', gv1.name, 'exam');
for (const d of [-3, 1, 4, 8]) classLesson('DH24CNTT01', 'Công Nghệ Thông Tin', 'K24', 'CNTT301', d, 7, 10, 'B1.201', gv2.name);
classLesson('DH24CNTT01', 'Công Nghệ Thông Tin', 'K24', 'CNTT301', 12, 7, 9, 'Hội trường B', gv2.name, 'exam');
// lịch chung theo ngành + khóa (để trống lớp) và lịch chung ngành không ghi khóa
sch({ faculty_major: 'Hệ Thống Thông Tin', cohort: 'K23', title: 'Sinh hoạt công dân đầu năm K23', schedule_type: 'custom', day_of_week: dow(6), specific_date: day(6), start_period: 1, end_period: 5, time_slot: 'Tiết 1 - 5', room: 'Hội trường lớn', note: 'Bắt buộc cho toàn khóa' });
sch({ faculty_major: 'Hệ Thống Thông Tin', cohort: null, title: 'Hội thảo nghề nghiệp ngành HTTT', schedule_type: 'custom', day_of_week: dow(11), specific_date: day(11), start_period: 7, end_period: 10, time_slot: 'Tiết 7 - 10', room: 'Hội trường lớn' });
sch({ faculty_major: 'Công Nghệ Thông Tin', cohort: '2024', title: 'Kiểm tra giữa kỳ Mạng máy tính (khóa ghi "2024")', subject_code: 'CNTT205', curriculum_plan_id: planOf('DH24CNTT01', 'CNTT205').id, schedule_type: 'exam', day_of_week: dow(5), specific_date: day(5), start_period: 1, end_period: 2, time_slot: 'Tiết 1 - 2', room: 'B1.105' });
// lịch không có ngày cụ thể (lịch lặp theo thứ)
sch({ faculty_major: 'Kỹ Thuật Phần Mềm', class_name: 'DH25KTPM01', cohort: 'K25', title: 'Nhập môn công nghệ phần mềm', subject_code: 'KTPM101', day_of_week: 3, start_period: 1, end_period: 3, time_slot: 'Tiết 1 - 3', room: 'A2.301' });
// lịch cá nhân
sch({ schedule_scope: 'personal', user_id: S1.id, student_code: S1.student_code, title: 'Học nhóm ôn CSDL', schedule_type: 'custom', day_of_week: dow(1), specific_date: day(1), time_slot: '19:30 - 21:00', note: 'Thư viện tầng 2', credits: null });
sch({ schedule_scope: 'personal', user_id: S1.id, student_code: S1.student_code, title: 'Tự luyện đề Mạng máy tính', schedule_type: 'practice', day_of_week: dow(3), specific_date: day(3), time_slot: '20:00 - 21:00', credits: null });
sch({ schedule_scope: 'personal', user_id: S5.id, student_code: S5.student_code, title: 'Làm đồ án Web', schedule_type: 'custom', day_of_week: dow(0), specific_date: day(0), time_slot: '14:00 - 17:00', credits: null });
insert('schedules', SCH, 'lịch học/thực hành/thi theo lớp (quá khứ + 14 ngày tới), lịch chung ngành-khóa, lịch lặp theo thứ, lịch cá nhân');

const GRADES = [];
const grade = (u, code, name, cr, letter, num, passed, sem, yr) => GRADES.push({ id: GRADES.length + 1, user_id: u.id, subject_code: code, subject_name: name, credits: cr, grade_letter: letter, grade_number: num, is_passed: passed, semester_learned: sem, academic_year: yr, created_at: ts(-90) });
for (const [u, g] of [[S1, ['A', 'B+', 'A', 'B']], [S2, ['B', 'C+', 'B+', 'A']], [S3, ['C', 'D+', 'F', 'B']], [S12, ['B+', 'B', 'C', 'A']]]) {
  const subs = SUBJ.HTTT.slice(0, 4);
  subs.forEach(([si, , code, name, cr], i) => {
    const map = { A: 4, 'B+': 3.5, B: 3, 'C+': 2.5, C: 2, 'D+': 1.5, D: 1, F: 0 };
    grade(u, code, name, cr, g[i], map[g[i]], g[i] !== 'F', si, '2023-2024');
  });
}
grade(S5, 'TT101', 'Tin học đại cương', 3, 'A', 4, true, 1, '2024-2025');
grade(S5, 'TT103', 'Giải tích', 3, 'B+', 3.5, true, 1, '2024-2025');
insert('student_course_grades', GRADES, 'điểm học phần, có 1 môn trượt (F)');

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
insert('admin_library_resources', LIB, '3 bài giảng có nội dung, 1 video, 1 tài liệu tham khảo chưa đăng');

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
  { id: 1, title: 'Đề kiểm tra giữa kỳ Cơ sở dữ liệu', subject_name: 'Cơ sở dữ liệu', subject_code: 'HTTT204', faculty_major: 'Hệ Thống Thông Tin', academic_year: 1, semester: 3, duration_minutes: 30, pass_score: 5, is_published: true, exam_type: 'multiple_choice', created_at: ts(-14) },
  { id: 2, title: 'Luyện tập Lập trình Web - Chương 1-4', subject_name: 'Lập trình Web', subject_code: 'CNTT301', faculty_major: 'Công Nghệ Thông Tin', academic_year: 2, semester: 1, duration_minutes: 20, pass_score: 6, is_published: true, exam_type: 'multiple_choice', created_at: ts(-12) },
  { id: 3, title: 'Bộ thẻ ôn tập Mạng máy tính', subject_name: 'Mạng máy tính', subject_code: 'CNTT205', faculty_major: 'Hệ Thống Thông Tin', academic_year: 2, semester: 2, duration_minutes: 15, pass_score: 5, is_published: true, exam_type: 'flashcard', created_at: ts(-11) },
  { id: 4, title: 'Đề cuối kỳ CSDL (bản nháp, chưa công bố)', subject_name: 'Cơ sở dữ liệu', subject_code: 'HTTT204', faculty_major: 'Hệ Thống Thông Tin', academic_year: 1, semester: 3, duration_minutes: 60, pass_score: 5, is_published: false, exam_type: 'multiple_choice', created_at: ts(-1) },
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
  { actor_id: admin.id, actor_name: admin.name, actor_role: 'super_admin', action: 'REJECT_USER', target: `user:${S9.id}`, details: 'Lớp DH23ABC99 không tồn tại trong dữ liệu đào tạo', created_at: ts(-50) },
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
-- Sinh viên đăng nhập bằng Zalo/Google nên không có mật khẩu (zalo_id: zalo_test_001..012).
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
console.log('rows', { users: U.length, plans: PLANS.length, schedules: SCH.length, questions: Q.length, attempts: ATT.length, items: ITEMS.length, chunks: DC.length, texts: CT.length });
