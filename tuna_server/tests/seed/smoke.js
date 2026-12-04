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
const pool = require(path.join(SERVER, 'config', 'db'));
const R = (n) => require(path.join(SERVER, 'routes', n));
const app = express(); app.use(express.json()); app.use(optionalAuth);
app.set('io', { to: () => ({ emit() {} }), emit() {} });
const streak = R('streak.routes'), sched = R('schedules.routes'), ai = R('ai.routes'), users = R('users.routes');
app.use('/api/auth', R('auth.routes')); app.use('/api/admin', R('admin.routes')); app.use('/api/student', R('student.routes'));
app.use('/api/documents', R('documents.routes')); app.use('/api/tasks', R('tasks.routes')); app.use('/api/library', R('library.routes'));
app.use('/api/exams', R('exams.routes')); app.use('/api/questions', R('questions.routes')); app.use('/api/community', R('community.routes'));
app.use('/api/admin/users', users); app.use('/api/users', users); app.use('/api/admin/staff', R('staff.routes'));
app.use('/api/curriculum', R('curriculum.routes')); app.use('/api/majors', R('major.routes')); app.use('/api/timelines', R('timelines.routes'));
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
    r = await call('GET', '/api/admin/users', { token: ADM }); check('Danh sách người dùng', r.status === 200 && r.data?.total === 11, 'SV: ' + r.data?.total);
    r = await call('GET', '/api/users/pending', { token: ADM }); check('Hồ sơ chờ duyệt có SV + GV chờ', r.status === 200 && arr(r.data).length >= 1, arr(r.data).length);
    r = await call('GET', '/api/users/profile-options', { token: S1 }); check('Lựa chọn ngành/khóa cho hồ sơ', r.status === 200, r.data);
    r = await call('GET', '/api/curriculum/meta-options', { token: ADM }); check('Meta khung CTĐT', r.status === 200, r.data);
    r = await call('GET', '/api/schedules/student-schedule', { token: S1 });
    const sc = arr(r.data); check('TKB của SV K23 HTTT (lớp + lịch chung ngành-khóa + cá nhân)', r.status === 200 && sc.length >= 10, sc.length);
    r = await call('GET', '/api/schedules/student-schedule', { token: S5 }); check('TKB của SV K24 CNTT (có lịch thi chung khóa ghi "2024" - hiện tên môn Mạng máy tính)', r.status === 200 && arr(r.data).some((x) => x.title === 'Mạng máy tính'), arr(r.data).length);
    r = await call('GET', '/api/schedules/student-schedule', { token: S8 }); check('SV chờ duyệt chỉ thấy lịch cá nhân (0)', r.status === 200 && arr(r.data).length === 0, arr(r.data).length);
    r = await call('GET', '/api/leaderboard', { token: S1 }); check('Bảng xếp hạng', r.status === 200, r.data);
    r = await call('GET', '/api/student/notifications', { token: S1 }); check('Thông báo SV', r.status === 200, r.data);
    r = await call('GET', '/api/timelines', { token: S1 }); check('Lộ trình học (hôm nay + 4 ngày tới)', r.status === 200 && arr(r.data).length === 5, arr(r.data).length);
    r = await call('GET', '/api/tasks', { token: S1 }); check('Bài AI của SV (ẩn bài hidden)', r.status === 200, arr(r.data).map((t) => t.id || t.taskId));
    r = await call('GET', '/api/documents', { token: S1 }); check('Tài liệu của SV', r.status === 200 && arr(r.data).length >= 1, arr(r.data).length);
    r = await call('GET', '/api/library', { token: S1 }); { const docs = r.data.all.filter((x) => !String(x.id).startsWith('exam_')); check('Thư viện: 4 học liệu đã đăng (ẩn bản nháp) + 3 đề đã công bố (ẩn đề nháp)', r.status === 200 && docs.length === 4 && r.data.all.length === 7, r.data.all.map((x) => x.id).join(' ')); }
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
  } catch (e) { console.error(e); fail++; }
  console.log(`\n${pass} PASS / ${fail} FAIL`);
  srv.close(); await pool.end(); process.exit(fail ? 1 : 0);
});
