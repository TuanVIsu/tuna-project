// tests/seed/smoke.js
// Chạy router thật của TUNA trên một CSDL KIỂM THỬ đã nạp 01_tao_bang.sql + 02_du_lieu_mau.sql
// để xác nhận dữ liệu mẫu dùng được trong app. Không nạp .env, không dùng DATABASE_URL.
// Chạy (trong tuna_server): SEED_DB_USER=tester SEED_DB_NAME=tunaseed SEED_DB_PORT=55432 node tests/seed/smoke.js
const path = require('path');
const SERVER = path.join(__dirname, '..', '..');
const DB = { user: process.env.SEED_DB_USER, name: process.env.SEED_DB_NAME, port: process.env.SEED_DB_PORT, host: process.env.SEED_DB_HOST || '127.0.0.1', password: process.env.SEED_DB_PASSWORD || '' };
if (!DB.user || !DB.name || !DB.port) throw new Error('Thiếu SEED_DB_USER / SEED_DB_NAME / SEED_DB_PORT (CSDL kiểm thử đã nạp dữ liệu mẫu).');
if (!/test|seed/i.test(DB.name)) throw new Error(`SEED_DB_NAME="${DB.name}" không chứa "test"/"seed". Từ chối chạy để tránh nhầm CSDL thật.`);
Object.assign(process.env, { JWT_SECRET: 'seed_smoke_secret_1234567890abcdefXYZ', DB_USER: DB.user, DB_HOST: DB.host, DB_NAME: DB.name, DB_PORT: DB.port, DB_PASSWORD: DB.password, WRR_SERVICE_URL: 'http://127.0.0.1:9' });
for (const k of ['DATABASE_URL', 'GOOGLE_CLIENT_ID', 'BREVO_API_KEY', 'SMTP_USER', 'GEMINI_API_KEY', 'NODE_ENV']) delete process.env[k];
const express = require('express'); const jwt = require('jsonwebtoken');
const { optionalAuth } = require(path.join(SERVER, 'middlewares', 'auth'));
const pool = require(path.join(SERVER, 'config', 'db')).platform;
const R = (n) => require(path.join(SERVER, 'routes', n));
const app = express(); app.use(express.json()); app.use(optionalAuth);
app.set('io', { to: () => ({ emit() {} }), emit() {} });
const streak = R('streak.routes'), sched = R('schedules.routes'), ai = R('ai.routes'), users = R('users.routes');
app.use('/api/auth', R('auth.routes')); app.use('/api/admin', R('admin.routes')); app.use('/api/student', R('student.routes'));
app.use('/api/documents', R('documents.routes')); app.use('/api/tasks', R('tasks.routes')); app.use('/api/library', R('library.routes'));
app.use('/api/exams', R('exams.routes')); app.use('/api/questions', R('questions.routes')); app.use('/api/community', R('community.routes'));
app.use('/api/admin/users', users); app.use('/api/users', users); app.use('/api/admin/staff', R('staff.routes'));
app.use('/api/curriculum', R('curriculum.routes')); app.use('/api/majors', R('major.routes')); app.use('/api/timelines', R('timelines.routes')); app.use('/api/courses', R('courses.routes'));
app.use('/api/streak', streak); app.use('/api', streak); app.use('/api/schedules', sched); app.use('/api', sched);
app.use('/api/admin/ai', ai); app.use('/api/ai', ai); app.use('/api', ai);
const PORT = 5988;
const tok = (id, role = 'student') => jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '10m' });
const call = async (m, p, { token, body } = {}) => {
  const r = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: m, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data; try { data = await r.json(); } catch { data = null; }
  return { status: r.status, data };
};
let pass = 0, fail = 0;
const check = (name, ok, info) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== undefined ? '  -> ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 160) : ''}`); };
const arr = (d) => (Array.isArray(d) ? d : d?.data || d?.items || d?.schedules || d?.questions || d?.tasks || []);
const srv = app.listen(PORT, '127.0.0.1', async () => {
  try {
    const ADM = tok(1, 'super_admin'); const S1 = tok(5), S5 = tok(9), S8 = tok(12);
    let r = await call('POST', '/api/auth/admin-password-login', { body: { account: 'admin@tuna.test', password: 'TunaTest@2026' } });
    check('Đăng nhập admin bằng mật khẩu mẫu', r.status === 200 && r.data?.token, r.status);
    r = await call('POST', '/api/auth/admin-password-login', { body: { account: 'gv.csdl@tuna.test', password: 'TunaTest@2026' } });
    check('Đăng nhập giảng viên đã duyệt', r.status === 200, r.status);
    r = await call('POST', '/api/auth/admin-password-login', { body: { account: 'gv.moi@tuna.test', password: 'TunaTest@2026' } });
    check('GV chờ duyệt bị chặn (403)', r.status === 403, r.status);
    r = await call('GET', '/api/admin/stats', { token: ADM }); check('Thống kê admin', r.status === 200, r.data);
    r = await call('GET', '/api/admin/users', { token: ADM }); check('Danh sách người dùng', r.status === 200 && r.data?.total === 46, 'SV: ' + r.data?.total);
    r = await call('GET', '/api/users/pending', { token: ADM }); check('Hồ sơ chờ duyệt có SV + GV chờ', r.status === 200 && arr(r.data).length >= 1, arr(r.data).length);
    r = await call('GET', '/api/users/profile-options', { token: S1 }); check('Lựa chọn ngành/khóa cho hồ sơ', r.status === 200, r.data);
    r = await call('GET', '/api/curriculum/meta-options', { token: ADM }); check('Meta khung CTĐT', r.status === 200, r.data);
    r = await call('GET', '/api/schedules/student-schedule', { token: S1 });
    const sc = arr(r.data); check('TKB của SV K23 HTTT (lớp + lịch chung ngành-khóa + cá nhân)', r.status === 200 && sc.length >= 10, sc.length);
    { const gen = (await pool.query(`SELECT id FROM schedules WHERE class_name IS NULL AND cohort = '2024' AND schedule_type = 'exam'`)).rows[0];
      r = await call('GET', '/api/schedules/student-schedule', { token: S5 });
      check('TKB của SV K24 CNTT (có lịch thi giữa kỳ chung khóa ghi "2024" - hiện tên môn An toàn mạng)', r.status === 200 && arr(r.data).some((x) => x.id === gen?.id && x.title === 'An toàn mạng' && x.category === 'Lịch thi'), arr(r.data).length); }
    r = await call('GET', '/api/schedules/student-schedule', { token: S8 }); check('SV chờ duyệt chỉ thấy lịch cá nhân (0)', r.status === 200 && arr(r.data).length === 0, arr(r.data).length);
    r = await call('GET', '/api/library/subject-scopes?name=' + encodeURIComponent('Cơ sở dữ liệu'), { token: ADM }); check('Môn Cơ sở dữ liệu có ở nhiều ngành', r.status === 200 && arr(r.data).length >= 2, r.data);
    r = await call('GET', '/api/courses/search?q=' + encodeURIComponent('khai pha'), { token: S1 }); check('SV tìm môn học ghép (gõ không dấu)', r.status === 200 && arr(r.data).some((x) => x.className === 'HTTT2411'), arr(r.data).length);
    r = await call('GET', '/api/leaderboard', { token: S1 }); check('Bảng xếp hạng', r.status === 200, r.data);
    r = await call('GET', '/api/student/notifications', { token: S1 }); check('Thông báo SV', r.status === 200, r.data);
    r = await call('GET', '/api/timelines', { token: S1 }); check('Lộ trình học (hôm nay + 4 ngày tới)', r.status === 200 && arr(r.data).length === 5, arr(r.data).length);
    r = await call('GET', '/api/tasks', { token: S1 }); check('Bài AI của SV (ẩn bài hidden)', r.status === 200, arr(r.data).map((t) => t.id || t.taskId));
    r = await call('GET', '/api/documents', { token: S1 }); check('Tài liệu của SV', r.status === 200 && arr(r.data).length >= 1, arr(r.data).length);
    r = await call('GET', '/api/library', { token: S1 }); { const docs = r.data.all.filter((x) => !String(x.id).startsWith('exam_')); check('Thư viện: 8 học liệu đã đăng (ẩn bản nháp) + 3 đề đã công bố (ẩn đề nháp)', r.status === 200 && docs.length === 8 && r.data.all.length === 11, r.data.all.map((x) => x.id).join(' ')); }
    r = await call('GET', '/api/exams/1', { token: S1 }); check('Mở đề giữa kỳ CSDL', r.status === 200, r.data?.data?.questions?.length ?? r.data);
    r = await call('POST', '/api/questions/from-document', { token: S1, body: { kind: 'quiz', difficulty: 'auto', mode: 'path', goal: 'HocBong', count: 5, libraryId: 1 } });
    check('Bài hằng ngày theo lộ trình từ ngân hàng (không gọi AI)', r.status === 200 && (r.data?.questions || r.data?.data || []).length > 0, { status: r.status, level: r.data?.level, n: (r.data?.questions || r.data?.data || []).length, path: r.data?.stats?.path });
    r = await call('POST', '/api/questions/from-document', { token: S1, body: { kind: 'flashcard', difficulty: 'Căn bản', count: 4, libraryId: 3 } });
    check('Thẻ ghi nhớ từ học liệu Mạng máy tính', r.status === 200 && (r.data?.questions || r.data?.data || r.data?.flashcards || []).length > 0, r.status);
    r = await call('GET', '/api/community/messages/all', { token: S1 }); check('Tin nhắn cộng đồng (nhóm chung: đủ 9 tin, có trả lời + tin AI + tin thu hồi)', r.status === 200 && r.data.messages.length === 9 && r.data.messages.some((m) => m.replyTo) && r.data.messages.some((m) => m.is_ai) && r.data.messages.some((m) => m.is_recalled), r.data.messages.length);
    r = await call('GET', '/api/community/messages', { token: ADM }); check('Admin xem toàn bộ tin nhắn', r.status === 200, arr(r.data).length);
    r = await call('GET', '/api/community/user-status/14', { token: tok(14) }); check('SV bị khóa chat hiện trạng thái khóa', r.status === 200, r.data);
    r = await call('POST', '/api/community/messages', { token: tok(14), body: { content: 'thử gửi khi bị khóa', userName: 'x' } }); check('SV bị khóa chat không gửi được', r.status >= 400, r.status);
    const lim = await pool.query(`SELECT COALESCE(SUM(total_tokens),0)::int AS t FROM ai_token_logs WHERE user_id = 9 AND created_at >= CURRENT_DATE`);
    check('S5 đã dùng ~14.200 token hôm nay', lim.rows[0].t === 14200, lim.rows[0].t);
    r = await call('GET', '/api/majors', { token: ADM }); check('Danh sách ngành (Admin)', r.status === 200, arr(r.data).map((m) => m.applied_cohort || m.appliedCohort));
    // ---- [SEED2] thời khóa biểu hợp lý ----
    const q1 = async (sql) => (await pool.query(sql)).rows[0];
    const clashSql = (col) => `SELECT count(*)::int AS n FROM schedules a JOIN schedules b ON a.id < b.id AND a.specific_date = b.specific_date AND a.${col} = b.${col} AND a.start_period <= b.end_period AND b.start_period <= a.end_period`;
    for (const [col, label] of [['class_name', 'lớp'], ['teacher_name', 'giảng viên'], ['room', 'phòng']]) {
      const { n } = await q1(clashSql(col)); check(`TKB: không trùng giờ theo ${label}`, n === 0, n);
    }
    { const { n } = await q1(`SELECT count(*)::int AS n FROM schedules WHERE specific_date IS NOT NULL AND day_of_week <> EXTRACT(ISODOW FROM specific_date)::int + 1`); check('TKB: thứ khớp với ngày học', n === 0, n); }
    { const { n } = await q1(`SELECT count(DISTINCT class_name)::int AS n FROM schedules WHERE schedule_type = 'study' AND specific_date BETWEEN date_trunc('week', CURRENT_DATE)::date AND date_trunc('week', CURRENT_DATE)::date + 6`); check('TKB: cả 8 lớp có lịch học tuần này', n === 8, n); }
    { const { n } = await q1(`SELECT count(*)::int AS n FROM (SELECT DISTINCT class_name FROM users WHERE role = 'student' AND verification_status = 'approved' AND class_name IS NOT NULL) c
        WHERE NOT EXISTS (SELECT 1 FROM schedules s WHERE s.schedule_type = 'exam' AND s.specific_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 14
          AND (s.class_name = c.class_name OR (s.class_name IS NULL AND s.curriculum_plan_id IN (SELECT id FROM curriculum_plans WHERE class_name = c.class_name))))`);
      check('TKB: mọi lớp có lịch thi trong 14 ngày tới', n === 0, n); }
    { const { n } = await q1(`SELECT count(*)::int AS n FROM schedules WHERE schedule_scope = 'academic' AND schedule_type IN ('study', 'practice') AND specific_date IS NOT NULL AND (EXTRACT(ISODOW FROM specific_date) = 7 AND note IS NULL)`); check('TKB: Chủ nhật chỉ có buổi học bù', n === 0, n); }
    { const { n } = await q1(`SELECT count(*)::int AS n FROM users u WHERE u.id >= 21 AND u.total_credits <> (SELECT COALESCE(SUM(credits), 0) FROM student_course_grades g WHERE g.user_id = u.id AND g.is_passed)`); check('SV thêm: tổng tín chỉ = tổng tín chỉ môn đạt', n === 0, n); }
    { const { n } = await q1(`SELECT count(*)::int AS n FROM users WHERE role = 'student' AND student_code !~ '^[A-Z]{3,4}[0-9]{7}$'`); check('MSSV đúng dạng <lớp><3 số> (vd HTTT2311001)', n === 0, n); }
    r = await call('GET', '/api/schedules/student-schedule', { token: tok(21) }); check('TKB của SV lớp mới HTTT2312 (id 21)', r.status === 200 && arr(r.data).length > 50, arr(r.data).length);
    r = await call('POST', '/api/auth/admin-password-login', { body: { account: 'gv.tu@tuna.test', password: 'TunaTest@2026' } }); check('Đăng nhập GV thêm (gv.tu)', r.status === 200, r.status);
    // [SC5] Trang TKB admin: tách khóa, ALL = mọi khóa đang mở, lọc đúng khóa
    r = await call('GET', '/api/schedules/admin/meta-options', { token: ADM });
    { const mm = r.data?.data?.majorMap || {}; const h = mm['Hệ Thống Thông Tin']?.cohorts || []; const c = mm['Công Nghệ Thông Tin']?.cohorts || [];
      check('Meta TKB: HTTT tách K23/K24, CNTT (ALL) có mọi khóa đang mở, có năm nhập học', r.status === 200 && h.includes('K23') && h.includes('K24') && !h.some((x) => x.includes(',')) && c.includes('K24') && c.includes('K26') && !c.includes('K22') && r.data.data.cohortYears?.['24'] === 2024, { h, c }); }
    r = await call('GET', `/api/schedules/admin/list?${new URLSearchParams({ major: 'Hệ Thống Thông Tin', cohort: 'K23', className: 'all', year: '4', semester: '1', type: 'all' })}`, { token: ADM });
    { const rows = arr(r.data); check('TKB admin: HTTT K23 Năm 4 Kỳ 1 có lịch, chỉ của K23', r.status === 200 && rows.length > 0 && rows.every((x) => /23/.test(x.cohort || '')), rows.length); }
    r = await call('GET', `/api/schedules/admin/list?${new URLSearchParams({ major: 'Hệ Thống Thông Tin', cohort: 'K24', className: 'all', year: '3', semester: '1', type: 'all' })}`, { token: ADM });
    { const rows = arr(r.data); check('TKB admin: HTTT K24 Năm 3 Kỳ 1 có lịch, chỉ của K24', r.status === 200 && rows.length > 0 && rows.every((x) => /24/.test(x.cohort || '')), rows.length); }
    // [CT3] Khung CTĐT: ALL = mọi khóa đang mở; "Tất cả các lớp" gộp môn trùng + class_count
    r = await call('GET', '/api/curriculum/meta-options', { token: ADM });
    { const c = r.data?.data?.majorMap?.['Công Nghệ Thông Tin']?.cohorts || []; check('Meta CTĐT: CNTT (ALL) có K23, K24, K26', r.status === 200 && ['K23', 'K24', 'K26'].every((k) => c.includes(k)), c); }
    r = await call('GET', `/api/curriculum?${new URLSearchParams({ major: 'Hệ Thống Thông Tin', cohort: 'K23', className: 'all', year: '1', semester: '1' })}`, { token: ADM });
    { const rows = arr(r.data); const codes = rows.map((x) => x.subject_code); check('CTĐT HTTT K23 tất cả lớp: mỗi môn 1 dòng, class_count = 2', r.status === 200 && rows.length > 0 && new Set(codes).size === codes.length && rows.every((x) => x.class_count === 2), rows.map((x) => `${x.subject_code}:${x.class_count}`)); }
    r = await call('GET', `/api/curriculum?${new URLSearchParams({ major: 'Hệ Thống Thông Tin', cohort: 'K23', className: 'HTTT2311', year: '1', semester: '1' })}`, { token: ADM });
    { const rows = arr(r.data); check('CTĐT chọn 1 lớp: không gộp, không có class_count', r.status === 200 && rows.length > 0 && rows.every((x) => x.class_name === 'HTTT2311' && x.class_count === undefined), rows.length); }
    // [SEED4] 2 lớp thêm: CNTT2311 (CNTT K23, 3 kỳ/năm -> Năm 4 Kỳ 1) và KTPM2411 (KTPM K24, 2 kỳ/năm -> Năm 3 Kỳ 1)
    r = await call('GET', `/api/schedules/admin/list?${new URLSearchParams({ major: 'Công Nghệ Thông Tin', cohort: 'K23', className: 'all', year: '4', semester: '1', type: 'all' })}`, { token: ADM });
    { const rows = arr(r.data); check('TKB admin: CNTT K23 Năm 4 Kỳ 1 có lịch của CNTT2311', r.status === 200 && rows.length > 0 && rows.some((x) => x.className === 'CNTT2311') && rows.every((x) => /23/.test(x.cohort || '')), rows.length); }
    r = await call('GET', `/api/schedules/admin/list?${new URLSearchParams({ major: 'Kỹ Thuật Phần Mềm', cohort: 'K24', className: 'all', year: '3', semester: '1', type: 'all' })}`, { token: ADM });
    { const rows = arr(r.data); check('TKB admin: KTPM K24 Năm 3 Kỳ 1 có lịch của KTPM2411', r.status === 200 && rows.length > 0 && rows.some((x) => x.className === 'KTPM2411') && rows.every((x) => /24/.test(x.cohort || '')), rows.length); }
    r = await call('GET', '/api/schedules/student-schedule', { token: tok(46) }); check('TKB của SV CNTT2311 (id 46)', r.status === 200 && arr(r.data).length > 10, arr(r.data).length);
    r = await call('GET', '/api/schedules/student-schedule', { token: tok(51) }); check('TKB của SV KTPM2411 (id 51)', r.status === 200 && arr(r.data).length > 50, arr(r.data).length);
    // [CT4] Khung CTĐT theo ngành + khóa: thêm / sửa / xóa áp dụng mọi lớp của khóa; file Excel rỗng không xóa khung cũ
    {
      const H = 'Hệ Thống Thông Tin';
      const cnt = async (sql, p) => (await pool.query(sql, p)).rows[0].n;
      r = await call('POST', '/api/curriculum/subject', { token: ADM, body: { major_name: H, cohort: 'K23', class_name: null, semester_index: 1, subject_code: 'SMK999', subject_name: 'Môn thử smoke', credits: 2, subject_type: 'mandatory' } });
      const cls = (await pool.query(`SELECT array_agg(class_name ORDER BY class_name) AS c FROM curriculum_plans WHERE subject_code = 'SMK999'`)).rows[0].c || [];
      check('CTĐT thêm môn (không chọn lớp) -> thêm cho mọi lớp của khóa, không có dòng thiếu lớp', r.status === 200 && r.data?.classCount >= 2 && cls.includes('HTTT2311') && cls.includes('HTTT2312') && !cls.includes(null), { cc: r.data?.classCount, cls });
      const newId = r.data?.data?.id;
      r = await call('PUT', `/api/curriculum/subject/${newId}?scope=group`, { token: ADM, body: { subject_code: 'SMK999', subject_name: 'Môn thử smoke (sửa)', credits_structure: '2(2,0,0)', credits: 2, subject_type: 'elective' } });
      const edited = await cnt(`SELECT count(*)::int AS n FROM curriculum_plans WHERE subject_code = 'SMK999' AND subject_name = 'Môn thử smoke (sửa)' AND subject_type = 'elective'`);
      check('CTĐT sửa dòng gộp -> đổi ở mọi lớp', r.status === 200 && r.data?.count === cls.length && edited === cls.length, { count: r.data?.count, edited });
      r = await call('DELETE', `/api/curriculum/subject/${newId}?scope=group`, { token: ADM });
      const left = await cnt(`SELECT count(*)::int AS n FROM curriculum_plans WHERE subject_code = 'SMK999'`);
      check('CTĐT xóa dòng gộp -> xóa ở mọi lớp', r.status === 200 && r.data?.count === cls.length && left === 0, { count: r.data?.count, left });
      // Sửa 1 dòng không scope vẫn chỉ đổi đúng 1 dòng (tương thích ngược)
      const one = (await pool.query(`SELECT * FROM curriculum_plans WHERE class_name = 'HTTT2311' AND semester_index = 1 ORDER BY id LIMIT 1`)).rows[0];
      r = await call('PUT', `/api/curriculum/subject/${one.id}`, { token: ADM, body: { subject_code: one.subject_code, subject_name: one.subject_name, credits_structure: 'SMOKE', credits: one.credits, subject_type: one.subject_type, prerequisite: one.prerequisite } });
      const smoke1 = await cnt(`SELECT count(*)::int AS n FROM curriculum_plans WHERE credits_structure = 'SMOKE'`);
      await call('PUT', `/api/curriculum/subject/${one.id}`, { token: ADM, body: { subject_code: one.subject_code, subject_name: one.subject_name, credits_structure: one.credits_structure, credits: one.credits, subject_type: one.subject_type, prerequisite: one.prerequisite } });
      check('CTĐT sửa không scope -> chỉ 1 dòng', r.status === 200 && smoke1 === 1, smoke1);
      // File Excel không có học phần -> 400, khung cũ giữ nguyên
      const XLSX = require(path.join(SERVER, 'node_modules', 'xlsx'));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['STT', 'Mã HP', 'Tên HP']]), 'S');
      const fd = new FormData(); fd.append('file', new Blob([XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })]), 'rong.xlsx');
      fd.append('target_major', H); fd.append('target_cohort', 'K23'); fd.append('target_class', 'all');
      const before = await cnt(`SELECT count(*)::int AS n FROM curriculum_plans WHERE class_name IN ('HTTT2311', 'HTTT2312')`);
      const up = await fetch(`http://127.0.0.1:${PORT}/api/curriculum/upload-excel`, { method: 'POST', headers: { Authorization: 'Bearer ' + ADM }, body: fd });
      const after = await cnt(`SELECT count(*)::int AS n FROM curriculum_plans WHERE class_name IN ('HTTT2311', 'HTTT2312')`);
      check('CTĐT nạp Excel rỗng -> 400, không xóa khung cũ', up.status === 400 && before === after && before > 0, { status: up.status, before, after });
    }
    // [SC6] Meta TKB trả ngành + khóa của từng lớp
    r = await call('GET', '/api/schedules/admin/meta-options', { token: ADM });
    { const ci = r.data?.data?.classInfo || []; const k23 = ci.filter((c) => c.major === 'Hệ Thống Thông Tin' && c.cohortKey === '23').map((c) => c.className).sort();
      check('Meta TKB: lớp của HTTT K23 = HTTT2311, HTTT2312 (không lẫn ANM2611)', JSON.stringify(k23) === '["HTTT2311","HTTT2312"]', k23); }
  } catch (e) { console.error(e); fail++; }
  console.log(`\n${pass} PASS / ${fail} FAIL`);
  srv.close(); await pool.end(); process.exit(fail ? 1 : 0);
});
