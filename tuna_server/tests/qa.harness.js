// tests/qa.harness.js
// [P10] Bộ kiểm thử QA (Happy path, biên, phân quyền/IDOR, SQLi/XSS, rò rỉ, bấm trùng) chạy router thật
// trên một CSDL PostgreSQL KIỂM THỬ RIÊNG. Không nạp .env, không dùng DATABASE_URL, chỉ dùng dữ liệu giả.
// Chạy qua: npm run test:qa (xem tests/README.md).
const path = require('path');
const SERVER = path.join(__dirname, '..');

const QA_DB = {
  user: process.env.QA_DB_USER,
  host: process.env.QA_DB_HOST || '127.0.0.1',
  name: process.env.QA_DB_NAME,
  port: process.env.QA_DB_PORT,
  password: process.env.QA_DB_PASSWORD || '',
};
if (!QA_DB.user || !QA_DB.name || !QA_DB.port) {
  throw new Error('Thiếu QA_DB_USER / QA_DB_NAME / QA_DB_PORT. Bộ test chỉ chạy trên CSDL kiểm thử riêng.');
}
if (!/test/i.test(QA_DB.name)) {
  throw new Error(`QA_DB_NAME="${QA_DB.name}" không chứa chữ "test". Từ chối chạy để tránh xoá nhầm dữ liệu thật (seed sẽ TRUNCATE bảng).`);
}

process.env.JWT_SECRET = 'qa_only_secret_value_1234567890abcdefXYZ';
process.env.DB_USER = QA_DB.user; process.env.DB_HOST = QA_DB.host; process.env.DB_NAME = QA_DB.name;
process.env.DB_PORT = QA_DB.port; process.env.DB_PASSWORD = QA_DB.password;
delete process.env.DATABASE_URL; delete process.env.GOOGLE_CLIENT_ID; delete process.env.BREVO_API_KEY;
delete process.env.SMTP_USER; delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY; delete process.env.GEMINI_API_KEY; delete process.env.NODE_ENV;
process.env.WRR_SERVICE_URL = 'http://127.0.0.1:9'; // [RB-4] không gọi dịch vụ WRR thật: luôn dùng lịch dự phòng

const req = (m) => require(m);
const express = req('express');
const jwt = req('jsonwebtoken');
const { optionalAuth } = require(path.join(SERVER, 'middlewares', 'auth'));
const db = require(path.join(SERVER, 'config', 'db'));
const pool = db.platform; // bộ test chuẩn bị/đối chiếu dữ liệu trên mọi trường; API vẫn chạy qua lớp chặn theo trường
const R = (n) => require(path.join(SERVER, 'routes', n));
// [GG-LOGIN1] Hàm xác thực Google thay được bằng hàm giả trong từng ca (không gọi Google thật)
const googleAuth = require(path.join(SERVER, 'utils', 'googleAuth'));
const realVerify = googleAuth.verify;
const gtok = (email, extra = {}) => 'fake:' + JSON.stringify({ email, email_verified: true, sub: 'sub-' + email, name: 'QA Google', ...extra });

// Bắt mọi lỗi "chưa gắn với trường" kể cả khi route tự nuốt lỗi
const scopeErrors = [];
for (const k of ['error', 'warn']) {
  const original = console[k].bind(console);
  console[k] = (...a) => { const t = a.map((x) => x?.message || String(x)).join(' '); if (t.includes('chưa gắn với trường')) scopeErrors.push(t); original(...a); };
}
const outsideScope = require('async_hooks').AsyncLocalStorage.snapshot();

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(optionalAuth);
app.set('io', { to() { return this; }, except() { return this; }, emit() {} });
const streakRouter = R('streak.routes'), schedulesRouter = R('schedules.routes'), aiRouter = R('ai.routes'), usersRoutes = R('users.routes');
app.use('/api/admin', R('admin.routes'));
app.use('/api/auth', R('auth.routes'));
app.use('/api/student', R('student.routes'));
app.use('/api/documents', R('documents.routes'));
app.use('/api/tasks', R('tasks.routes'));
app.use('/api/library', R('library.routes'));
app.use('/api/exams', R('exams.routes'));
app.use('/api/questions', R('questions.routes'));
app.use('/api/community', R('community.routes'));
app.use('/api/admin/community', R('community.routes'));
app.use('/api/admin/users', usersRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/admin/staff', R('staff.routes'));
app.use('/api/admin/questions', R('questionReview.routes'));
app.use('/api/admin/reports', R('reports.routes'));
app.use('/api/platform', R('platform.routes'));
app.use('/api/curriculum', R('curriculum.routes'));
app.use('/api/majors', R('major.routes'));
app.use('/api/courses', R('courses.routes'));
app.use('/api/notifications', R('notifications.routes'));
app.use('/api/timelines', R('timelines.routes'));
app.use('/api/streak', streakRouter); app.use('/api', streakRouter);
app.use('/api/schedules', schedulesRouter); app.use('/api', schedulesRouter);
app.use('/api/admin/ai', aiRouter); app.use('/api/ai', aiRouter); app.use('/api', aiRouter);
const API = [['/api/admin', R('admin.routes')], ['/api/student', R('student.routes')], ['/api/documents', R('documents.routes')], ['/api/tasks', R('tasks.routes')],
  ['/api/library', R('library.routes')], ['/api/exams', R('exams.routes')], ['/api/questions', R('questions.routes')], ['/api/community', R('community.routes')], ['/api/admin/users', usersRoutes],
  ['/api/admin/staff', R('staff.routes')], ['/api/curriculum', R('curriculum.routes')], ['/api/majors', R('major.routes')], ['/api/courses', R('courses.routes')], ['/api/notifications', R('notifications.routes')], ['/api/timelines', R('timelines.routes')], ['/api/streak', streakRouter],
  ['/api/schedules', schedulesRouter], ['/api/ai', aiRouter], ['/api/admin/questions', R('questionReview.routes')], ['/api/admin/reports', R('reports.routes')], ['/api/platform', R('platform.routes')]];
app.use((err, _req, res, _next) => res.status(err.status || 500).json({ success: false, message: 'Lỗi hệ thống', _handler: true }));

const tok = (id, role = 'student', secret = process.env.JWT_SECRET) => jwt.sign({ id, role }, secret, { expiresIn: '10m' });
const results = [];
const PORT = Number(process.env.QA_PORT) || 5997;
const call = async (method, p, { token, body, raw } = {}) => {
  const r = await fetch(`http://127.0.0.1:${PORT}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body !== undefined ? (raw ? body : JSON.stringify(body)) : undefined,
  });
  let data; const text = await r.text();
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, headers: r.headers };
};
const check = (id, group, name, input, expected, pass, actual) => {
  results.push({ id, group, name, input, expected, status: pass ? 'Pass' : 'Fail', actual });
};
const q = (sql, p) => pool.query(sql, p).then((r) => r.rows);
const short = (x) => String(JSON.stringify(x)).slice(0, 160);

// [QA-CLEAN1] Lượt trước dừng giữa chừng có thể để lại trường thứ 2 (ca TC-IS*). Khi đó app_default_school() = NULL
// (có 2 trường) nên mọi INSERT không nêu school_id báo lỗi "school_id NOT NULL" rất khó hiểu. Dọn sạch trước khi seed.
async function purgeExtraSchools() {
  if (!(await q(`SELECT to_regclass('public.schools') AS t`))[0].t) return;
  const extra = (await q(`SELECT id FROM schools WHERE id <> 1`)).map((x) => x.id);
  if (!extra.length) return;
  await q(`DELETE FROM quiz_answer_attempts WHERE user_id IN (SELECT id FROM users WHERE school_id = ANY($1))`, [extra]);
  for (const tb of ['admin_audit_logs', 'community_messages', 'ai_tasks', 'schedules', 'exam_tests', 'doc_index', 'chunk_texts', 'questions', 'admin_library_resources', 'curriculum_plans', 'academic_cohorts', 'faculty_majors', 'system_ai_settings', 'users']) {
    await q(`DELETE FROM ${tb} WHERE school_id = ANY($1)`, [extra]);
  }
  await q(`DELETE FROM school_email_domains WHERE school_id = ANY($1)`, [extra]);
  await q(`DELETE FROM campuses WHERE school_id = ANY($1)`, [extra]).catch(() => {});
  await q(`DELETE FROM schools WHERE id = ANY($1)`, [extra]);
}

async function seed() {
  await purgeExtraSchools();
  await q(`TRUNCATE users, streak_logs, user_documents, schedules, ai_tasks, community_messages, learning_timelines RESTART IDENTITY CASCADE`);
  await q(`INSERT INTO users (email,name,role,is_active,is_verified,verification_status,password_hash) VALUES
    ('admin@ctuet.edu.vn','QA Super','super_admin',true,true,'approved','$2a$10$abcdefghijklmnopqrstuuJ8m0yq1sQ9rWQbqF1u3kq3v5x6y7z8a'),
    ('gv@ctuet.edu.vn','QA Teacher','teacher',true,true,'approved',null),
    ('a@student.ctuet.edu.vn','QA Student A','student',true,false,'pending',null),
    ('b@student.ctuet.edu.vn','QA Student B','student',true,false,'pending',null),
    ('gv2@ctuet.edu.vn','QA Teacher Pending','teacher',true,false,'pending',null),
    ('c@student.ctuet.edu.vn','QA Student Locked','student',true,false,'pending',null)`);
  await q(`UPDATE users SET student_code='SVA001', class_name='HTTT2311' WHERE id=3`);
  await q(`UPDATE users SET student_code='SVB002' WHERE id=4`);
  await q(`UPDATE users SET is_locked=true, lock_reason='QA: spam', warning_count=2, warning_reason='QA: ngôn từ' WHERE id=6`);
}

async function run() {
  await seed();
  const ADM = tok(1, 'super_admin'), GV = tok(2, 'teacher'), A = tok(3), B = tok(4), GVP = tok(5, 'teacher');

  // ---------------- 1. AUTH ----------------
  // [GG-LOGIN1] Đăng nhập Google: thay verify bằng hàm giả (không gọi Google thật).
  // Token giả "fake:<json payload>"; chuỗi khác -> lỗi như token sai/hết hạn.
  const glogin = (body) => call('POST', '/api/auth/student-google-login', { body });
  let r = await glogin({});
  check('TC-A01', 'Biên', 'Đăng nhập Google thiếu credential', '{}', '400', r.status === 400, r.status);
  r = await glogin({ credential: gtok('a@student.ctuet.edu.vn') });
  check('TC-A02', 'Bảo mật', 'Đăng nhập SV khi thiếu GOOGLE_CLIENT_ID', 'credential giả', '503 (không chạy chế độ bỏ kiểm audience)', r.status === 503, r.status);
  process.env.GOOGLE_CLIENT_ID = 'qa-web-client.apps.googleusercontent.com';
  googleAuth.verify = async (t) => { if (!String(t).startsWith('fake:')) throw new Error('Invalid token'); return JSON.parse(String(t).slice(5)); };
  try {
    r = await glogin({ credential: 'het-han-hoac-gia' });
    check('TC-A03', 'Bảo mật', 'Token Google sai/hết hạn', 'credential lạ', '401, không token', r.status === 401 && !r.data.token, r.status);
    r = await glogin({ credential: gtok('a@student.ctuet.edu.vn', { email_verified: false }) });
    check('TC-A04', 'Bảo mật', 'Google chưa xác minh email', 'email_verified=false', '401', r.status === 401 && !r.data.token, r.status);
    const before = (await q(`SELECT count(*)::int n FROM users`))[0].n;
    r = await glogin({ credential: gtok('x@gmail.com'), userCode: 'GM001', name: 'Gmail' });
    const after = (await q(`SELECT count(*)::int n FROM users`))[0].n;
    check('TC-A05', 'Phân quyền', 'Google email ngoài trường', 'x@gmail.com', '400 và không tạo tài khoản', r.status === 400 && after === before, `${r.status}, users ${before}→${after}`);
    r = await glogin({ credential: gtok('admin@ctuet.edu.vn') });
    check('TC-A06', 'Bảo mật', 'Email admin đăng nhập cổng sinh viên', 'admin@ctuet.edu.vn', '400, không token', r.status === 400 && !r.data.token, r.status);
    r = await glogin({ credential: gtok("a@student.ctuet.edu.vn' OR '1'='1") });
    check('TC-S01', 'Bảo mật', 'SQL Injection ở email Google', "email=…' OR '1'='1", 'Không đăng nhập được', r.status !== 200 || !r.data.token, r.status);
    r = await glogin({ credential: gtok('a@student.ctuet.edu.vn'), userCode: 'HACK1', name: 'Tên Giả' });
    const aRow = (await q(`SELECT student_code, name, google_id FROM users WHERE id=3`))[0];
    check('TC-A07', 'Chuẩn', 'SV đã có MSSV đăng nhập Google', 'a@… (kèm MSSV giả)', '200 + token, không trả otp_code/password_hash, MSSV/họ tên giữ nguyên, lưu google_id',
      r.status === 200 && !!r.data.token && !('otp_code' in r.data.user) && !('password_hash' in r.data.user) && aRow.student_code === 'SVA001' && aRow.name === 'QA Student A' && aRow.google_id === 'sub-a@student.ctuet.edu.vn', short(aRow));
    r = await glogin({ credential: gtok('a@student.ctuet.edu.vn', { sub: 'sub-nguoi-khac' }) });
    check('TC-A10', 'Bảo mật', 'Email đã gắn Google khác (sub khác)', 'sub-nguoi-khac', '403, không token', r.status === 403 && !r.data.token, r.status);
    r = await glogin({ credential: gtok('g1@student.ctuet.edu.vn', { name: 'Nguyễn Văn G' }) });
    const g1 = await q(`SELECT 1 FROM users WHERE email='g1@student.ctuet.edu.vn'`);
    check('TC-A11', 'Chuẩn', 'Lần đầu đăng nhập, chưa gửi MSSV', 'g1@…', '200 needsProfile, gợi ý họ tên Google + tên trường, chưa tạo tài khoản, không token',
      r.status === 200 && r.data.needsProfile === true && !r.data.token && r.data.profile?.name === 'Nguyễn Văn G' && !!r.data.profile?.schoolName && g1.length === 0, short(r.data));
    r = await glogin({ credential: gtok('g1@student.ctuet.edu.vn'), userCode: 'SVA001', name: 'G1' });
    check('TC-A12', 'Biên', 'Lần đầu khai MSSV trùng SV cùng trường', 'SVA001', '409', r.status === 409 && r.data.field === 'userCode', r.status);
    r = await glogin({ credential: gtok('g1@student.ctuet.edu.vn'), userCode: '<script>', name: 'G1' });
    check('TC-A13', 'Bảo mật', 'MSSV chứa ký tự lạ', '<script>', '400', r.status === 400 && r.data.field === 'userCode', r.status);
    const longName = '<img src=x onerror=alert(1)>' + 'A'.repeat(5000);
    const many = await Promise.all([1, 2, 3].map(() => glogin({ credential: gtok('g1@student.ctuet.edu.vn'), userCode: 'SVG001', name: longName })));
    const g1Rows = await q(`SELECT name, student_code, school_id, verification_status FROM users WHERE email='g1@student.ctuet.edu.vn'`);
    check('TC-C02', 'Bấm trùng', 'Lần đầu bấm "Vào ứng dụng" 3 lần đồng thời', '3 request song song', 'Chỉ 1 tài khoản, đúng trường 1, Chờ duyệt', g1Rows.length === 1 && g1Rows[0].student_code === 'SVG001' && g1Rows[0].school_id === 1 && g1Rows[0].verification_status === 'pending' && many.some((x) => x.data?.token), short(many.map((x) => x.status)));
    check('TC-E01', 'Biên', 'Họ tên 5.000+ ký tự kèm thẻ HTML khi đăng ký', 'name dài 5028 ký tự', 'Tên được cắt ≤ 100 ký tự, bỏ thẻ HTML', !!g1Rows[0] && g1Rows[0].name.length <= 100 && !g1Rows[0].name.includes('<'), g1Rows[0] ? `${g1Rows[0].name.length} ký tự` : 'none');
    await q(`UPDATE users SET is_active=false WHERE email='g1@student.ctuet.edu.vn'`);
    r = await glogin({ credential: gtok('g1@student.ctuet.edu.vn') });
    check('TC-A14', 'Phân quyền', 'Tài khoản SV bị vô hiệu hóa', 'is_active=false', '403, không token', r.status === 403 && !r.data.token, r.status);
    await q(`DELETE FROM users WHERE email='g1@student.ctuet.edu.vn'`);
  } finally {
    googleAuth.verify = realVerify;
    delete process.env.GOOGLE_CLIENT_ID;
  }
  r = await call('POST', '/api/auth/admin-google-login', { body: { credential: 'x' } });
  check('TC-A08', 'Bảo mật', 'Đăng nhập Google khi thiếu GOOGLE_CLIENT_ID', 'credential giả', '503', r.status === 503, r.status);
  r = await call('POST', '/api/auth/admin-password-login', { body: { email: "admin@ctuet.edu.vn' --", password: 'x' } });
  check('TC-S02', 'Bảo mật', 'SQL Injection ở đăng nhập admin', "email=…' --", '401/400, không token', !r.data?.token && r.status >= 400, r.status);
  r = await call('POST', '/api/auth/zalo-login', { body: {} });
  check('TC-A09', 'Bảo mật', 'Cổng zalo-login cũ', '{}', '404 (đã gỡ ở ZALO-RM1)', r.status === 404, r.status);
  // [RST1] Cột otp_code cũ VARCHAR(6) làm "Quên mật khẩu" của admin lỗi 500 khi ghi RESET_REQ (9 ký tự)
  await q(`UPDATE users SET otp_code = NULL WHERE otp_code IS NOT NULL`);
  await q(`ALTER TABLE users ALTER COLUMN otp_code TYPE VARCHAR(6)`);
  await require(path.join(SERVER, 'config', 'migrations')).ensureAvatarSchema(pool);
  const otpLen = (await q(`SELECT character_maximum_length AS n FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'otp_code'`))[0].n;
  r = await call('POST', '/api/auth/admin-request-reset-password', { body: { email: 'gv@ctuet.edu.vn' } });
  const rst = (await q(`SELECT otp_code FROM users WHERE id = 2`))[0].otp_code;
  check('TC-A15', 'Biên', 'Admin bấm Quên mật khẩu trên CSDL cột otp_code cũ (6 ký tự)', 'migration + POST /admin-request-reset-password', 'Cột nới thành 20, 200, ghi dấu RESET_REQ', otpLen === 20 && r.status === 200 && rst === 'RESET_REQ', `len ${otpLen}, ${r.status}, ${rst}`);
  await q(`UPDATE users SET otp_code = NULL, otp_expires_at = NULL WHERE id = 2`);

  // ---------------- 1b. [LOGIN1] ĐĂNG NHẬP LẠI & KHÓA HỒ SƠ ĐÃ DUYỆT (qua Google) ----------------
  process.env.GOOGLE_CLIENT_ID = 'qa-web-client.apps.googleusercontent.com';
  googleAuth.verify = async (t) => JSON.parse(String(t).slice(5));
  try {
    const lgD = (await q(`INSERT INTO users (email,name,role,is_active,is_verified,verification_status,student_code,class_name,faculty)
      VALUES ('lgd@student.ctuet.edu.vn','QA Đã Duyệt','student',true,true,'approved','QALG001','QALG2311','QA Ngành LG') RETURNING id`))[0].id;
    r = await glogin({ credential: gtok('lgd@student.ctuet.edu.vn'), userCode: 'HACK999', name: 'Tên Giả' });
    const afterD = (await q(`SELECT name, student_code, verification_status FROM users WHERE id=$1`, [lgD]))[0];
    check('TC-LG03', 'Bảo mật', 'Tài khoản đã duyệt gửi MSSV/họ tên khác khi đăng nhập', 'userCode=HACK999, name=Tên Giả', '200 + token, MSSV/họ tên giữ nguyên, vẫn Đã duyệt', r.status === 200 && !!r.data.token && afterD.student_code === 'QALG001' && afterD.name === 'QA Đã Duyệt' && afterD.verification_status === 'approved' && r.data.user.student_code === 'QALG001', short(afterD));
    r = await glogin({ credential: gtok('lgd@student.ctuet.edu.vn') });
    check('TC-LG04', 'Chuẩn', 'Đăng nhập lại lần 2 (đã duyệt)', 'cùng tài khoản Google', '200 + token, không hỏi lại MSSV', r.status === 200 && !!r.data.token && !r.data.needsProfile, r.status);
    const LGD = tok(lgD);
    r = await call('POST', '/api/student/link', { token: LGD, body: { name: 'QA Đã Duyệt', studentCode: 'QALG001', faculty: 'QA Ngành LG' } });
    const keepD = (await q(`SELECT verification_status, is_verified FROM users WHERE id=$1`, [lgD]))[0];
    check('TC-LG05', 'Đúng', '/student/link gửi lại đúng thông tin cũ', 'không đổi gì', '200, vẫn Đã duyệt', r.status === 200 && keepD.verification_status === 'approved' && keepD.is_verified === true, r.status + ' ' + short(r.data) + ' ' + short(keepD));
    r = await call('POST', '/api/student/link', { token: LGD, body: { name: 'QA Đổi Tên', studentCode: 'QALG001', faculty: 'QA Ngành LG' } });
    const chgD = (await q(`SELECT name, verification_status, is_verified, profile_request FROM users WHERE id=$1`, [lgD]))[0];
    check('TC-LG06', 'Bảo mật', '/student/link đổi họ tên tài khoản đã duyệt', 'name=QA Đổi Tên', '200, hồ sơ giữ nguyên, chỉ ghi yêu cầu sửa (HS1)', r.status === 200 && chgD.verification_status === 'approved' && chgD.name === 'QA Đã Duyệt' && chgD.profile_request?.changes?.name === 'QA Đổi Tên', short(chgD));
    await q(`DELETE FROM users WHERE id=$1`, [lgD]);
  } finally {
    googleAuth.verify = realVerify;
    delete process.env.GOOGLE_CLIENT_ID;
  }

  // ---------------- 2. PHÂN QUYỀN ----------------
  r = await call('GET', '/api/documents');
  check('TC-Z01', 'Phân quyền', 'Gọi API tài liệu không token', 'không Authorization', '401', r.status === 401, r.status);
  r = await call('GET', '/api/documents', { token: tok(3, 'student', 'wrong_secret_wrong_secret_wrong_secret') });
  check('TC-Z02', 'Phân quyền', 'Token ký bằng khóa giả', 'JWT sai chữ ký', '401 (chưa xác thực)', r.status === 401, r.status);
  const noneTok = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') + '.' + Buffer.from('{"id":1,"role":"super_admin"}').toString('base64url') + '.';
  r = await call('GET', '/api/admin/stats', { token: noneTok });
  check('TC-Z03', 'Phân quyền', 'Token alg=none giả admin', 'alg none', '401/403', r.status === 401 || r.status === 403, r.status);
  r = await call('GET', '/api/admin/stats', { token: A });
  check('TC-Z04', 'Phân quyền', 'Sinh viên gọi thống kê admin', 'token SV', '403', r.status === 403, r.status);
  r = await call('GET', '/api/admin/stats', { token: tok(3, 'super_admin') });
  check('TC-Z05', 'Phân quyền', 'SV tự sửa role trong token (giữ id SV)', 'role=super_admin, id=3', '403 (role lấy từ CSDL)', r.status === 403, r.status);
  r = await call('GET', '/api/admin/users', { token: A });
  check('TC-Z06', 'Phân quyền', 'SV xem danh sách người dùng', 'token SV', '403', r.status === 403, r.status);
  r = await call('GET', '/api/admin/staff', { token: GV });
  check('TC-Z07', 'Phân quyền', 'Giảng viên vào quản lý nhân sự (chỉ super admin)', 'token GV', '403', r.status === 403, r.status);
  r = await call('GET', '/api/admin/users', { token: GVP });
  check('TC-Z08', 'Phân quyền', 'Giảng viên chưa được duyệt vào trang admin', 'GV pending', '403', r.status === 403, r.status);
  r = await call('GET', '/api/admin/staff', { token: ADM });
  check('TC-Z09', 'Chuẩn', 'Super admin xem nhân sự', 'token super', '200', r.status === 200, r.status);
  const leakHash = JSON.stringify(r.data).includes('password_hash') || JSON.stringify(r.data).includes('$2a$');
  check('TC-L01', 'Rò rỉ', 'API nhân sự không trả mật khẩu băm', 'GET /admin/staff', 'Không có password_hash', !leakHash, leakHash ? 'CÓ lộ' : 'không');
  r = await call('GET', '/api/admin/users', { token: ADM });
  const leak2 = /password_hash|otp_code|\$2a\$/.test(JSON.stringify(r.data));
  check('TC-L02', 'Rò rỉ', 'API người dùng không trả mật khẩu băm/OTP', 'GET /admin/users', 'Không có password_hash/otp_code', !leak2, leak2 ? 'CÓ lộ' : 'không');
  r = await call('POST', '/api/documents', { token: tok(9999), body: { id: 'qa_ghost', name: 'x', content: 'x' } });
  check('TC-Z10', 'Phân quyền', 'Token của tài khoản đã bị xoá', 'id=9999', '401/403', r.status === 401 || r.status === 403, `${r.status} ${short(r.data)}`);

  // ---------------- 3. IDOR ----------------
  await call('POST', '/api/documents', { token: A, body: { id: 'docA1', name: 'A.pdf', content: 'noi dung A', size: '1KB' } });
  r = await call('POST', '/api/documents', { token: B, body: { id: 'docA1', name: 'HACKED', content: 'b' } });
  let doc = (await q(`SELECT user_id, name FROM user_documents WHERE id='docA1'`))[0];
  check('TC-I01', 'IDOR', 'SV B ghi đè tài liệu của A (trùng id)', 'id=docA1', 'Không đổi tài liệu của A', doc?.user_id === 3 && doc?.name === 'A.pdf', short(doc));
  await call('DELETE', '/api/documents/docA1', { token: B });
  doc = (await q(`SELECT id FROM user_documents WHERE id='docA1'`))[0];
  check('TC-I02', 'IDOR', 'SV B xoá tài liệu của A', 'DELETE docA1', 'Vẫn còn', !!doc, doc ? 'còn' : 'MẤT');
  r = await call('GET', '/api/documents', { token: B });
  check('TC-I03', 'IDOR', 'SV B liệt kê tài liệu', 'GET', 'Không thấy tài liệu của A', !JSON.stringify(r.data).includes('docA1'), short(r.data));
  r = await call('POST', '/api/timelines', { token: A, body: { title: 'Ôn CSDL', timelineDate: '2026-12-10' } });
  const tlA = r.data?.data?.id;
  check('TC-H01', 'Chuẩn', 'Thêm ca tự học', 'title, ngày hợp lệ', '200', r.status === 200 && !!tlA, r.status);
  // [DQ1] Thử thách hôm nay: dailyDate trả về phải đúng dạng YYYY-MM-DD (client so khớp chuỗi với ngày hôm nay)
  await call('POST', '/api/tasks', { token: A, body: { id: 'daily_quiz_QA_2026-12-03', featureId: 'quiz', docName: '[Hôm nay] QA', status: 'done', resultData: [{ q: 1 }], isDaily: true, dailyDate: '2026-12-03' } });
  r = await call('GET', '/api/tasks', { token: A });
  const dq = (r.data?.data || []).find((x) => x.id === 'daily_quiz_QA_2026-12-03');
  check('TC-DQ01', 'Đúng', 'Thử thách hôm nay còn sau khi tải lại danh sách', 'GET /tasks sau khi lưu bài daily', 'dailyDate = "2026-12-03"', dq?.dailyDate === '2026-12-03' && dq?.isDaily === true, short(dq && { dailyDate: dq.dailyDate, isDaily: dq.isDaily }));
  r = await call('PUT', `/api/timelines/${tlA}`, { token: B, body: { title: 'HACK' } });
  check('TC-I04', 'IDOR', 'SV B sửa ca tự học của A', `PUT /timelines/${tlA}`, '404', r.status === 404, r.status);
  r = await call('DELETE', `/api/timelines/${tlA}`, { token: B });
  const tlLeft = (await q(`SELECT id FROM learning_timelines WHERE id=$1`, [tlA])).length;
  check('TC-I05', 'IDOR', 'SV B xoá ca tự học của A', `DELETE /timelines/${tlA}`, 'Vẫn còn', tlLeft === 1, tlLeft ? 'còn' : 'MẤT');
  await q(`INSERT INTO schedules (schedule_scope,user_id,title,specific_date,start_period,end_period) VALUES ('personal',3,'Lịch A','2026-12-10',1,3)`);
  const schA = (await q(`SELECT id FROM schedules WHERE user_id=3`))[0].id;
  await call('DELETE', `/api/schedules/${schA}`, { token: B });
  const schLeft = (await q(`SELECT id FROM schedules WHERE id=$1`, [schA])).length;
  check('TC-I06', 'IDOR', 'SV B xoá lịch học của A', `DELETE /schedules/${schA}`, 'Vẫn còn', schLeft === 1, schLeft ? 'còn' : 'MẤT');
  r = await call('GET', '/api/student/profile/a@student.ctuet.edu.vn');
  const prof = r.data?.data?.user;
  check('TC-I07', 'IDOR', 'Khách (không token) tra hồ sơ theo email', 'GET /student/profile/<email>', '401 hoặc không lộ họ tên/MSSV/lớp', !prof || (!prof.name && !prof.student_code), prof ? `lộ: ${['name', 'student_code', 'class_name', 'faculty', 'role'].filter((k) => prof[k]).join(', ')}` : `${r.status}, không lộ`);
  r = await call('GET', '/api/student/profile/3', { token: B });
  const pB = r.data?.data?.user;
  check('TC-I07b', 'IDOR', 'SV B xem hồ sơ SV A theo id', 'GET /student/profile/3 (token B)', 'Chỉ có tên + thống kê, không MSSV/lớp/email', r.status === 200 && pB && !pB.student_code && !pB.class_name && !pB.email, `${r.status} ${short(pB)}`);
  r = await call('GET', '/api/student/profile/SVA001', { token: B });
  check('TC-I07c', 'IDOR', 'SV B dò hồ sơ theo MSSV', 'GET /student/profile/SVA001 (token B)', 'user = null', r.data?.data?.user === null, short(r.data?.data?.user));
  r = await call('GET', '/api/student/profile/3', { token: A });
  check('TC-H02', 'Đúng', 'SV A xem hồ sơ của chính mình', 'GET /student/profile/3 (token A)', 'Đủ MSSV + lớp', r.data?.data?.user?.student_code === 'SVA001' && r.data?.data?.user?.class_name === 'HTTT2311', short(r.data?.data?.user));
  r = await call('GET', '/api/community/user-status/6');
  check('TC-I08', 'IDOR', 'Khách xem trạng thái khóa/cảnh cáo của người khác', 'GET /community/user-status/6', '401 hoặc không lộ lý do', !r.data?.lockReason && !r.data?.warningReason, `${r.status}, lockReason=${r.data?.lockReason}, warningReason=${r.data?.warningReason}`);
  r = await call('GET', '/api/community/user-status/6', { token: B });
  check('TC-I08b', 'IDOR', 'SV B xem trạng thái khóa của người khác', 'GET /community/user-status/6 (token B)', '403', r.status === 403, r.status);
  r = await call('GET', '/api/community/user-status/6', { token: tok(6) });
  check('TC-H03', 'Đúng', 'Chính chủ xem trạng thái khóa của mình', 'GET /community/user-status/6 (token 6)', '200, có lý do khóa', r.status === 200 && r.data?.isLocked === true && !!r.data?.lockReason, `${r.status} lockReason=${r.data?.lockReason}`);
  r = await call('POST', '/api/users/sync', { token: B, body: { userId: 3, name: 'Đổi tên A', studentCode: 'SVB002', className: 'X', cohort: 'K23' } });
  const nameA = (await q(`SELECT name FROM users WHERE id=3`))[0].name;
  check('TC-I09', 'IDOR', 'SV B gửi userId của A khi cập nhật hồ sơ', 'body.userId=3', 'Chỉ sửa hồ sơ B', nameA !== 'Đổi tên A', `tên A = ${nameA}`);

  // ---------------- 4. BIÊN & NGOẠI LỆ ----------------
  r = await call('POST', '/api/timelines', { token: A, body: { title: 'x', timelineDate: '2026-13-45' } });
  check('TC-E02', 'Biên', 'Ngày không hợp lệ', '2026-13-45', '400', r.status === 400, `${r.status} ${short(r.data)}`);
  r = await call('POST', '/api/timelines', { token: A, body: { title: 'x', timelineDate: '2026-12-11', durationMinutes: -50 } });
  check('TC-E03', 'Biên', 'Thời lượng âm', 'durationMinutes=-50', 'Kẹp về 5', r.data?.data?.durationMinutes === 5, r.data?.data?.durationMinutes);
  r = await call('POST', '/api/timelines', { token: A, body: { title: 'T'.repeat(10000), timelineDate: '2026-12-11' } });
  check('TC-E04', 'Biên', 'Tiêu đề 10.000 ký tự', 'title dài', 'Cắt còn ≤ 255', (r.data?.data?.title || '').length <= 255 && r.status === 200, `${r.status}, ${(r.data?.data?.title || '').length}`);
  r = await call('POST', '/api/timelines', { token: A, body: { title: '   ', timelineDate: '2026-12-11' } });
  check('TC-E05', 'Biên', 'Tiêu đề chỉ có khoảng trắng', "'   '", '400', r.status === 400, r.status);
  r = await call('PUT', '/api/timelines/abc', { token: A, body: { title: 'x' } });
  check('TC-E06', 'Biên', 'Id không phải số', 'PUT /timelines/abc', '400', r.status === 400, r.status);
  r = await call('POST', '/api/timelines', { token: A, body: '{"title":', raw: true });
  check('TC-E07', 'Biên', 'JSON hỏng', "'{\"title\":'", '400, không lộ stack', r.status === 400 && !JSON.stringify(r.data).includes('at '), `${r.status} ${short(r.data)}`);
  r = await call('POST', '/api/community/messages', { token: A, body: { content: '' } });
  check('TC-E08', 'Biên', 'Tin nhắn rỗng', "content=''", '400', r.status === 400, r.status);
  r = await call('POST', '/api/community/messages', { token: A, body: { content: 'x'.repeat(20000) } });
  check('TC-E09', 'Biên', 'Tin nhắn quá dài', '20.000 ký tự', '400', r.status === 400, r.status);
  r = await call('POST', '/api/community/messages', { token: A, body: { content: 'hi', imageUrl: 'javascript:alert(1)' } });
  check('TC-E10', 'Bảo mật', 'Ảnh đính kèm dạng javascript:', "imageUrl='javascript:…'", '400', r.status === 400, r.status);
  r = await call('POST', '/api/community/messages', { token: A, body: { content: '<script>alert(1)</script>' } });
  const stored = (await q(`SELECT content FROM community_messages ORDER BY id DESC LIMIT 1`))[0]?.content;
  check('TC-S03', 'Bảo mật', 'XSS trong tin nhắn cộng đồng', '<script>…', 'Lưu dạng văn bản, React tự escape khi hiển thị', r.status === 200 && stored === '<script>alert(1)</script>', `${r.status}; giao diện không dùng dangerouslySetInnerHTML cho chat`);
  r = await call('POST', '/api/community/messages', { token: tok(6), body: { content: 'tôi bị khóa' } });
  check('TC-Z11', 'Phân quyền', 'Tài khoản bị khóa chat gửi tin', 'SV id 6 (is_locked)', '403', r.status === 403, r.status);
  r = await call('POST', '/api/documents', { token: A, body: { id: 'd2', name: 'x' } });
  check('TC-E11', 'Biên', 'Lưu tài liệu thiếu nội dung', 'không content', '400', r.status === 400, r.status);
  r = await call('GET', "/api/timelines?startDate=2026-01-01' OR 1=1--", { token: A });
  check('TC-S04', 'Bảo mật', 'SQL Injection ở tham số ngày', "startDate=…' OR 1=1--", 'Bỏ qua tham số, chỉ trả lịch của A', r.status === 200 && (r.data.data || []).every((x) => x.user_id === undefined || x.user_id === 3), r.status);
  r = await call('GET', "/api/student/profile/1' OR '1'='1");
  check('TC-S05', 'Bảo mật', 'SQL Injection ở userId hồ sơ', "1' OR '1'='1", 'Không trả hồ sơ', !r.data?.data?.user, short(r.data));
  r = await call('POST', '/api/streak/check-in');
  check('TC-E12', 'Phân quyền', 'Điểm danh không token', '—', '401', r.status === 401, r.status);

  // ---------------- 5. BẤM TRÙNG ----------------
  const ci = await Promise.all([1, 2, 3, 4, 5].map(() => call('POST', '/api/streak/check-in', { token: B })));
  const xpB = (await q(`SELECT xp_points FROM users WHERE id=4`))[0].xp_points;
  check('TC-C03', 'Bấm trùng', 'Điểm danh 5 lần trong 1 giây', '5 request song song', 'XP chỉ +10, 1 dòng streak_logs', xpB === 10, `XP=${xpB}, mã: ${ci.map((x) => x.status).join(',')}`);
  const dd = await Promise.all([1, 2, 3].map(() => call('POST', '/api/documents', { token: A, body: { id: 'dupDoc', name: 'D.pdf', content: 'c' } })));
  const nDoc = (await q(`SELECT count(*)::int n FROM user_documents WHERE id='dupDoc'`))[0].n;
  check('TC-C04', 'Bấm trùng', 'Lưu cùng tài liệu 3 lần đồng thời', 'id=dupDoc ×3', '1 bản ghi', nDoc === 1, `${nDoc} bản ghi, mã ${dd.map((x) => x.status).join(',')}`);
  const tt = await Promise.all([1, 2, 3].map(() => call('POST', '/api/timelines', { token: A, body: { title: 'Trùng', timelineDate: '2026-12-20', timeSlot: '19:30 - 20:15' } })));
  const nTl = (await q(`SELECT count(*)::int n FROM learning_timelines WHERE title='Trùng'`))[0].n;
  check('TC-C05', 'Bấm trùng', 'Thêm cùng ca tự học 3 lần đồng thời', 'cùng ngày/giờ/tiêu đề ×3', '1 bản ghi, cả 3 đều 200', nTl === 1 && tt.every((x) => x.status === 200), `${nTl} bản ghi, mã ${tt.map((x) => x.status).join(',')}`);
  const cm = await Promise.all([1, 2, 3, 4, 5, 6].map(() => call('POST', '/api/community/messages', { token: B, body: { content: 'spam' } })));
  const nSpam = (await q(`SELECT count(*)::int n FROM community_messages WHERE content='spam'`))[0].n;
  check('TC-C06', 'Bấm trùng', 'Gửi 6 tin giống nhau trong 1 giây', '6 request song song', 'Tối đa 5 tin lưu, còn lại 429', nSpam <= 5 && nSpam >= 1 && cm.some((x) => x.status === 429), `${nSpam}/6 được lưu, mã ${cm.map((x) => x.status).join(',')}`);

  // ---------------- 6. RÒ RỈ LỖI ----------------
  r = await call('GET', '/api/exams/admin/abc', { token: ADM });
  const leakDb = /invalid input syntax|relation|column|syntax error/i.test(JSON.stringify(r.data));
  check('TC-L03', 'Rò rỉ', 'Lỗi CSDL trả về client', 'GET /exams/admin/abc', 'Thông báo chung, không lộ câu lỗi PostgreSQL', !leakDb, `${r.status} ${short(r.data)}`);
  r = await call('DELETE', '/api/curriculum/subject/abc', { token: ADM });
  const leakDb2 = /invalid input syntax|relation|column|syntax error/i.test(JSON.stringify(r.data));
  check('TC-L04', 'Rò rỉ', 'Lỗi CSDL ở xoá học phần', 'DELETE /curriculum/subject/abc', 'Không lộ câu lỗi PostgreSQL', !leakDb2, `${r.status} ${short(r.data)}`);
  await q(`UPDATE users SET xp_points = 50, student_code = 'SVA001' WHERE id = 3`);
  r = await call('GET', '/api/leaderboard', { token: B });
  const lbTxt = JSON.stringify(r.data);
  const lbLeak = /email|otp|password|SVA001/i.test(lbTxt);
  check('TC-L05', 'Rò rỉ', 'Bảng xếp hạng: SV B xem', 'GET /leaderboard (token B)', 'Không lộ email; MSSV người khác bị che', !lbLeak && /SV\*\*01/.test(lbTxt), lbLeak ? 'CÓ lộ' : `không, ${short(r.data?.leaderboard?.[0])}`);
  r = await call('GET', '/api/leaderboard', { token: A });
  const meRow = (r.data?.leaderboard || []).find((x) => x.is_me);
  check('TC-H04', 'Đúng', 'Bảng xếp hạng: SV A thấy chính mình', 'GET /leaderboard (token A)', 'is_me=true, MSSV đầy đủ', meRow?.student_code === 'SVA001', short(meRow));

  // ---------------- 7. SỬA THỜI KHÓA BIỂU (S1–S6) ----------------
  const ins = async (title, room, teacher, sp, ep) => (await q(
    `INSERT INTO schedules (schedule_scope, faculty_major, cohort, title, schedule_type, specific_date, day_of_week, start_period, end_period, room, teacher_name)
     VALUES ('academic','QA Ngành','2023',$1,'study','2025-09-08',2,$2,$3,$4,$5) RETURNING id`, [title, sp, ep, room, teacher]))[0].id;
  const s1 = await ins('Tin học đại cương', 'C201', 'ThS. A', 1, 3);
  const s2 = await ins('Triết học', 'C301', 'TS. B', 4, 6);
  const body = (o = {}) => ({ specificDate: '2025-09-08', startPeriod: 4, endPeriod: 6, room: 'C301', teacherName: 'TS. B', scheduleType: 'study', ...o });

  r = await call('PUT', `/api/schedules/admin/${s2}`, { token: ADM, body: body({ startPeriod: 7, endPeriod: 9, room: 'B101', scheduleType: 'exam', note: 'Thi giữa kỳ', specificDate: '2025-09-09' }) });
  const row2 = (await q(`SELECT start_period, end_period, room, schedule_type, note, day_of_week FROM schedules WHERE id=$1`, [s2]))[0];
  check('TC-SC01', 'Đúng', 'Admin sửa tiết, phòng, loại lịch, ngày', `PUT /schedules/admin/${s2}`, '200; tiết 7–9, phòng B101, thi, Thứ 3', r.status === 200 && row2.start_period === 7 && row2.end_period === 9 && row2.room === 'B101' && row2.schedule_type === 'exam' && row2.day_of_week === 3, `${r.status} ${short(row2)}`);
  r = await call('PUT', '/api/schedules/admin/999999', { token: ADM, body: body() });
  check('TC-SC02', 'Biên', 'Sửa lịch không tồn tại', 'PUT /schedules/admin/999999', '404', r.status === 404, `${r.status} ${short(r.data)}`);
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: ADM, body: body({ startPeriod: 6, endPeriod: 2, room: 'C201' }) });
  check('TC-SC03', 'Biên', 'Tiết bắt đầu > tiết kết thúc', 'startPeriod=6, endPeriod=2', '400', r.status === 400, `${r.status} ${short(r.data)}`);
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: ADM, body: body({ startPeriod: 0, endPeriod: 13, room: 'C201' }) });
  check('TC-SC04', 'Biên', 'Tiết ngoài khoảng 1–12', 'startPeriod=0, endPeriod=13', '400', r.status === 400, r.status);
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: ADM, body: body({ specificDate: '2025-02-30', room: 'C201' }) });
  check('TC-SC05', 'Biên', 'Ngày không tồn tại', "specificDate='2025-02-30'", '400', r.status === 400, r.status);
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: ADM, body: body({ room: '   ' }) });
  check('TC-SC06', 'Biên', 'Phòng để trống', "room='   '", '400', r.status === 400, r.status);
  // s2 đang ở B101, tiết 7–9, ngày 09/09; dời s1 sang cùng phòng và tiết chồng nhau
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: ADM, body: body({ specificDate: '2025-09-09', startPeriod: 8, endPeriod: 10, room: 'b101', teacherName: 'ThS. A' }) });
  check('TC-SC07', 'Trùng lịch', 'Trùng phòng, tiết chồng nhau', 'B101 tiết 8–10 ngày 09/09', '409, nêu tên môn bị trùng', r.status === 409 && /Phòng/.test(r.data?.message || ''), `${r.status} ${short(r.data)}`);
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: ADM, body: body({ specificDate: '2025-09-09', startPeriod: 9, endPeriod: 9, room: 'C999', teacherName: 'ts. b' }) });
  check('TC-SC08', 'Trùng lịch', 'Trùng giảng viên, tiết chồng nhau', 'TS. B tiết 9 ngày 09/09', '409, nêu tên giảng viên', r.status === 409 && /Giảng viên/.test(r.data?.message || ''), `${r.status} ${short(r.data)}`);
  r = await call('PUT', `/api/schedules/admin/${s2}`, { token: ADM, body: body({ startPeriod: 7, endPeriod: 9, room: 'B101', specificDate: '2025-09-09' }) });
  check('TC-SC09', 'Đúng', 'Sửa lại chính lịch đó (không tự báo trùng với mình)', `PUT ${s2} giữ phòng/tiết`, '200', r.status === 200, `${r.status} ${short(r.data)}`);
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: ADM, body: body({ specificDate: '2025-09-09', startPeriod: 1, endPeriod: 3, room: 'C201', teacherName: '' }) });
  check('TC-SC10', 'Đúng', 'Giảng viên để trống không bị coi là trùng', "teacherName=''", '200', r.status === 200, `${r.status} ${short(r.data)}`);
  r = await call('PUT', `/api/schedules/admin/${s1}`, { token: A, body: body() });
  check('TC-SC11', 'Phân quyền', 'Sinh viên gọi API sửa thời khóa biểu', `PUT /schedules/admin/${s1} (token SV)`, '403', r.status === 403, r.status);
  r = await call('DELETE', '/api/schedules/admin/999999', { token: ADM });
  check('TC-SC12', 'Biên', 'Xóa lịch không tồn tại', 'DELETE /schedules/admin/999999', '404 kèm thông báo', r.status === 404, `${r.status} ${short(r.data)}`);

  // ---------------- 8. CHỨC NĂNG HOÀN CHỈNH LOGIC (R1–R4) ----------------
  await q(`DELETE FROM exam_test_items; DELETE FROM exam_tests; DELETE FROM questions; DELETE FROM curriculum_plans; DELETE FROM faculty_majors`);
  await q(`INSERT INTO faculty_majors (major_code, major_name, semesters_per_year, is_active, applied_cohort) VALUES ('7480104','QA HTTT',3,true,'K23')`);
  await q(`INSERT INTO curriculum_plans (major_code, major_name, cohort, academic_year, semester_index, semester_name, subject_code, subject_name, credits)
           VALUES ('7480104','QA HTTT','K23','2023-2024',1,'Học kỳ 1','TT050','Tin học đại cương',3),
                  ('7480104','QA HTTT','K23','2023-2024',2,'Học kỳ 2','TT060','Cấu trúc dữ liệu',4)`);

  r = await call('GET', '/api/schedules/available-subjects?major=QA%20HTTT&cohort=Kh%C3%B3a%202023&semesterIndex=1', { token: ADM });
  check('TC-R01', 'Đúng', 'Xếp lịch mới: lấy môn của Khung CTĐT theo kỳ', 'ngành QA HTTT, Khóa 2023, kỳ 1', '200, đúng 1 môn TT050', r.status === 200 && r.data?.data?.length === 1 && r.data.data[0].subject_code === 'TT050', `${r.status} ${short(r.data?.data)}`);
  r = await call('GET', '/api/schedules/available-subjects?major=QA%20HTTT&semesterIndex=1', { token: A });
  check('TC-R02', 'Phân quyền', 'Sinh viên gọi API môn học xếp lịch', 'token SV', '403', r.status === 403, r.status);
  r = await call('GET', '/api/schedules/available-subjects?major=QA%20HTTT', { token: ADM });
  check('TC-R03', 'Biên', 'Thiếu học kỳ', 'không có semesterIndex', '400', r.status === 400, r.status);

  const XLSX = require('xlsx');
  const uploadTkb = async (rows, extra = {}, token = ADM) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'TKB');
    const fd = new FormData();
    fd.append('file', new Blob([XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })]), 'tkb.xlsx');
    const fields = { targetMajor: 'QA HTTT', targetCohort: 'Khóa 2023', targetClass: 'all', ...extra };
    Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
    const res = await fetch(`http://127.0.0.1:${PORT}/api/schedules/admin/upload-excel`, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const HEAD = ['Mã HP', 'Tên HP', 'Ngày', 'Tiết BD', 'Tiết KT', 'Phòng', 'Giảng viên', 'Loại'];
  const countQa = async () => (await q(`SELECT count(*)::int n FROM schedules WHERE faculty_major='QA HTTT'`))[0].n;

  r = await uploadTkb([HEAD,
    ['TT050', 'Tin hoc', '08/09/2025', 1, 3, 'C201', 'ThS. A', 'Lý thuyết'],
    ['XX999', 'Môn ngoài khung', '09/09/2025', 4, 6, 'C202', '', 'Thi'],
    ['TT050', 'Tin hoc', '10/09/2025', 6, 2, 'C201', 'ThS. A', ''],
    ['TT050', 'Tin hoc', '11/09/2025', 1, 3, '', 'ThS. A', ''],
  ]);
  const imported = await q(`SELECT subject_code, title, curriculum_plan_id, schedule_type, day_of_week FROM schedules WHERE faculty_major='QA HTTT' ORDER BY specific_date`);
  check('TC-R04', 'Đúng', 'Nhập Excel TKB: 2 dòng đúng, 2 dòng sai', '4 dòng (1 tiết 6–2, 1 thiếu phòng)', '200; nạp 2, bỏ qua 2 kèm số dòng; môn trong khung lấy tên chuẩn', r.status === 200 && r.data?.imported === 2 && r.data?.skipped?.length === 2 && imported[0]?.title === 'Tin học đại cương' && imported[0]?.curriculum_plan_id && imported[1]?.schedule_type === 'exam', `${r.status} ${short(r.data)} | ${short(imported)}`);
  r = await call('GET', '/api/schedules/available-subjects?major=QA%20HTTT&cohort=K23&semesterIndex=1', { token: ADM });
  check('TC-R05', 'Đúng', 'Môn đã nhập TKB được đánh dấu đã xếp', 'available-subjects kỳ 1', 'is_scheduled = true', r.data?.data?.[0]?.is_scheduled === true, short(r.data?.data?.[0]));
  r = await uploadTkb([HEAD, ['TT050', 'Tin hoc', '15/09/2025', 1, 3, 'C301', 'ThS. A', '']]);
  check('TC-R06', 'Biên', 'Nhập lại khi đã có dữ liệu', 'không gửi isOverwrite', '409 yêu cầu xác nhận, dữ liệu cũ giữ nguyên', r.status === 409 && r.data?.requireConfirmation === true && (await countQa()) === 2, `${r.status} còn ${await countQa()} tiết`);
  r = await uploadTkb([HEAD, ['TT050', 'Tin hoc', '15/09/2025', 1, 3, 'C301', 'ThS. A', ''], ['ZZ1', 'Môn ngoài khung', '16/09/2025', 1, 2, 'C1', 'X', '']], { isOverwrite: 'true' });
  const afterOverwrite = await countQa();
  check('TC-R07', 'Đúng', 'Ghi đè TKB', 'isOverwrite=true, 2 dòng', '200, còn đúng 2 tiết mới', r.status === 200 && afterOverwrite === 2, `${r.status} còn ${afterOverwrite}`);
  const BAD = ['Mã HP', 'Tên HP', 'Ngày', 'Tiết BD', 'Tiết KT', 'Phòng', 'Giảng viên', 'Số TC'];
  r = await uploadTkb([BAD, ['NEW1', 'Môn A', '20/09/2025', 1, 2, 'C1', 'X', 3], ['NEW2', 'Môn B', '21/09/2025', 1, 2, 'C2', 'Y', '99999999999']], { isOverwrite: 'true' });
  const afterFail = await countQa();
  check('TC-R08', 'Bấm trùng', 'Ghi đè lỗi giữa chừng (số TC tràn kiểu int)', 'dòng 2 có Số TC = 99999999999', 'Lỗi, dữ liệu cũ còn nguyên (rollback)', r.status >= 400 && afterFail === 2, `${r.status} còn ${afterFail} tiết`);
  r = await uploadTkb([['A', 'B'], ['1', '2']]);
  check('TC-R09', 'Biên', 'File không có dòng tiêu đề', "cột 'A','B'", '400', r.status === 400, `${r.status} ${short(r.data)}`);
  r = await uploadTkb([HEAD, ['TT050', 'x', '08/09/2025', 1, 3, 'C201', '', '']], {}, A);
  check('TC-R10', 'Phân quyền', 'Sinh viên nhập Excel TKB', 'token SV', '403', r.status === 403, r.status);

  const qid = (await q(`INSERT INTO questions (subject, question, options, answer) VALUES ('QA', '1+1=?', '["1","2","3","4"]', 'B') RETURNING id`))[0].id;
  const exOn = (await q(`INSERT INTO exam_tests (title, subject_name, is_published) VALUES ('Đề mở', 'QA', true) RETURNING id`))[0].id;
  const exOff = (await q(`INSERT INTO exam_tests (title, subject_name, is_published) VALUES ('Đề ẩn', 'QA', false) RETURNING id`))[0].id;
  await q(`INSERT INTO exam_test_items (exam_id, question_id, order_index) VALUES ($1,$3,1), ($2,$3,1)`, [exOn, exOff, qid]);
  r = await call('GET', `/api/exams/exam_${exOn}`, { token: A });
  check('TC-R11', 'Đúng', 'Sinh viên mở bộ câu hỏi đã xuất bản', `GET /exams/exam_${exOn}`, '200 kèm câu hỏi', r.status === 200 && r.data?.data?.questions?.length === 1, `${r.status} ${short(r.data?.data?.title)}`);
  r = await call('GET', `/api/exams/${exOff}`, { token: A });
  check('TC-R12', 'Phân quyền', 'Sinh viên mở đề chưa xuất bản', `GET /exams/${exOff}`, '404', r.status === 404, r.status);
  r = await call('GET', `/api/exams/${exOn}`);
  check('TC-R13', 'Phân quyền', 'Khách mở đề', 'không token', '401', r.status === 401, r.status);
  r = await call('GET', `/api/exams/${exOff}`, { token: ADM });
  check('TC-R14', 'Đúng', 'Admin xem đề chưa xuất bản qua API chung', `GET /exams/${exOff}`, '200', r.status === 200, r.status);

  await q(`UPDATE users SET current_streak = 7, last_active_date = NULL WHERE id = 3`);
  await q(`UPDATE users SET current_streak = 99, last_active_date = NULL WHERE id = 4`);
  // [B2] Lời nhắc chỉ nêu số ngày khi chuỗi còn (hôm qua có học) -> thêm log hôm qua cho cả A và B
  await q(`INSERT INTO streak_logs (user_id, activity_date, xp_earned) VALUES
    (3, (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1, 10), (4, (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1, 10)
    ON CONFLICT (user_id, activity_date) DO NOTHING`);
  r = await call('GET', '/api/student/notifications?userId=4', { token: A });
  const notiTxt = JSON.stringify(r.data?.data || []);
  check('TC-R15', 'IDOR', 'Thông báo: SV A gửi userId của B', 'GET /student/notifications?userId=4 (token A)', 'Trả dữ liệu của A (streak 7), không phải B (99)', r.status === 200 && /7 ngày/.test(notiTxt) && !/99 ngày/.test(notiTxt), `${r.status} ${notiTxt.slice(0, 120)}`);
  r = await call('GET', '/api/student/notifications?userId=3');
  check('TC-R16', 'Phân quyền', 'Thông báo khi chưa đăng nhập', 'không token', '401', r.status === 401, r.status);

  // ---------------- 9. ẢNH ĐẠI DIỆN (A1–A5) ----------------
  // JPEG 1x1 hợp lệ (dữ liệu giả)
  const JPG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
  const adminAvatarBefore = (await q(`SELECT avatar FROM users WHERE id = 3`))[0].avatar;
  r = await call('PUT', '/api/users/me/avatar', { token: A, body: { image: 'data:image/jpeg;base64,' + JPG } });
  const av = (await q(`SELECT u.avatar_version, u.avatar, a.mime, length(a.data) AS n FROM users u LEFT JOIN user_avatars a ON a.user_id = u.id WHERE u.id = 3`))[0];
  check('TC-AV01', 'Đúng', 'Đổi ảnh đại diện', 'JPEG hợp lệ (token A)', '200; lưu ảnh, có avatarVersion; cột users.avatar (Admin đọc) giữ nguyên', r.status === 200 && !!r.data?.avatarVersion && av.mime === 'image/jpeg' && av.n > 0 && av.avatar === adminAvatarBefore, `${r.status} ${short(av)}`);
  const v1 = r.data?.avatarVersion;
  let img = await fetch(`http://127.0.0.1:${PORT}/api/users/avatar/3?v=${v1}`);
  check('TC-AV02', 'Đúng', 'Tải ảnh đại diện', 'GET /users/avatar/3', '200 image/jpeg, nosniff, cache lâu', img.status === 200 && img.headers.get('content-type') === 'image/jpeg' && img.headers.get('x-content-type-options') === 'nosniff' && /immutable/.test(img.headers.get('cache-control') || ''), `${img.status} ${img.headers.get('content-type')}`);
  r = await call('PUT', '/api/users/me/avatar', { token: A, body: { image: 'data:image/png;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64') } });
  check('TC-AV03', 'Bảo mật', 'Ảnh giả (SVG/HTML đổi đuôi thành PNG)', "data:image/png chứa '<svg onload=…>'", '400', r.status === 400, `${r.status} ${short(r.data)}`);
  r = await call('PUT', '/api/users/me/avatar', { token: A, body: { image: 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(320 * 1024)]).toString('base64') } });
  check('TC-AV04', 'Biên', 'Ảnh quá 300KB', 'JPEG ~320KB', '413', r.status === 413, r.status);
  r = await call('PUT', '/api/users/me/avatar', { token: A, body: { image: 'không phải ảnh' } });
  check('TC-AV05', 'Biên', 'Dữ liệu không phải ảnh', "image='không phải ảnh'", '400', r.status === 400, r.status);
  r = await call('PUT', '/api/users/me/avatar', { body: { image: 'data:image/jpeg;base64,' + JPG } });
  check('TC-AV06', 'Phân quyền', 'Đổi ảnh khi chưa đăng nhập', 'không token', '401', r.status === 401, r.status);
  r = await call('PUT', '/api/users/me/avatar', { token: B, body: { image: 'data:image/jpeg;base64,' + JPG, userId: 3 } });
  const avA = (await q(`SELECT avatar_version FROM users WHERE id = 3`))[0].avatar_version;
  const avB = (await q(`SELECT avatar_version FROM users WHERE id = 4`))[0].avatar_version;
  check('TC-AV07', 'IDOR', 'SV B gửi userId của A khi đổi ảnh', 'token B, userId=3', 'Chỉ ảnh của B đổi, ảnh A giữ nguyên', String(avA) === String(v1) && !!avB, `A=${avA}, B=${avB}`);
  r = await call('GET', '/api/leaderboard', { token: B });
  const lbA = (r.data?.leaderboard || []).find((x) => x.user_id === 3);
  check('TC-AV08', 'Đúng', 'Bảng xếp hạng trả phiên bản ảnh', 'GET /leaderboard', 'avatarVersion của A khớp', lbA && String(lbA.avatarVersion) === String(v1), short(lbA));
  r = await call('GET', '/api/admin/users', { token: ADM });
  const admTxt = JSON.stringify(r.data);
  check('TC-AV09', 'Đúng', 'Trang Admin không nhận ảnh tự tải lên', 'GET /admin/users', 'Không có đường dẫn /users/avatar/', r.status === 200 && !/users\/avatar\//.test(admTxt), r.status);
  r = await call('DELETE', '/api/users/me/avatar', { token: A });
  img = await fetch(`http://127.0.0.1:${PORT}/api/users/avatar/3?v=${v1}`);
  const avAfter = (await q(`SELECT avatar_version FROM users WHERE id = 3`))[0].avatar_version;
  check('TC-AV10', 'Đúng', 'Dùng lại ảnh mặc định', 'DELETE /users/me/avatar', '200; ảnh bị xóa (404), avatarVersion = null', r.status === 200 && img.status === 404 && avAfter === null, `${r.status} img=${img.status} v=${avAfter}`);

  // ---------------- 10. GIỮ PHIÊN ĐĂNG NHẬP (S-1, S-2) ----------------
  const sec = Math.floor(Date.now() / 1000);
  const tokExp = (id, role, secondsLeft) => jwt.sign({ id, role, exp: sec + secondsLeft }, process.env.JWT_SECRET);
  r = await call('GET', '/api/timelines', { token: tokExp(3, 'student', 2 * 86400) });
  const renewed = r.headers.get('x-renewed-token');
  const dec = renewed ? jwt.verify(renewed, process.env.JWT_SECRET) : null;
  check('TC-SS01', 'Đúng', 'Phiên còn 2 ngày được gia hạn', 'token SV còn 2 ngày, GET /timelines', '200 + X-Renewed-Token hạn ~30 ngày, đúng id/role', r.status === 200 && dec && dec.id === 3 && dec.role === 'student' && dec.exp - sec > 29 * 86400, `${r.status} exp còn ${dec ? Math.round((dec.exp - sec) / 86400) : '-'} ngày`);
  r = await call('GET', '/api/timelines', { token: tokExp(3, 'student', 20 * 86400) });
  check('TC-SS02', 'Biên', 'Phiên còn 20 ngày không cấp token mới', 'token SV còn 20 ngày', 'Không có X-Renewed-Token', r.status === 200 && !r.headers.get('x-renewed-token'), r.status);
  r = await call('GET', '/api/timelines', { token: tokExp(2, 'teacher', 3600) });
  check('TC-SS03', 'Phân quyền', 'Token giảng viên sắp hết hạn không được gia hạn ở cổng sinh viên', 'token GV còn 1 giờ', 'Không có X-Renewed-Token', !r.headers.get('x-renewed-token'), r.status);
  r = await call('GET', '/api/timelines', { token: tokExp(3, 'admin_fake', 3600) });
  check('TC-SS04', 'Phân quyền', 'Token sửa role không được gia hạn', "role='admin_fake' (ký đúng khóa)", 'Không có X-Renewed-Token', !r.headers.get('x-renewed-token'), r.status);
  r = await call('GET', '/api/timelines', { token: tokExp(3, 'student', -60) });
  check('TC-SS05', 'Đúng', 'Token đã hết hạn', 'exp đã qua 1 phút', '401, code SESSION_EXPIRED', r.status === 401 && r.data?.code === 'SESSION_EXPIRED', `${r.status} ${short(r.data)}`);
  r = await call('GET', '/api/timelines', { token: tok(9999) });
  check('TC-SS06', 'Đúng', 'Tài khoản đã bị xóa', 'token id 9999', '401, code SESSION_EXPIRED', r.status === 401 && r.data?.code === 'SESSION_EXPIRED', `${r.status} ${short(r.data)}`);
  r = await call('GET', '/api/admin/stats', { token: A });
  check('TC-SS07', 'Phân quyền', 'Không có quyền vẫn là 403 (không bị hiểu nhầm là hết phiên)', 'token SV gọi API admin', '403', r.status === 403, r.status);

  // ---------------- 11. CHUÔNG THÔNG BÁO (B2–B4) ----------------
  // SV mới: users.last_active_date mặc định = hôm nay nhưng CHƯA có streak_logs -> phải được nhắc
  const nu = await q(`INSERT INTO users (email,name,role,is_active) VALUES
    ('n1@student.ctuet.edu.vn','QA Noti New','student',true),
    ('n2@student.ctuet.edu.vn','QA Noti Keep','student',true),
    ('n3@student.ctuet.edu.vn','QA Noti Done','student',true) RETURNING id`);
  const [N1, N2, N3] = nu.map((x) => x.id);
  const VN = `(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
  await q(`UPDATE users SET last_active_date = ${VN} WHERE id = $1`, [N1]);
  await q(`UPDATE users SET current_streak = 4 WHERE id = $1`, [N2]);
  await q(`INSERT INTO streak_logs (user_id, activity_date, xp_earned) VALUES ($1, ${VN} - 1, 10)`, [N2]);
  await q(`UPDATE users SET current_streak = 2 WHERE id = $1`, [N3]);
  await q(`INSERT INTO streak_logs (user_id, activity_date, xp_earned) VALUES ($1, ${VN}, 10)`, [N3]);
  await q(`DELETE FROM admin_library_resources WHERE title LIKE 'QA-NOTI%'`);
  await q(`INSERT INTO admin_library_resources (faculty_majors, subject_name, resource_type, title, is_published, created_at) VALUES
    ('{HTTT}','Toán QA','doc','QA-NOTI mới',true,NOW() - INTERVAL '2 days'),
    ('{HTTT}','Toán QA','doc','QA-NOTI cũ',true,NOW() - INTERVAL '40 days'),
    ('{HTTT}','Toán QA','doc','QA-NOTI ẩn',false,NOW())`);

  const notiOf = async (id) => (await call('GET', '/api/student/notifications', { token: tok(id) })).data?.data || [];
  const streakOf = (list) => list.find((x) => x.type === 'streak') || {};
  let nl = await notiOf(N1);
  check('TC-NT01', 'Đúng', 'SV mới chưa học hôm nay', 'last_active_date = hôm nay, không có streak_logs', 'Nhắc giữ chuỗi (chưa đọc), không báo "đã hoàn thành"', streakOf(nl).isRead === false && /noti_streak_alert_/.test(streakOf(nl).id), short(streakOf(nl)));
  check('TC-NT02', 'Đúng', 'Số XP trong lời nhắc khớp XP thật', 'mô tả thông báo', 'Có "+10 XP", không có "+20"', /\+10 XP/.test(streakOf(nl).desc || '') && !/\+20/.test(streakOf(nl).desc || ''), streakOf(nl).desc);
  nl = await notiOf(N2);
  check('TC-NT03', 'Đúng', 'Hôm qua có học, hôm nay chưa', 'streak 4, log hôm qua', 'Cảnh báo chuỗi 4 ngày sẽ mất', streakOf(nl).isRead === false && /4 ngày sẽ mất/.test(streakOf(nl).desc || ''), streakOf(nl).desc);
  nl = await notiOf(N3);
  check('TC-NT04', 'Đúng', 'Đã học hôm nay', 'log hôm nay (giờ VN)', 'Thông báo "Đã giữ chuỗi", đã đọc, mở tab streak', streakOf(nl).isRead === true && streakOf(nl).targetTab === 'streak', short(streakOf(nl)));
  const libs = nl.filter((x) => x.type === 'library').map((x) => x.desc).join(' | ');
  check('TC-NT05', 'Đúng', 'Học liệu: chỉ bài đăng trong 14 ngày và đã công khai', 'mới 2 ngày, cũ 40 ngày, chưa công khai', 'Chỉ có "QA-NOTI mới"', /QA-NOTI mới/.test(libs) && !/QA-NOTI cũ/.test(libs) && !/QA-NOTI ẩn/.test(libs), libs);
  check('TC-NT06', 'Đúng', 'Thông báo học liệu mở kho học liệu', 'targetTab', "'library' (app mở LibraryModal)", nl.filter((x) => x.type === 'library').every((x) => x.targetTab === 'library'), short(nl.map((x) => x.targetTab)));
  r = await call('GET', '/api/student/notifications');
  check('TC-NT07', 'Phân quyền', 'Xem thông báo khi chưa đăng nhập', 'không token', '401', r.status === 401, r.status);

  // ---------------- 12. NGÂN HÀNG CÂU HỎI THEO ĐOẠN (Q1, Q2) ----------------
  // AI giả: đếm số lần gọi và số đoạn được yêu cầu; mỗi đoạn thêm 1 mục sai cấu trúc để thử bước kiểm tra
  const gem = require(path.join(SERVER, 'utils', 'gemini'));
  const realGen = gem.generateContentWithFallback;
  const ai = { calls: 0, blocks: [], fail: false };
  gem.__fake = true;
  gem.generateContentWithFallback = async (prompt) => {
    ai.calls += 1;
    if (ai.fail) throw new Error('AI giả: lỗi');
    const isFlash = /thẻ ghi nhớ/.test(prompt);
    const items = [];
    const re = /<doan id="(d\d+)" so_cau="(\d+)">\n([\s\S]*?)\n<\/doan>/g;
    let m;
    while ((m = re.exec(prompt))) {
      ai.blocks.push(m[3]);
      const tag = m[3].slice(0, 40).replace(/\s+/g, ' ');
      for (let i = 0; i < Number(m[2]); i++) {
        const uid = `${ai.calls}-${m[1]}-${i}-${Math.random().toString(36).slice(2, 7)}`;
        items.push(isFlash
          ? { doan: m[1], front: `Thuật ngữ ${uid}`, back: `Giải thích ${tag}` }
          : { doan: m[1], question: `Câu hỏi ${uid} về: ${tag}?`, options: ['A. Một', 'B. Hai', 'C. Ba', 'D. Bốn'], answer: 'B', explain: 'Vì B' });
      }
      items.push({ doan: m[1], question: 'Câu lỗi thiếu đáp án?', options: ['A. x', 'B. y', 'C. z'], answer: 'E' });
    }
    return JSON.stringify({ items });
  };

  const para = (ch, i) => `Nội dung chương ${ch} đoạn ${i}. ` + 'Cơ sở dữ liệu quan hệ gồm các bảng, khóa chính và khóa ngoại liên kết dữ liệu với nhau theo mô hình thực thể. '.repeat(3 + (i % 3));
  const chap = (n) => `Chương ${n}. Tiêu đề chương ${n}\n\n` + Array.from({ length: 12 }, (_, i) => para(n, i)).join('\n\n');
  const DOC_A = [1, 2, 3, 4, 5].map(chap).join('\n\n');
  const DOC_A_VARIANT = DOC_A.replace(/ /g, '  ').normalize('NFD') + '\n\nTrang 3';
  const DOC_B = [1, 2, '2b', 3, 4].map(chap).join('\n\n'); // thêm chương 2b, bỏ chương 5
  const QA_SUBJ = 'QA Môn Riêng';
  const fromDoc = (token, body) => call('POST', '/api/questions/from-document', { token, body: { kind: 'quiz', difficulty: 'Căn bản', count: 5, subject: QA_SUBJ, ...body } });

  await q(`DELETE FROM questions WHERE subject LIKE 'QA %'`);
  await q(`DELETE FROM doc_index WHERE doc_key LIKE 'content:%' OR doc_key LIKE 'lib:%' OR doc_key LIKE 'user:%'`);
  const qaUsers = await q(`INSERT INTO users (email,name,role,is_active,faculty) VALUES
    ('qb1@student.ctuet.edu.vn','QA QB 1','student',true,'QA Khoa'),
    ('qb2@student.ctuet.edu.vn','QA QB 2','student',true,'QA Khoa'),
    ('qb3@student.ctuet.edu.vn','QA QB 3','student',true,'QA Khoa') RETURNING id`);
  const [U1, U2, U3] = qaUsers.map((x) => x.id);
  const T1 = tok(U1), T2 = tok(U2), T3 = tok(U3);

  ai.calls = 0;
  r = await fromDoc(T1, { content: DOC_A });
  const firstIds = (r.data?.data || []).map((x) => x.id);
  check('TC-QB01', 'Đúng', 'Tài liệu mới: sinh câu bằng AI và lưu vào ngân hàng', 'SV1 gửi tài liệu A, 5 câu', '200, đủ 5 câu có id, có gọi AI', r.status === 200 && firstIds.length === 5 && firstIds.every(Boolean) && r.data.stats.aiCalls >= 1, `${r.status} ${short(r.data?.stats)}`);
  const okShape = (r.data?.data || []).every((x) => x.options.length === 4 && 'ABCD'.includes(x.answer));
  const bad = await q(`SELECT COUNT(*)::int n FROM questions WHERE subject = $1 AND (answer NOT IN ('A','B','C','D') OR jsonb_array_length(options) <> 4)`, [QA_SUBJ]);
  check('TC-QB02', 'Biên', 'Kết quả AI sai cấu trúc bị loại', 'AI giả trả thêm câu 3 đáp án, đáp án "E"', 'Không lưu câu sai cấu trúc', okShape && bad[0].n === 0, `sai cấu trúc trong CSDL: ${bad[0].n}`);

  ai.calls = 0;
  r = await fromDoc(T2, { content: DOC_A_VARIANT });
  check('TC-QB03', 'Đúng', 'Người khác có tài liệu giống (khác khoảng trắng, mã dấu, số trang)', 'SV2 gửi bản biến thể của A', '200, 5 câu, KHÔNG gọi AI', r.status === 200 && (r.data?.data || []).length === 5 && ai.calls === 0, `${r.status} AI=${ai.calls} ${short(r.data?.stats)}`);

  // Câu đã làm không lặp lại khi còn câu khác
  await call('POST', '/api/exams/attempt', { token: T1, body: { answers: firstIds.map((id) => ({ questionId: id, subject: QA_SUBJ, isCorrect: true, selected: 'B' })) } });
  r = await fromDoc(T1, { content: DOC_A });
  const again = (r.data?.data || []).map((x) => x.id);
  check('TC-QB04', 'Đúng', 'Không lặp lại câu đã làm', 'SV1 đã làm 5 câu, xin 5 câu nữa', 'Không trùng câu đã làm', again.length === 5 && again.every((id) => !firstIds.includes(id)), `trùng: ${again.filter((id) => firstIds.includes(id)).length}`);

  // Hai người cùng gửi một tài liệu mới cùng lúc: chỉ 1 lượt gọi AI
  ai.calls = 0;
  const DOC_C = [7, 8, 9].map(chap).join('\n\n');
  const par = await Promise.all([fromDoc(T2, { content: DOC_C, count: 3 }), fromDoc(T3, { content: DOC_C, count: 3 })]);
  check('TC-QB05', 'Bấm trùng', 'Hai người cùng gửi tài liệu mới cùng lúc', '2 yêu cầu song song, tài liệu C', 'Cả hai có câu, chỉ 1 lượt gọi AI', par.every((x) => x.status === 200 && x.data.data.length === 3) && ai.calls === 1, `AI=${ai.calls}, mã: ${par.map((x) => x.status).join(',')}`);

  r = await fromDoc(T2, { content: DOC_A, kind: 'flashcard', count: 3 });
  check('TC-QB06', 'Đúng', 'Thẻ ghi nhớ từ tài liệu', 'kind=flashcard', '200, 3 thẻ có mặt trước/sau', r.status === 200 && (r.data?.data || []).length === 3 && r.data.data.every((x) => x.front && x.back), `${r.status} ${short(r.data?.data?.[0])}`);

  r = await call('POST', '/api/questions/from-document', { body: { kind: 'quiz', content: DOC_A } });
  check('TC-QB07', 'Phân quyền', 'Tạo câu khi chưa đăng nhập', 'không token', '401', r.status === 401, r.status);
  await q(`INSERT INTO user_documents (id, user_id, name, content, subject) VALUES ('qa_doc_u1', $1, 'Tài liệu SV1', $2, $3)`, [U1, DOC_A, QA_SUBJ]);
  r = await fromDoc(T2, { docId: 'qa_doc_u1' });
  check('TC-QB08', 'IDOR', 'Dùng tài liệu của người khác', 'SV2 gửi docId của SV1', '404', r.status === 404, r.status);
  r = await fromDoc(T1, { docId: 'qa_doc_u1' });
  check('TC-QB09', 'Đúng', 'Tạo câu từ tài liệu đã lưu của chính mình', 'SV1 gửi docId của mình', '200 và dùng lại câu sẵn có', r.status === 200 && r.data.data.length === 5, `${r.status} ${short(r.data?.stats)}`);
  r = await fromDoc(T1, { content: DOC_A, kind: 'essay' });
  check('TC-QB10', 'Biên', 'Loại bài không hợp lệ', "kind='essay'", '400', r.status === 400, r.status);

  r = await call('GET', `/api/ai/bank-questions?subject=${encodeURIComponent(QA_SUBJ)}&count=20`);
  check('TC-QB11', 'Bảo mật', 'Câu từ tài liệu RIÊNG không lọt vào ngân hàng chung theo môn', `GET /ai/bank-questions?subject=${QA_SUBJ}`, '0 câu', r.status === 200 && r.data.totalFound === 0, `${r.status} tìm thấy ${r.data?.totalFound}`);

  // Câu "nghi sai đáp án": >= 20 lượt, < 10% đúng -> ngừng phát
  const victim = again[0];
  await call('POST', '/api/exams/attempt', { token: T3, body: { answers: Array.from({ length: 20 }, () => ({ questionId: victim, subject: QA_SUBJ, isCorrect: false, selected: 'A' })) } });
  await new Promise((res) => setTimeout(res, 200));
  const st = await q(`SELECT status FROM questions WHERE id = $1`, [victim]);
  check('TC-QB12', 'Đúng', 'Câu gần như không ai làm đúng bị ngừng phát', '20 lượt sai cho 1 câu', "status = 'suspect'", st[0]?.status === 'suspect', st[0]?.status);

  // ---- Q2: học liệu admin, thay tài liệu A bằng B ----
  const lib = await q(`INSERT INTO admin_library_resources (faculty_majors, subject_name, resource_type, title, is_published)
                       VALUES ('{QA}', 'QA Môn Công Khai', 'doc', 'QA Giáo trình', true) RETURNING id`);
  const LIB = lib[0].id;
  const putLib = async (text, name, { id = LIB, pregenerate = true } = {}) => {
    const fd = new FormData();
    fd.append('title', 'QA Giáo trình'); fd.append('subject', 'QA Môn Công Khai'); fd.append('facultyMajors', JSON.stringify(['QA']));
    fd.append('year', '1'); fd.append('semester', '1'); fd.append('isPublished', 'true'); fd.append('subCategory', 'lecture_slide');
    fd.append('file', new Blob([text], { type: 'text/plain' }), name);
    if (pregenerate) fd.append('pregenerate', 'true');
    const res = await fetch(`http://127.0.0.1:${PORT}/api/library/${id}`, { method: 'PUT', headers: { Authorization: 'Bearer ' + ADM }, body: fd });
    return { status: res.status, data: await res.json() };
  };
  const waitFor = async (fn, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise((res) => setTimeout(res, 100)); } return false; };
  const libChunks = async () => (await q(`SELECT chunk_hash FROM doc_chunks WHERE doc_key = $1`, [`lib:${LIB}`])).map((x) => x.chunk_hash.trim());

  ai.calls = 0;
  r = await putLib(DOC_A, 'giaotrinh-A.txt');
  const chunksA = await libChunks();
  const pregen = await waitFor(async () => (await q(`SELECT COUNT(DISTINCT chunk_hash)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[]) AND kind='quiz'`, [chunksA]))[0].n === chunksA.length);
  check('TC-QB13', 'Đúng', 'Admin tải giáo trình (chọn sinh sẵn): tách đoạn và sinh sẵn câu cho mọi đoạn', 'PUT /library/:id với file A.txt, pregenerate=true', 'Đã tách đoạn; mọi đoạn đều có câu', r.status === 200 && r.data.questionBank?.indexed && chunksA.length > 1 && pregen, `${r.status} ${short(r.data?.questionBank)} sinh sẵn đủ: ${pregen}`);

  ai.calls = 0;
  r = await call('POST', '/api/questions/from-document', { token: T2, body: { kind: 'quiz', difficulty: 'Căn bản', count: 10, libraryId: LIB } });
  check('TC-QB14', 'Đúng', 'SV làm bài từ học liệu đã sinh sẵn', 'libraryId, 10 câu', '200, 10 câu, không gọi AI', r.status === 200 && r.data.data.length === 10 && ai.calls === 0, `${r.status} AI=${ai.calls}`);
  r = await call('GET', `/api/ai/bank-questions?subject=${encodeURIComponent('QA Môn Công Khai')}&count=5`);
  check('TC-QB15', 'Đúng', 'Câu từ học liệu công khai được dùng cho bài theo môn', 'GET /ai/bank-questions', '> 0 câu', r.status === 200 && r.data.totalFound > 0, `tìm thấy ${r.data?.totalFound}`);

  const qBefore = await q(`SELECT COUNT(*)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[])`, [chunksA]);
  ai.calls = 0; ai.blocks = [];
  r = await putLib(DOC_B, 'giaotrinh-B.txt');
  const chunksB = await libChunks();
  const removed = chunksA.filter((h) => !chunksB.includes(h));
  const addedB = chunksB.filter((h) => !chunksA.includes(h));
  await waitFor(async () => (await q(`SELECT COUNT(DISTINCT chunk_hash)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[]) AND kind='quiz'`, [addedB]))[0].n === addedB.length);
  const onlyNew = ai.blocks.length > 0 && ai.blocks.every((b) => /chương 2b|chương 4|chương 2 /i.test(b));
  check('TC-QB16', 'Đúng', 'Thay A bằng B: giữ câu đoạn không đổi, chỉ sinh câu cho đoạn mới', 'B = A thêm chương 2b, bỏ chương 5', 'kept > 0, added > 0, removed > 0; AI chỉ nhận đoạn mới', r.data.questionBank?.kept > 0 && addedB.length > 0 && removed.length > 0 && ai.blocks.length === addedB.length && onlyNew, `${short(r.data?.questionBank)} AI nhận ${ai.blocks.length} đoạn`);
  const qAfter = await q(`SELECT COUNT(*)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[])`, [chunksA]);
  check('TC-QB17', 'Đúng', 'Đổi tài liệu không xóa câu cũ', 'đếm câu của các đoạn của A', 'Không giảm', qAfter[0].n >= qBefore[0].n, `${qBefore[0].n} → ${qAfter[0].n}`);

  r = await call('POST', '/api/questions/from-document', { token: T3, body: { kind: 'quiz', difficulty: 'Căn bản', count: 20, libraryId: LIB } });
  const servedChunks = (await q(`SELECT DISTINCT chunk_hash FROM questions WHERE id = ANY($1::int[])`, [(r.data?.data || []).map((x) => x.id)])).map((x) => x.chunk_hash.trim());
  check('TC-QB18', 'Đúng', 'Học liệu B không còn phát câu của đoạn đã bỏ', 'libraryId sau khi thay bằng B, 20 câu', 'Mọi câu thuộc đoạn của B', r.status === 200 && servedChunks.length > 0 && servedChunks.every((h) => chunksB.includes(h)) && servedChunks.every((h) => !removed.includes(h)), `${r.status} đoạn ngoài B: ${servedChunks.filter((h) => !chunksB.includes(h)).length}`);

  ai.calls = 0;
  r = await fromDoc(T3, { content: DOC_A, count: 20 });
  check('TC-QB19', 'Đúng', 'Người còn giữ bản A vẫn dùng được câu của chương 5', 'SV3 gửi nội dung A (có chương 5)', '200, không gọi AI', r.status === 200 && r.data.data.length === 20 && ai.calls === 0, `${r.status} AI=${ai.calls}`);

  r = await call('DELETE', `/api/library/${LIB}`, { token: ADM });
  const leftIdx = await q(`SELECT COUNT(*)::int n FROM doc_index WHERE doc_key = $1`, [`lib:${LIB}`]);
  r = await call('GET', `/api/ai/bank-questions?subject=${encodeURIComponent('QA Môn Công Khai')}&count=5`);
  check('TC-QB20', 'Đúng', 'Xóa học liệu: gỡ liên kết đoạn, câu không còn vào bài theo môn', 'DELETE /library/:id', 'doc_index bị xóa, ngân hàng theo môn 0 câu', leftIdx[0].n === 0 && r.data.totalFound === 0, `doc_index=${leftIdx[0].n}, theo môn=${r.data?.totalFound}`);

  // ---- QB1, QB2: đổi giáo trình tốn ít token ----
  // Văn bản giả có từ ngữ khác nhau theo từng đoạn (không lặp câu) để đo độ giống cho đúng
  const VOCAB = 'hàm số giới hạn đạo hàm tích phân chuỗi liên tục cực trị tiệm cận khảo sát biến thiên nguyên hàm vi phân hội tụ phân kỳ định lý chứng minh ví dụ bài tập điều kiện cần đủ miền xác định đồ thị điểm uốn khoảng đơn điệu tham số phương trình bất đẳng thức dãy số công thức khai triển xấp xỉ sai số'.split(' ');
  const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const prose = (seed, nPara = 18) => {
    const rnd = rng(seed);
    return Array.from({ length: nPara }, (_, i) => `Mục ${seed}.${i}. ` + Array.from({ length: 70 }, () => VOCAB[Math.floor(rnd() * VOCAB.length)]).join(' ') + '.').join('\n\n');
  };
  const newLib = async (title) => (await q(`INSERT INTO admin_library_resources (faculty_majors, subject_name, resource_type, title, is_published)
                       VALUES ('{QA}', 'QA Môn Công Khai', 'doc', $1, true) RETURNING id`, [title]))[0].id;
  const chunksOf = async (id) => (await q(`SELECT chunk_hash FROM doc_chunks WHERE doc_key = $1`, [`lib:${id}`])).map((x) => x.chunk_hash.trim());
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  // QB2: mặc định không sinh sẵn
  const L2 = await newLib('QA Giải tích 1 - thầy A');
  const GT_A = prose(101);
  ai.calls = 0;
  r = await putLib(GT_A, 'giaitich-A.txt', { id: L2, pregenerate: false });
  await sleep(600);
  const chunksGA = await chunksOf(L2);
  const preCount = (await q(`SELECT COUNT(*)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[])`, [chunksGA]))[0].n;
  check('TC-QB22', 'Đúng', 'Tải giáo trình KHÔNG chọn sinh sẵn: không tốn token lúc tải', 'PUT không có pregenerate', 'Tách đoạn xong, 0 lượt gọi AI, chưa có câu', r.status === 200 && r.data.questionBank?.indexed && r.data.questionBank.pregenerate === false && chunksGA.length > 1 && ai.calls === 0 && preCount === 0, `${short(r.data?.questionBank)} AI=${ai.calls} câu=${preCount}`);
  ai.calls = 0;
  r = await call('POST', '/api/questions/from-document', { token: T1, body: { kind: 'quiz', difficulty: 'Căn bản', count: 5, libraryId: L2 } });
  check('TC-QB23', 'Đúng', 'SV học tới thì mới sinh câu (theo nhu cầu)', 'libraryId chưa có câu, 5 câu', '200, 5 câu, có gọi AI', r.status === 200 && r.data.data.length === 5 && ai.calls >= 1, `${r.status} AI=${ai.calls}`);

  // QB1: sửa nhẹ -> chuyển câu cũ sang đoạn mới, không gọi AI
  // Cho mọi đoạn của bản A có câu (giống tình huống SV đã làm nhiều bài)
  r = await call('POST', '/api/questions/from-document', { token: T2, body: { kind: 'quiz', difficulty: 'Căn bản', count: 20, libraryId: L2 } });
  const bankA = await q(`SELECT id, chunk_hash FROM questions WHERE chunk_hash = ANY($1::bpchar[]) AND kind = 'quiz'`, [chunksGA]);
  const wordsA = GT_A.split(' ');
  const GT_A_FIX = wordsA.map((w, i) => (i === 200 ? 'nghiệm' : w)).join(' '); // sửa đúng 1 từ (lỗi chính tả)
  ai.calls = 0;
  r = await putLib(GT_A_FIX, 'giaitich-A-sua.txt', { id: L2, pregenerate: false });
  const chunksFix = await chunksOf(L2);
  const newHashes = chunksFix.filter((h) => !chunksGA.includes(h));
  const carriedRows = await q(`SELECT id, origin, chunk_hash FROM questions WHERE chunk_hash = ANY($1::bpchar[])`, [newHashes]);
  check('TC-QB24', 'Đúng', 'Sửa nhẹ giáo trình (1 từ): câu cũ chuyển sang đoạn mới, không gọi AI', 'PUT bản A sửa 1 từ', 'carried > 0; câu ở đoạn mới là câu cũ (origin carried); 0 lượt AI',
    r.status === 200 && newHashes.length > 0 && r.data.questionBank?.carried?.chunks === newHashes.length && carriedRows.length > 0 && carriedRows.every((x) => x.origin === 'carried' && bankA.some((b) => b.id === x.id)) && ai.calls === 0,
    `${short(r.data?.questionBank)} đoạn mới=${newHashes.length} câu chuyển=${carriedRows.length} AI=${ai.calls}`);
  ai.calls = 0;
  r = await call('POST', '/api/questions/from-document', { token: T3, body: { kind: 'quiz', difficulty: 'Căn bản', count: 10, libraryId: L2 } });
  check('TC-QB25', 'Đúng', 'Sau khi sửa nhẹ, SV làm bài từ giáo trình mà không tốn token', 'libraryId, 10 câu', '200, 10 câu, 0 lượt AI', r.status === 200 && r.data.data.length === 10 && ai.calls === 0, `${r.status} AI=${ai.calls}`);

  // Câu chuyển sang vẫn bị ngừng phát nếu gần như không ai làm đúng
  const cv = carriedRows[0]?.id;
  await call('POST', '/api/exams/attempt', { token: T3, body: { answers: Array.from({ length: 20 }, () => ({ questionId: cv, subject: 'QA Môn Công Khai', isCorrect: false, selected: 'A' })) } });
  await sleep(200);
  const cvSt = cv ? (await q(`SELECT status FROM questions WHERE id = $1`, [cv]))[0]?.status : null;
  check('TC-QB26', 'Đúng', 'Câu được chuyển vẫn chịu cơ chế tự ngừng phát câu sai đáp án', '20 lượt sai cho 1 câu carried', "status = 'suspect'", cvSt === 'suspect', cvSt);

  // Đổi sang giáo trình khác hẳn (thầy B): không chuyển câu nào, đoạn mới sinh khi SV học
  const GT_B = prose(202);
  const beforeB = (await q(`SELECT COUNT(*)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[])`, [chunksFix]))[0].n;
  ai.calls = 0;
  r = await putLib(GT_B, 'giaitich-B.txt', { id: L2, pregenerate: false });
  await sleep(400);
  const chunksGB = await chunksOf(L2);
  const afterB = (await q(`SELECT COUNT(*)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[])`, [chunksFix]))[0].n;
  check('TC-QB27', 'Đúng', 'Đổi sang giáo trình khác hẳn: không gán câu cũ cho nội dung mới', 'PUT giáo trình thầy B', 'carried = 0, kept = 0, câu cũ còn nguyên trong CSDL, 0 lượt AI lúc tải', r.status === 200 && r.data.questionBank?.carried?.chunks === 0 && r.data.questionBank.kept === 0 && afterB === beforeB && ai.calls === 0, `${short(r.data?.questionBank)} câu cũ ${beforeB}→${afterB}`);
  r = await call('POST', '/api/questions/from-document', { token: T1, body: { kind: 'quiz', difficulty: 'Căn bản', count: 10, libraryId: L2 } });
  const servedB = (await q(`SELECT DISTINCT chunk_hash FROM questions WHERE id = ANY($1::int[])`, [(r.data?.data || []).map((x) => x.id)])).map((x) => x.chunk_hash.trim());
  check('TC-QB28', 'Đúng', 'Giáo trình mới chỉ phát câu của chính nó', 'libraryId sau khi đổi sang B', 'Mọi câu thuộc đoạn của B', r.status === 200 && servedB.length > 0 && servedB.every((h) => chunksGB.includes(h)), `${r.status} đoạn ngoài B: ${servedB.filter((h) => !chunksGB.includes(h)).length}`);

  // Đoạn cũ còn được tài liệu khác dùng -> không lấy câu của nó
  const L3 = await newLib('QA Giáo trình dùng chung');
  const GT_C = prose(303);
  await putLib(GT_C, 'C.txt', { id: L3, pregenerate: true });
  const chunksC = await chunksOf(L3);
  await waitFor(async () => (await q(`SELECT COUNT(DISTINCT chunk_hash)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[]) AND kind='quiz'`, [chunksC]))[0].n === chunksC.length);
  await fromDoc(T1, { content: GT_C, count: 3 }); // SV1 vẫn giữ bản C trong máy
  const ownBefore = (await q(`SELECT COUNT(*)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[]) AND status = 'active'`, [chunksC]))[0].n;
  r = await putLib(GT_C.split(' ').map((w, i) => (i === 200 ? 'nghiệm' : w)).join(' '), 'C-sua.txt', { id: L3, pregenerate: false });
  const ownAfter = (await q(`SELECT COUNT(*)::int n FROM questions WHERE chunk_hash = ANY($1::bpchar[]) AND status = 'active'`, [chunksC]))[0].n;
  check('TC-QB29', 'Biên', 'Đoạn cũ còn được tài liệu khác dùng: không chuyển câu đi', 'SV1 giữ bản C, admin sửa nhẹ C', 'carried = 0, câu của bản C không giảm', r.status === 200 && r.data.questionBank?.carried?.chunks === 0 && ownAfter === ownBefore, `${short(r.data?.questionBank)} ${ownBefore}→${ownAfter}`);
  await q(`DELETE FROM admin_library_resources WHERE id = ANY($1::int[])`, [[L2, L3]]);

  // ---- LT1, LT2: lộ trình học (thứ tự đoạn + thang độ khó) ----
  const L4 = await newLib('QA Giáo trình lộ trình');
  await putLib(prose(404, 60), 'lotrinh.txt', { id: L4, pregenerate: false });
  const posOf = new Map((await q(`SELECT chunk_hash, position FROM doc_chunks WHERE doc_key = $1`, [`lib:${L4}`])).map((x) => [x.chunk_hash.trim(), x.position]));
  const orderL4 = [...posOf.entries()].sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const idxOf = async (ids) => (await q(`SELECT id, chunk_hash FROM questions WHERE id = ANY($1::int[])`, [ids])).map((x) => ({ id: x.id, i: orderL4.indexOf(x.chunk_hash.trim()) }));
  const ltUsers = await q(`INSERT INTO users (email,name,role,is_active,faculty) VALUES
    ('lt1@student.ctuet.edu.vn','QA LT 1','student',true,'QA Khoa'),
    ('lt2@student.ctuet.edu.vn','QA LT 2','student',true,'QA Khoa'),
    ('lt3@student.ctuet.edu.vn','QA LT 3','student',true,'QA Khoa'),
    ('lt4@student.ctuet.edu.vn','QA LT 4','student',true,'QA Khoa') RETURNING id`);
  const [TL1, TL2, TL3, TL4] = ltUsers.map((x) => tok(x.id));
  const daily = (token, extra = {}) => call('POST', '/api/questions/from-document', { token, body: { kind: 'quiz', difficulty: 'auto', mode: 'path', count: 5, libraryId: L4, ...extra } });
  const answer = (token, ids, ok) => call('POST', '/api/exams/attempt', { token, body: { answers: ids.map((id) => ({ questionId: id, subject: 'QA Môn Công Khai', isCorrect: ok, selected: ok ? 'B' : 'A' })) } });

  r = await daily(TL1);
  let at = await idxOf((r.data?.data || []).map((x) => x.id));
  check('TC-LT01', 'Đúng', 'SV mới làm bài hằng ngày theo lộ trình', `giáo trình ${orderL4.length} đoạn, chưa làm câu nào`, 'Bậc "Dễ"; 5 câu đều thuộc 2 đoạn đầu',
    r.status === 200 && orderL4.length >= 8 && r.data.difficulty === 'Dễ' && r.data.level?.level === 'Dễ' && at.length === 5 && at.every((x) => x.i <= 1) && r.data.stats?.path?.frontier === 0,
    `${r.status} bậc=${r.data?.difficulty} đoạn=${at.map((x) => x.i).join(',')} ${short(r.data?.stats?.path)}`);
  const firstDay = at;
  // Làm đúng hết các câu của đoạn 1 và 2 (mỗi đoạn >= 3 lượt)
  const bank01 = (await q(`SELECT id FROM questions WHERE chunk_hash = ANY($1::bpchar[]) AND difficulty = 'Dễ' AND kind = 'quiz'`, [orderL4.slice(0, 2)])).map((x) => x.id);
  await answer(TL1, bank01, true);
  r = await daily(TL1);
  at = await idxOf((r.data?.data || []).map((x) => x.id));
  const fwd = at.filter((x) => x.i >= 2);
  check('TC-LT02', 'Đúng', 'Nắm đoạn 1-2 thì học tiếp đoạn 3-4, kèm 1 câu ôn', 'làm đúng mọi câu của 2 đoạn đầu', 'frontier = 2; câu mới ở đoạn 3-4; đúng 1 câu ôn từ đoạn đã nắm; không nhảy chương sau',
    r.status === 200 && r.data.stats?.path?.frontier === 2 && at.length === 5 && fwd.length === 4 && fwd.every((x) => x.i <= 3) && at.filter((x) => x.i < 2).length === 1,
    `${short(r.data?.stats?.path)} đoạn=${at.map((x) => x.i).join(',')}`);

  r = await daily(TL2);
  const w = (await idxOf((r.data?.data || []).map((x) => x.id))).filter((x) => x.i === 0).map((x) => x.id);
  await answer(TL2, [...w, ...w], false);
  r = await daily(TL2);
  at = await idxOf((r.data?.data || []).map((x) => x.id));
  check('TC-LT03', 'Đúng', 'Làm sai đoạn đầu thì chưa được qua chương sau', 'SV2 làm sai các câu đoạn 1', 'frontier vẫn = 0, câu vẫn ở 2 đoạn đầu', r.data?.stats?.path?.frontier === 0 && at.every((x) => x.i <= 1), `${short(r.data?.stats?.path)} đoạn=${at.map((x) => x.i).join(',')}`);

  // Thang độ khó: 15 lượt đúng liên tiếp ở "Dễ" -> lên "Căn bản"
  const deIds = firstDay.map((x) => x.id);
  await answer(TL1, [...deIds, ...deIds, ...deIds], true);
  r = await daily(TL1);
  check('TC-LT04', 'Đúng', 'Làm tốt thì lên bậc', '>= 15 lượt gần nhất ở "Dễ", đúng >= 80%', 'Bậc "Căn bản", câu sinh đúng bậc', r.status === 200 && r.data.difficulty === 'Căn bản' && r.data.data.length === 5, `${r.status} bậc=${r.data?.difficulty} ${short(r.data?.level)}`);
  const cbIds = (r.data?.data || []).map((x) => x.id);
  const cbDiff = (await q(`SELECT DISTINCT difficulty FROM questions WHERE id = ANY($1::int[])`, [cbIds])).map((x) => x.difficulty);
  await answer(TL1, cbIds, false);
  r = await daily(TL1);
  check('TC-LT05', 'Đúng', 'Làm kém ở bậc mới thì xuống lại 1 bậc', '5 lượt sai ở "Căn bản"', 'Bậc "Dễ"', cbDiff.join() === 'Căn bản' && r.data?.difficulty === 'Dễ', `câu bậc ${cbDiff.join()} -> ${r.data?.difficulty} ${short(r.data?.level)}`);

  // Mục tiêu học bổng: không bắt đầu ở "Nâng cao", chỉ lên bậc nhanh hơn (10 lượt)
  r = await daily(TL3, { goal: 'HocBong' });
  const hb = (r.data?.data || []).map((x) => x.id);
  check('TC-LT06', 'Đúng', 'Mục tiêu học bổng vẫn bắt đầu từ "Dễ"', 'SV mới, goal=HocBong', 'Bậc "Dễ"', r.status === 200 && r.data.difficulty === 'Dễ', `${r.status} bậc=${r.data?.difficulty}`);
  await answer(TL3, [...hb, ...hb], true);
  const rHb = await daily(TL3, { goal: 'HocBong' });
  const rNo = await daily(TL3);
  check('TC-LT07', 'Đúng', 'Mục tiêu học bổng lên bậc sau 10 lượt tốt, mục tiêu thường cần 15', '10 lượt đúng ở "Dễ"', 'HocBong: "Căn bản"; thường: "Dễ"', rHb.data?.difficulty === 'Căn bản' && rNo.data?.difficulty === 'Dễ', `HocBong=${rHb.data?.difficulty} thường=${rNo.data?.difficulty}`);

  r = await call('POST', '/api/questions/from-document', { token: TL4, body: { kind: 'quiz', difficulty: 'Nâng cao', mode: 'lung-tung', count: 3, libraryId: L4 } });
  check('TC-LT08', 'Biên', 'Không gửi lộ trình (trang Tạo bài tự do) giữ cách cũ', "difficulty='Nâng cao', mode lạ", '200, đúng bậc người dùng chọn, không có path/level', r.status === 200 && r.data.difficulty === 'Nâng cao' && !r.data.stats?.path && !r.data.level, `${r.status} ${r.data?.difficulty} ${short(r.data?.stats)}`);
  r = await call('POST', '/api/questions/from-document', { body: { kind: 'quiz', difficulty: 'auto', mode: 'path', libraryId: L4 } });
  check('TC-LT09', 'Phân quyền', 'Bài theo lộ trình khi chưa đăng nhập', 'không token', '401', r.status === 401, r.status);
  await q(`DELETE FROM admin_library_resources WHERE id = $1`, [L4]);
  await q(`DELETE FROM doc_index WHERE doc_key = $1`, [`lib:${L4}`]);
  await q(`DELETE FROM doc_index WHERE doc_key = ANY($1::text[])`, [[`lib:${L2}`, `lib:${L3}`]]);

  ai.fail = true;
  r = await fromDoc(T3, { content: [11, 12].map(chap).join('\n\n'), count: 3 });
  check('TC-QB21', 'Biên', 'AI lỗi và ngân hàng chưa có câu', 'tài liệu mới, AI giả báo lỗi', '503, thông báo dễ hiểu', r.status === 503 && /AI chưa tạo được/.test(r.data?.message || ''), `${r.status} ${short(r.data?.message)}`);
  ai.fail = false;
  gem.generateContentWithFallback = realGen; gem.__fake = false;

  // ---------------- 13. CỐ VẤN HỌC TẬP DỰA TRÊN LUẬT (RB) ----------------
  const rbU = (await q(`INSERT INTO users (email,name,role,is_active,faculty) VALUES ('rb@student.ctuet.edu.vn','QA RB','student',true,'QA RB Khoa') RETURNING id`))[0].id;
  const RB = tok(rbU);
  const VNd = `(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
  r = await call('POST', '/api/student/recommendations', { token: RB, body: { subjects: ['QA Môn X', 'QA Môn Y', 'QA Môn Z'] } });
  check('TC-RB01', 'Đúng', 'Chưa có dữ liệu: xoay vòng các môn', '3 môn, chưa làm bài, chưa có lịch', 'focus.quiz theo luật R6_ROTATE', r.status === 200 && r.data.focus?.quiz?.ruleId === 'R6_ROTATE' && ['QA Môn X', 'QA Môn Y', 'QA Môn Z'].includes(r.data.focus.quiz.subject), `${r.status} ${short(r.data?.focus)}`);

  await q(`INSERT INTO quiz_answer_attempts (user_id, subject, is_correct) SELECT $1, 'QA Môn Y', g <= 4 FROM generate_series(1, 12) g`, [rbU]);
  r = await call('POST', '/api/student/recommendations', { token: RB, body: { subjects: ['QA Môn X', 'QA Môn Y', 'QA Môn Z'] } });
  const r3 = (r.data?.recommendations || []).find((x) => x.ruleId === 'R3_LOW_ACCURACY');
  check('TC-RB02', 'Đúng', 'Tỉ lệ đúng thấp thì gợi ý ôn lại', 'Môn Y: đúng 4/12 trong 14 ngày', 'Luật R3 cho môn Y, có câu "4/12"', r3?.subject === 'QA Môn Y' && /4\/12/.test(r3.reason) && r.data.focus.quiz.subject === 'QA Môn Y', `${short(r3)}`);

  await q(`INSERT INTO schedules (user_id, title, schedule_type, specific_date, start_period, end_period) VALUES ($1, 'QA Môn Z', 'exam', ${VNd} + 3, 1, 3)`, [rbU]);
  r = await call('POST', '/api/student/recommendations', { token: RB, body: { subjects: ['QA Môn X', 'QA Môn Y', 'QA Môn Z'] } });
  check('TC-RB03', 'Đúng', 'Sắp thi thắng tỉ lệ đúng thấp (giải quyết xung đột theo ưu tiên)', 'Môn Z thi sau 3 ngày, môn Y đúng 4/12', 'focus.quiz = môn Z (R1), có lý do "Còn 3 ngày"', r.data.focus?.quiz?.subject === 'QA Môn Z' && r.data.focus.quiz.ruleId === 'R1_EXAM_SOON' && /Còn 3 ngày/.test(r.data.focus.quiz.reason), short(r.data?.focus?.quiz));

  r = await call('POST', '/api/timelines/generate-wrr-plan', { token: RB, body: { subjects: ['QA Môn X', 'QA Môn Y', 'QA Môn Z'], goalLevel: 'KhaGioi' } });
  const dist = await q(`SELECT subject, COUNT(*)::int n FROM learning_timelines WHERE user_id = $1 GROUP BY subject`, [rbU]);
  const nOf = (sname) => dist.find((d) => d.subject === sname)?.n || 0;
  check('TC-RB04', 'Đúng', 'Lịch WRR dự phòng theo trọng số của luật', 'Z sắp thi (trọng số 4), Y yếu (3), X (1)', 'Z > Y > X số ca', nOf('QA Môn Z') > nOf('QA Môn Y') && nOf('QA Môn Y') > nOf('QA Môn X') && nOf('QA Môn X') > 0, `X=${nOf('QA Môn X')} Y=${nOf('QA Môn Y')} Z=${nOf('QA Môn Z')} (mã ${r.status})`);
  r = await call('POST', '/api/student/recommendations', { body: { subjects: ['A'] } });
  check('TC-RB05', 'Phân quyền', 'Xin gợi ý khi chưa đăng nhập', 'không token', '401', r.status === 401, r.status);

  // ---------------- 14. [SC2] DUYỆT SINH VIÊN: CẢNH BÁO LỚP THUỘC NGÀNH KHÁC ----------------
  await q(`INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, title, schedule_type, specific_date, start_period, end_period)
           VALUES ('academic', 'QA Ngành CN', 'K23', 'QACN2311', 'QA lịch CN', 'study', '2026-12-10', 1, 3)`);
  await q(`INSERT INTO users (email,name,role,is_active,is_verified,verification_status,student_code,class_name,faculty) VALUES
           ('sc1@student.ctuet.edu.vn','QA SC Lệch','student',true,false,'pending','QASC001','qacn2311','QA Ngành HT'),
           ('sc2@student.ctuet.edu.vn','QA SC Khớp','student',true,false,'pending','QASC002','QACN2311','QA Ngành CN'),
           ('sc3@student.ctuet.edu.vn','QA SC Lớp mới','student',true,false,'pending','QASC003','QAXX2311','QA Ngành HT')`);
  r = await call('GET', '/api/users/pending', { token: ADM });
  const scBy = (code) => (r.data?.data || []).find((x) => x.studentCode === code);
  check('TC-UV01', 'Đúng', 'Duyệt SV: lớp đã có lịch của ngành khác', 'lớp qacn2311 (chữ thường), ngành khai "QA Ngành HT"', 'classMajors = "QA Ngành CN"', scBy('QASC001')?.classMajors === 'QA Ngành CN', short(scBy('QASC001')?.classMajors));
  check('TC-UV02', 'Đúng', 'Duyệt SV: lớp khớp ngành / lớp chưa có lịch', 'QACN2311 + "QA Ngành CN"; QAXX2311', 'Khớp ngành; lớp mới classMajors = null', scBy('QASC002')?.classMajors === 'QA Ngành CN' && scBy('QASC003')?.classMajors === null, short([scBy('QASC002')?.classMajors, scBy('QASC003')?.classMajors]));

  // [SC3] Hệ luật chỉ dùng lịch thi của đúng lớp SV, và chỉ khi hồ sơ đã được duyệt
  const scU = (await q(`INSERT INTO users (email,name,role,is_active,is_verified,verification_status,student_code,class_name,faculty)
                        VALUES ('sc4@student.ctuet.edu.vn','QA SC Luật','student',true,true,'approved','QASC004','QACN2311','QA Ngành CN') RETURNING id`))[0].id;
  await q(`INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, title, schedule_type, specific_date, start_period, end_period) VALUES
           ('academic','QA Ngành CN','K23','QACN2311','QA Môn Lớp Mình','exam',${VNd} + 2,1,3),
           ('academic','QA Ngành CN','K23','QACN2312','QA Môn Lớp Khác','exam',${VNd} + 1,1,3)`);
  const SC = tok(scU);
  const scSubj = { subjects: ['QA Môn Lớp Mình', 'QA Môn Lớp Khác'] };
  r = await call('POST', '/api/student/recommendations', { token: SC, body: scSubj });
  const r1 = (r.data?.recommendations || []).filter((x) => x.ruleId === 'R1_EXAM_SOON').map((x) => x.subject);
  check('TC-RB06', 'Đúng', 'Luật "sắp thi" chỉ theo lịch của lớp mình', 'Lớp QACN2311 thi sau 2 ngày; lớp QACN2312 cùng ngành thi sau 1 ngày', 'R1 có "Lớp Mình", không có "Lớp Khác"', r1.includes('QA Môn Lớp Mình') && !r1.includes('QA Môn Lớp Khác'), short(r1));
  await q(`UPDATE users SET is_verified=false, verification_status='pending' WHERE id=$1`, [scU]);
  r = await call('POST', '/api/student/recommendations', { token: SC, body: scSubj });
  const r1p = (r.data?.recommendations || []).filter((x) => x.ruleId === 'R1_EXAM_SOON');
  check('TC-RB07', 'Phân quyền', 'Hồ sơ chờ duyệt không nhận gợi ý từ lịch lớp', 'SV đổi lớp -> pending', 'Không có luật R1', r.status === 200 && r1p.length === 0, `${r.status} ${short(r1p)}`);
  // [SC4] Lộ trình WRR: khi không gửi danh sách môn, lấy môn từ lịch của đúng lớp SV (không lấy lớp khác cùng ngành)
  await q(`UPDATE users SET is_verified=true, verification_status='approved' WHERE id=$1`, [scU]);
  r = await call('POST', '/api/timelines/generate-wrr-plan', { token: SC, body: { goalLevel: 'KhaGioi' } });
  const wrrSubs = (await q(`SELECT DISTINCT subject FROM learning_timelines WHERE user_id = $1`, [scU])).map((x) => x.subject);
  check('TC-RB08', 'Đúng', 'Lộ trình WRR chỉ lấy môn từ lịch lớp mình', 'Không gửi môn; có lịch lớp mình + lớp khác cùng ngành', 'Có "Lớp Mình", không có "Lớp Khác"', r.status === 200 && wrrSubs.includes('QA Môn Lớp Mình') && !wrrSubs.includes('QA Môn Lớp Khác'), `${r.status} ${short(wrrSubs)}`);

  // ---------------- 15. [CL1] LỚP LÀ GỐC: NGÀNH + KHÓA LẤY TỪ LỚP (CTĐT / LỊCH), KHÔNG ĐOÁN, KHÔNG TIN NGÀNH SV KHAI ----------------
  await q(`INSERT INTO curriculum_plans (major_code, major_name, cohort, class_name, academic_year, semester_index, semester_name, subject_code, subject_name, credits) VALUES
           ('QA1', 'QA Ngành CL', 'K23', 'QACL2311', '2023-2024', 1, 'HK1', 'QACL01', 'QA CL Môn', 3),
           ('QA1', 'QA Ngành CL', 'K23', 'QADUP2311', '2023-2024', 1, 'HK1', 'QACL02', 'QA CL Môn 2', 3)`);
  await q(`INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, title, schedule_type, specific_date, start_period, end_period) VALUES
           ('academic','QA Ngành CL','K23',NULL,'QA CL chung K23','exam','2026-12-15',1,3),
           ('academic','QA Ngành CL','2023',NULL,'QA CL chung 2023','study','2026-12-15',4,6),
           ('academic','QA Ngành CL','K24',NULL,'QA CL chung K24','exam','2026-12-15',7,9),
           ('academic','QA Ngành CLHT','K23',NULL,'QA CL chung ngành khai','exam','2026-12-15',1,3),
           ('academic','QA Ngành CL','K24','QADUP2311','QA CL dup K24','study','2026-12-16',1,3)`);
  const clUsers = await q(`INSERT INTO users (email,name,role,is_active,is_verified,verification_status,student_code,class_name,faculty) VALUES
           ('cl1@student.ctuet.edu.vn','QA CL Sai Ngành','student',true,true,'approved','QACL001','QACL2311','QA Ngành CLHT'),
           ('cl2@student.ctuet.edu.vn','QA CL Lớp Lạ','student',true,true,'approved','QAKT2311','QAKT2311','QA Ngành CLHT'),
           ('cl3@student.ctuet.edu.vn','QA CL Dup','student',true,false,'pending','QACL003','QADUP2311','QA Ngành CL') RETURNING id`);
  const clTitles = async (uid) => {
    const x = await call('GET', '/api/schedules/student-schedule', { token: tok(uid) });
    return (x.data?.data || []).map((d) => d.title).filter((t) => /^QA CL/.test(t));
  };
  let tl = await clTitles(clUsers[0].id);
  check('TC-CL01', 'Đúng', 'Lớp có trong CTĐT nhưng SV khai sai ngành', 'Lớp QACL2311 (CTĐT: QA Ngành CL, K23), SV khai "QA Ngành CLHT"', 'Lịch chung của ngành CL K23; KHÔNG có lịch ngành khai sai', tl.includes('QA CL chung K23') && !tl.includes('QA CL chung ngành khai'), short(tl));
  check('TC-CL02', 'Biên', 'Khóa ghi "2023" khớp K23, lịch K24 không hiện', 'Lịch chung cohort "2023" và "K24"', 'Có "chung 2023", không có "chung K24"', tl.includes('QA CL chung 2023') && !tl.includes('QA CL chung K24'), short(tl));
  tl = await clTitles(clUsers[1].id);
  check('TC-CL03', 'Đúng', 'Lớp chưa có dữ liệu (KTPM) không nhận lịch chung', 'Lớp QAKT2311 chưa có CTĐT/lịch, ngành khai "QA Ngành CLHT" (có lịch chung K23)', 'Không có lịch chung nào', tl.length === 0, short(tl));
  r = await call('GET', '/api/users/class-info?className=qacl2311', { token: tok(clUsers[0].id) });
  check('TC-CL04', 'Đúng', 'Mini App tra lớp khi sửa hồ sơ', 'GET /users/class-info?className=qacl2311', 'known, ngành "QA Ngành CL", khóa K23', r.status === 200 && r.data.known === true && r.data.majors?.[0] === 'QA Ngành CL' && r.data.cohorts?.join() === 'K23', short(r.data));
  r = await call('GET', '/api/users/pending', { token: ADM });
  const dup = (r.data?.data || []).find((x) => x.studentCode === 'QACL003');
  const kt = (await call('GET', '/api/users/class-info?className=QAKT2311', { token: tok(clUsers[1].id) })).data;
  check('TC-CL05', 'Biên', 'Lớp nằm ở 2 khóa / lớp chưa có dữ liệu: Admin được báo', 'QADUP2311 có CTĐT K23 + lịch K24; QAKT2311 chưa có', 'classCohorts "K23 | K24"; QAKT2311 known=false', dup?.classCohorts === 'K23 | K24' && dup?.classKnown === true && kt?.known === false, short([dup?.classCohorts, kt?.known]));
  r = await call('GET', '/api/users/class-info?className=QACL2311');
  check('TC-CL06', 'Phân quyền', 'Tra lớp khi chưa đăng nhập', 'không token', '401', r.status === 401, r.status);

  // ---------------- 16. [KH1] SV TỰ CHỌN KHÓA (Admin duyệt xác nhận) ----------------
  await q(`INSERT INTO faculty_majors (major_code, major_name, applied_cohort, is_active) VALUES
           ('QAKH', 'QA Ngành KH', 'K23', true), ('QAKX', 'QA Ngành Đã Khóa', 'K23', false)`);
  await q(`INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, title, schedule_type, specific_date, start_period, end_period) VALUES
           ('academic','QA Ngành KH','K23',NULL,'QA KH chung K23','exam','2026-12-17',1,3),
           ('academic','QA Ngành KH','K24',NULL,'QA KH chung K24','exam','2026-12-17',4,6)`);
  const khU = (await q(`INSERT INTO users (email,name,role,is_active,faculty) VALUES ('kh1@student.ctuet.edu.vn','QA KH','student',true,'QA Ngành KH') RETURNING id`))[0].id;
  const KH = tok(khU);
  r = await call('POST', '/api/users/sync', { token: KH, body: { name: 'QA KH', studentCode: 'QAKH001', className: 'QAKH2311', faculty: 'QA Ngành KH' } });
  check('TC-KH01', 'Biên', 'Lưu hồ sơ khi chưa chọn khóa', 'Không gửi cohort', '400', r.status === 400, r.status);
  r = await call('POST', '/api/users/sync', { token: KH, body: { name: 'QA KH', studentCode: 'QAKH001', className: 'QAKH2311', faculty: 'QA Ngành KH', cohort: '2023' } });
  const khRow = (await q(`SELECT cohort, verification_status FROM users WHERE id=$1`, [khU]))[0];
  check('TC-KH02', 'Đúng', 'SV chọn khóa, server chuẩn hóa', 'cohort "2023"', 'Lưu "K23", hồ sơ về chờ duyệt', r.status === 200 && khRow.cohort === 'K23' && khRow.verification_status === 'pending' && r.data.user?.cohort === 'K23', short(khRow));
  let khT = (await call('GET', '/api/schedules/student-schedule', { token: KH })).data;
  check('TC-KH03', 'Phân quyền', 'Đã khai khóa nhưng chưa được duyệt', 'pending', 'Không có lịch trường', khT.isPending === true && (khT.data || []).length === 0, short(khT.verificationStatus));
  await q(`UPDATE users SET is_verified=true, verification_status='approved' WHERE id=$1`, [khU]);
  khT = (await call('GET', '/api/schedules/student-schedule', { token: KH })).data;
  const khTitles = (khT.data || []).map((d) => d.title).filter((t) => /^QA KH/.test(t));
  check('TC-KH04', 'Đúng', 'Lịch chung theo ngành + khóa SV đã khai (lớp chưa có dữ liệu)', 'QA Ngành KH · K23, lớp QAKH2311 chưa có CTĐT', 'Có "chung K23", không có "chung K24"; studentInfo.cohort = K23', khTitles.includes('QA KH chung K23') && !khTitles.includes('QA KH chung K24') && khT.studentInfo?.cohort === 'K23', short([khTitles, khT.studentInfo?.cohort]));
  r = await call('GET', '/api/users/profile-options', { token: KH });
  check('TC-KH05', 'Đúng', 'Danh mục ngành/khóa cho form hồ sơ lấy từ CSDL', 'GET /users/profile-options', 'Có "QA Ngành KH" (khóa K24, K23), không có ngành đã khóa', r.status === 200 && r.data.majors.includes('QA Ngành KH') && !r.data.majors.includes('QA Ngành Đã Khóa') && r.data.cohortsByMajor['QA Ngành KH']?.join() === 'K24,K23', short([r.data.majors?.length, r.data.cohortsByMajor?.['QA Ngành KH']]));
  r = await call('PUT', `/api/users/${khU}`, { token: ADM, body: { name: 'QA KH', studentCode: 'QAKH001', className: 'QAKH2311', faculty: 'QA Ngành KH', cohort: '24' } });
  check('TC-KH06', 'Đúng', 'Admin sửa khóa của SV', 'PUT /users/:id cohort "24"', 'Lưu "K24", vẫn Đã duyệt (HS1)', r.status === 200 && r.data.data?.cohort === 'K24' && r.data.data?.verificationStatus === 'approved', short(r.data.data));
  r = await call('GET', '/api/library/majors', {});
  check('TC-KH07', 'Đúng', 'Danh sách ngành công khai bỏ ngành đã khóa', 'GET /library/majors', 'Không có "QA Ngành Đã Khóa"', r.status === 200 && !(r.data.data || []).includes('QA Ngành Đã Khóa') && (r.data.data || []).includes('QA Ngành KH'), short(r.data.data?.length));

  // ---- KH2: một ngành áp dụng cho nhiều khóa ----
  const MK = 'QA Ngành Nhiều Khóa';
  await q(`DELETE FROM faculty_majors WHERE major_name = $1 OR major_code = 'QAMK'`, [MK]);
  await q(`DELETE FROM academic_cohorts WHERE cohort_code IN ('K17', 'K18', 'Khóa 2016')`);
  await q(`DELETE FROM schedules WHERE room = 'QA-KH2-ROOM'`);
  r = await call('POST', '/api/majors', { token: ADM, body: { major_code: 'QAMK', major_name: MK, applied_cohort: 'K17, K18,Khóa 2016, 2018' } });
  const mkId = r.data?.data?.id;
  check('TC-KH08', 'Đúng', 'Khai nhiều khóa cho một ngành', 'applied_cohort "K17, K18,Khóa 2016, 2018"', 'Lưu "K17, K18, Khóa 2016" (bỏ trùng 2018 = K18, giữ nguyên văn)', r.status === 200 && r.data.data?.applied_cohort === 'K17, K18, Khóa 2016', `${r.status} ${short(r.data?.data?.applied_cohort || r.data?.message)}`);
  const acs = await q(`SELECT cohort_code, admission_year FROM academic_cohorts WHERE cohort_code IN ('K17', 'K18', 'Khóa 2016') ORDER BY cohort_code`);
  check('TC-KH09', 'Đúng', 'Năm nhập học của từng khóa đúng', 'academic_cohorts', 'K17=2017, K18=2018, Khóa 2016=2016 (trước đây K17 bị ghi năm hiện tại)', acs.length === 3 && acs.every((x) => x.admission_year === ({ K17: 2017, K18: 2018, 'Khóa 2016': 2016 })[x.cohort_code]), short(acs));
  r = await call('GET', '/api/users/profile-options', { token: KH });
  check('TC-KH10', 'Đúng', 'Form hồ sơ SV thấy đủ các khóa của ngành', 'GET /users/profile-options', 'cohortsByMajor = K18, K17, K16', r.status === 200 && JSON.stringify(r.data.cohortsByMajor?.[MK]) === JSON.stringify(['K18', 'K17', 'K16']), short(r.data?.cohortsByMajor?.[MK]));
  r = await call('GET', '/api/curriculum/meta-options', {});
  check('TC-KH11', 'Đúng', 'Khung CTĐT / Lịch (Admin) chọn được từng khóa', 'GET /curriculum/meta-options', 'majorMap[ngành].cohorts = 3 khóa riêng', r.status === 200 && JSON.stringify(r.data.data?.majorMap?.[MK]?.cohorts) === JSON.stringify(['K17', 'K18', 'Khóa 2016']), short(r.data?.data?.majorMap?.[MK]));
  const sch = (cohort) => call('POST', '/api/schedules/admin/create', { token: ADM, body: { facultyMajor: MK, cohort, className: 'QAMK1711', subjectName: 'QA KH2 Môn', credits: 3, specificDate: '2030-01-07', startPeriod: 1, endPeriod: 3, room: 'QA-KH2-ROOM', scheduleType: 'study' } });
  const okSch = await sch('K17');
  await q(`DELETE FROM schedules WHERE room = 'QA-KH2-ROOM'`);
  const okSch2 = await sch('2016');
  await q(`DELETE FROM schedules WHERE room = 'QA-KH2-ROOM'`);
  const badSch = await sch('K19');
  check('TC-KH12', 'Đúng', 'Tạo lịch: nhận mọi khóa của ngành, từ chối khóa ngoài danh sách', 'K17, "2016" và K19', '200, 200, 400', okSch.status === 200 && okSch2.status === 200 && badSch.status === 400 && /chưa được thiết lập/.test(badSch.data?.message || ''), `${okSch.status} ${short(okSch.data?.message)} | ${okSch2.status} | ${badSch.status} ${short(badSch.data?.message)}`);
  r = await call('PUT', `/api/majors/${mkId}`, { token: ADM, body: { major_code: 'QAMK', major_name: MK, applied_cohort: 'K17, Khóa mới' } });
  const allR = await call('PUT', `/api/majors/${mkId}`, { token: ADM, body: { major_code: 'QAMK', major_name: MK, applied_cohort: 'ALL, K17' } });
  check('TC-KH13', 'Biên', 'Khóa không có số bị từ chối; có ALL thì áp dụng mọi khóa', '"K17, Khóa mới" rồi "ALL, K17"', '400 với thông báo rõ; sau đó lưu "ALL"', r.status === 400 && /Khóa mới/.test(r.data?.message || '') && allR.status === 200 && allR.data.data?.applied_cohort === 'ALL', `${r.status} ${short(r.data?.message)} | ${allR.status} ${allR.data?.data?.applied_cohort}`);
  r = await call('POST', '/api/majors', { token: KH, body: { major_code: 'QAMK2', major_name: 'QA Không Quyền', applied_cohort: 'K17' } });
  check('TC-KH14', 'Phân quyền', 'Sinh viên tạo ngành', 'token SV', '401/403', r.status === 401 || r.status === 403, r.status);
  await q(`DELETE FROM faculty_majors WHERE id = $1`, [mkId]);
  await q(`DELETE FROM academic_cohorts WHERE cohort_code IN ('K17', 'K18', 'Khóa 2016')`);
  if (process.env.QA_ONLY === 'core') return;
  await runChat();
  await runModules();
  await runStudy({ ADM, GV, SV: A });
  await runNotices({ ADM, GV, SV: A });
  await runModules2();
}

// Các phần độc lập với kịch bản chính (tự tạo và tự dọn dữ liệu riêng)
const runChat = () => runChatPrivacy({ ADM: tok(1, 'super_admin'), A: tok(3), B: tok(4) });
async function runModules() {
  const ADM = tok(1, 'super_admin'), GV = tok(2, 'teacher'), A = tok(3), B = tok(4);
  await runSchoolIsolation({ ADM, A, B });
  await runPlatformAdmin({ ADM, GV, A });
}
async function runModules2() {
  const ADM = tok(1, 'super_admin'), GV = tok(2, 'teacher'), A = tok(3);
  await runQuestionReview({ ADM, GV, A });
  await runAuditLogs({ ADM, GV, A });
  await runReports({ ADM, GV, A });
  await runSchoolSchema();
}

// [PF1] Quản lý trường: chỉ super_admin có email trong PLATFORM_ADMIN_EMAILS; thêm trường trọn gói hoặc không gì cả
async function runPlatformAdmin({ ADM, GV, A }) {
  const created = [];
  const oldEnv = process.env.PLATFORM_ADMIN_EMAILS;
  delete process.env.PLATFORM_ADMIN_EMAILS;
  try {
    let r = await call('GET', '/api/platform/schools', { token: ADM });
    let me = await call('GET', '/api/platform/me', { token: ADM });
    check('TC-PF01', 'Phân quyền', 'Super admin khi chưa khai PLATFORM_ADMIN_EMAILS', 'GET /platform/schools, /me', '403; /me: không phải quản trị hệ thống, trường CTUT', r.status === 403 && me.status === 200 && me.data.isPlatformAdmin === false && me.data.school?.code === 'CTUT', short({ st: r.status, me: me.data }));

    process.env.PLATFORM_ADMIN_EMAILS = ' Admin@CTUET.edu.vn , gv@ctuet.edu.vn';
    const deny = [];
    for (const [token, m, p, body] of [[GV, 'GET', '/api/platform/schools'], [A, 'GET', '/api/platform/schools'], [undefined, 'GET', '/api/platform/schools'],
      [GV, 'POST', '/api/platform/schools', { code: 'QAX', name: 'QA X', domains: [{ domain: 'qax.edu.vn' }], adminEmail: 'x@qax.edu.vn', adminName: 'X' }],
      [tok(1, 'super_admin', 'khoa-gia-mao-0123456789abcdef0123456789'), 'GET', '/api/platform/schools']]) deny.push((await call(m, p, { token, body })).status);
    check('TC-PF02', 'Phân quyền', 'Giảng viên có email trong danh sách / SV / khách / token giả', '5 lượt', 'Đều 401/403, không tạo trường', deny.every((x) => x === 401 || x === 403) && !(await q(`SELECT 1 FROM schools WHERE code = 'QAX'`)).length, short(deny));

    me = await call('GET', '/api/platform/me', { token: ADM });
    r = await call('GET', '/api/platform/schools', { token: ADM });
    const ct = (r.data.data || []).find((x) => x.code === 'CTUT');
    check('TC-PF03', 'Chuẩn', 'Quản trị hệ thống xem danh sách trường', 'GET /platform/schools', 'Có CTUT + đuôi ctuet.edu.vn, isMine, CSDL sẵn sàng nhiều trường', me.data.isPlatformAdmin === true && r.status === 200 && ct?.isMine === true && ct.domains.some((d) => d.domain === 'ctuet.edu.vn') && r.data.multiSchoolReady === true, short({ me: me.data.isPlatformAdmin, ct }));

    const base = { code: 'QAPF', name: 'Trường QA Platform', shortName: 'QAPF', domains: [{ domain: 'qapf.edu.vn', includeSubdomains: true }], adminEmail: 'qapf-admin@qapf.edu.vn', adminName: 'QA PF Admin' };
    const bad = [];
    for (const b of [{ ...base, code: "x'; DROP TABLE users;--" }, { ...base, name: 'Q' }, { ...base, domains: [] }, { ...base, domains: [{ domain: 'gmail.com' }] },
      { ...base, domains: [{ domain: 'khong hop le' }] }, { ...base, adminEmail: 'abc' }, { ...base, logoUrl: 'javascript:alert(1)' }, { ...base, primaryColor: 'red;}' }]) {
      bad.push((await call('POST', '/api/platform/schools', { token: ADM, body: b })).status);
    }
    check('TC-PF04', 'Biên', 'Thêm trường với dữ liệu sai / SQLi / đuôi Gmail / logo javascript:', '8 lượt', 'Đều 400, không tạo trường', bad.every((x) => x === 400) && !(await q(`SELECT 1 FROM schools WHERE code <> 'CTUT'`)).length, short(bad));

    const dupDomain = await call('POST', '/api/platform/schools', { token: ADM, body: { ...base, code: 'QADUP', domains: [{ domain: 'qadup.edu.vn' }, { domain: 'ctuet.edu.vn' }] } });
    const dupEmail = await call('POST', '/api/platform/schools', { token: ADM, body: { ...base, code: 'QADUP', domains: [{ domain: 'qadup.edu.vn' }], adminEmail: 'admin@ctuet.edu.vn' } });
    const left = await q(`SELECT (SELECT COUNT(*)::int FROM schools WHERE code = 'QADUP') AS s, (SELECT COUNT(*)::int FROM school_email_domains WHERE domain = 'qadup.edu.vn') AS d`);
    check('TC-PF05', 'Biên', 'Thêm trường lỗi giữa chừng (đuôi email của CTUT / email admin đã có)', 'POST x2', '409 có câu rõ ràng, không để lại trường/đuôi dở dang', dupDomain.status === 409 && /đuôi email/i.test(dupDomain.data.message) && dupEmail.status === 409 && /Email/.test(dupEmail.data.message) && left[0].s === 0 && left[0].d === 0, short({ a: dupDomain.data.message, b: dupEmail.data.message, left }));

    const script = [].concat(await runSqlFile('a2_truoc_khi_them_truong.sql')).pop();
    check('TC-PF14', 'Biên', 'Câu kiểm tra cuối a2_truoc_khi_them_truong.sql trên CSDL đã chạy script', 'con_sot', '0 (trước đây khớp nhầm khóa chính questions_pkey, luôn ra 1)', Number(script?.rows?.[0]?.con_sot) === 0, short(script?.rows));
    // Chưa chạy a2_truoc_khi_them_truong.sql: còn ràng buộc trùng toàn hệ thống -> từ chối
    await q(`CREATE UNIQUE INDEX qa_pf_leftover ON public.users (student_code) WHERE student_code = '__qa_none__'`);
    const notReady = await call('POST', '/api/platform/schools', { token: ADM, body: base });
    await q(`DROP INDEX qa_pf_leftover`);
    check('TC-PF06', 'Biên', 'CSDL chưa chạy a2_truoc_khi_them_truong.sql', 'POST /platform/schools', '409, hướng dẫn chạy script, không tạo trường', notReady.status === 409 && /a2_truoc_khi_them_truong/.test(notReady.data.message) && !(await q(`SELECT 1 FROM schools WHERE code = 'QAPF'`)).length, short(notReady.data));

    const burst = await Promise.all([1, 2, 3].map(() => call('POST', '/api/platform/schools', { token: ADM, body: base })));
    const okOne = burst.filter((x) => x.status === 200);
    const [pf] = await q(`SELECT id FROM schools WHERE code = 'QAPF'`);
    if (pf) created.push(pf.id);
    const [pfAdmin] = pf ? await q(`SELECT id, role, school_id, verification_status FROM users WHERE email = 'qapf-admin@qapf.edu.vn'`) : [];
    check('TC-PF07', 'Bấm trùng', 'Bấm "Thêm trường" 3 lần cùng lúc', 'POST x3', 'Đúng 1 lần 200 (kèm mật khẩu tạm), còn lại 409; 1 trường + 1 super admin đã duyệt thuộc trường mới', okOne.length === 1 && burst.filter((x) => x.status === 409).length === 2 && !!okOne[0].data.tempPassword && pfAdmin?.role === 'super_admin' && pfAdmin.school_id === pf?.id && pfAdmin.verification_status === 'approved', short({ st: burst.map((x) => x.status), pfAdmin }));

    const PF = tok(pfAdmin?.id || 0, 'super_admin');
    me = await call('GET', '/api/platform/me', { token: PF });
    const pfUsers = await call('GET', '/api/admin/users?limit=200', { token: PF });
    const pfPlat = await call('GET', '/api/platform/schools', { token: PF });
    check('TC-PF08', 'Phân quyền', 'Super admin của trường mới', '/me, /admin/users, /platform/schools', 'Thuộc QAPF, không thấy SV CTUT, không vào được quản lý trường', me.data.school?.code === 'QAPF' && me.data.isPlatformAdmin === false && pfUsers.status === 200 && !/ctuet\.edu\.vn/.test(JSON.stringify(pfUsers.data)) && pfPlat.status === 403, short({ me: me.data, u: pfUsers.status, p: pfPlat.status }));

    const domList = async () => (await call('GET', '/api/platform/schools', { token: ADM })).data.data?.find((x) => x.code === 'QAPF')?.domains || [];
    const onlyDom = (await domList())[0] || {};
    const delLast = await call('DELETE', `/api/platform/domains/${onlyDom.id}`, { token: ADM });
    const addDom = await call('POST', `/api/platform/schools/${pf?.id}/domains`, { token: ADM, body: { domain: '@QAPF2.edu.vn', includeSubdomains: false } });
    const addDup = await call('POST', `/api/platform/schools/${pf?.id}/domains`, { token: ADM, body: { domain: 'student.ctuet.edu.vn' } });
    const addCtuet = await call('POST', `/api/platform/schools/${pf?.id}/domains`, { token: ADM, body: { domain: 'ctuet.edu.vn' } });
    const delOk = await call('DELETE', `/api/platform/domains/${onlyDom.id}`, { token: ADM });
    const doms = (await domList()).map((d) => d.domain);
    const addParent = await call('POST', `/api/platform/schools/${pf?.id}/domains`, { token: ADM, body: { domain: 'edu.vn', includeSubdomains: true } });
    check('TC-PF09', 'Bảo mật', 'Đuôi email: xóa đuôi cuối / thêm (chuẩn hóa) / trùng hoặc chồng lấn tên miền trường khác', '6 lượt', 'Xóa đuôi cuối 400; thêm qapf2.edu.vn 200; ctuet.edu.vn, student.ctuet.edu.vn (tên miền con của CTUT), edu.vn (bao lấy CTUT) đều 409; còn lại đúng qapf2.edu.vn', delLast.status === 400 && addDom.status === 200 && addDom.data.data?.domain === 'qapf2.edu.vn' && addCtuet.status === 409 && addDup.status === 409 && addParent.status === 409 && delOk.status === 200 && doms.join() === 'qapf2.edu.vn', short({ delLast: delLast.status, addDom: addDom.status, addDup: addDup.status, addCtuet: addCtuet.status, addParent: addParent.status, delOk: delOk.status, doms }));
    await q(`DELETE FROM school_email_domains WHERE domain IN ('student.ctuet.edu.vn', 'edu.vn')`);

    const own = await call('PATCH', '/api/platform/schools/1/active', { token: ADM, body: { active: false, confirmCode: 'CTUT' } });
    const wrong = await call('PATCH', `/api/platform/schools/${pf?.id}/active`, { token: ADM, body: { active: false, confirmCode: 'SAI' } });
    const off = await call('PATCH', `/api/platform/schools/${pf?.id}/active`, { token: ADM, body: { active: false, confirmCode: 'qapf' } });
    const pfOff = await call('GET', '/api/admin/stats', { token: PF });
    const ctOn = await call('GET', '/api/admin/stats', { token: ADM });
    const on = await call('PATCH', `/api/platform/schools/${pf?.id}/active`, { token: ADM, body: { active: true } });
    const pfOn = await call('GET', '/api/admin/stats', { token: PF });
    check('TC-PF10', 'Phân quyền', 'Tạm ngưng trường của mình / gõ sai mã / tạm ngưng rồi mở lại QAPF', 'PATCH /active', 'CTUT 400; sai mã 400; QAPF tắt: admin QAPF bị chặn ngay, CTUT bình thường; mở lại: dùng được', own.status === 400 && wrong.status === 400 && off.status === 200 && [401, 403].includes(pfOff.status) && ctOn.status === 200 && on.status === 200 && pfOn.status === 200 && (await q(`SELECT is_active FROM schools WHERE id = 1`))[0].is_active === true, short({ own: own.status, wrong: wrong.status, off: off.status, pfOff: pfOff.status, on: on.status, pfOn: pfOn.status }));

    const c1 = await call('POST', `/api/platform/schools/${pf?.id}/campuses`, { token: ADM, body: { code: 'cs1', name: 'Cơ sở chính', address: '<img src=x onerror=alert(1)>' } });
    const c2 = await call('POST', `/api/platform/schools/${pf?.id}/campuses`, { token: ADM, body: { code: 'CS1', name: 'Trùng mã' } });
    const c3 = await call('PUT', `/api/platform/campuses/${c1.data.data?.id}`, { token: ADM, body: { name: 'Cơ sở chính', isActive: false } });
    const edit = await call('PUT', `/api/platform/schools/${pf?.id}`, { token: ADM, body: { name: 'Trường QA đã sửa', shortName: 'QA', primaryColor: '#1E40AF', logoUrl: 'https://example.com/logo.png' } });
    const [after] = await q(`SELECT name, primary_color FROM schools WHERE id = $1`, [pf?.id]);
    check('TC-PF11', 'Chuẩn', 'Cơ sở: thêm / trùng mã / ẩn; sửa tên, màu trường', '4 lượt', '200, 409, 200 (ẩn), 200; địa chỉ lưu nguyên dạng chữ', c1.status === 200 && c1.data.data?.code === 'CS1' && c2.status === 409 && c3.status === 200 && c3.data.data?.isActive === false && edit.status === 200 && after?.name === 'Trường QA đã sửa' && after.primary_color === '#1e40af', short({ c1: c1.status, c2: c2.status, c3: c3.status, edit: edit.status, after }));

    const logs = await q(`SELECT action, school_id FROM admin_audit_logs WHERE school_id = $1 ORDER BY id`, [pf?.id]);
    const acts = logs.map((x) => x.action);
    check('TC-PF12', 'Chuẩn', 'Mọi thao tác quản lý trường được ghi nhật ký vào đúng trường', 'admin_audit_logs', 'Có TẠO TRƯỜNG, TẠM NGƯNG, MỞ LẠI, THÊM ĐUÔI, XÓA ĐUÔI, THÊM CƠ SỞ, SỬA TRƯỜNG', ['TẠO TRƯỜNG', 'TẠM NGƯNG TRƯỜNG', 'MỞ LẠI TRƯỜNG', 'THÊM ĐUÔI EMAIL', 'XÓA ĐUÔI EMAIL', 'THÊM CƠ SỞ', 'SỬA TRƯỜNG'].every((a) => acts.includes(a)), short(acts));
    const ctLogs = await call('GET', '/api/admin/audit-logs?q=QAPF', { token: ADM });
    const pfLogs = await call('GET', '/api/admin/audit-logs', { token: PF });
    check('TC-PF13', 'Rò rỉ', 'Nhật ký của trường mới không lộ sang CTUT và ngược lại', 'GET /admin/audit-logs', 'CTUT: 0 dòng QAPF; QAPF: chỉ dòng của mình', ctLogs.status === 200 && ctLogs.data.total === 0 && pfLogs.status === 200 && pfLogs.data.total === logs.length, short({ ct: ctLogs.data.total, pf: pfLogs.data.total, n: logs.length }));
  } finally {
    if (oldEnv === undefined) delete process.env.PLATFORM_ADMIN_EMAILS; else process.env.PLATFORM_ADMIN_EMAILS = oldEnv;
    for (const id of created) {
      for (const t of ['admin_audit_logs', 'users']) await q(`DELETE FROM ${t} WHERE school_id = $1`, [id]);
      await q(`DELETE FROM campuses WHERE school_id = $1`, [id]);
      await q(`DELETE FROM school_email_domains WHERE school_id = $1`, [id]);
      await q(`DELETE FROM schools WHERE id = $1`, [id]);
    }
    db.clearSchoolCache();
  }
}

// [QR1] Duyệt câu bị nghi sai: chỉ câu công khai của trường; sửa/giữ thì không bị đánh dấu lại; ẩn thì không phát
async function runQuestionReview({ ADM, GV, A }) {
  const opts = JSON.stringify(['A. Mot', 'B. Hai', 'C. Ba', 'D. Bon']);
  const [pub] = await q(`INSERT INTO questions (subject, question, options, answer, status, origin, visibility, kind, school_id) VALUES ('QA Review', 'QR câu công khai bị nghi sai?', $1, 'A', 'suspect', 'ai', 'public', 'quiz', 1) RETURNING id`, [opts]);
  const [priv] = await q(`INSERT INTO questions (subject, question, options, answer, status, origin, visibility, kind, chunk_hash, school_id) VALUES ('QA Review', 'QR câu riêng của SV?', $1, 'A', 'suspect', 'ai', 'private', 'quiz', $2, 1) RETURNING id`, [opts, 'f'.repeat(64)]);
  await q(`INSERT INTO quiz_answer_attempts (user_id, question_id, subject, is_correct, selected_answer) SELECT 3, $1, 'QA Review', g = 1, CASE WHEN g = 1 THEN 'A' ELSE 'B' END FROM generate_series(1, 22) g`, [pub.id]);
  try {
    let r = await call('GET', '/api/admin/questions?status=suspect', { token: GV });
    const row = (r.data.data || []).find((x) => x.id === pub.id);
    const privShown = JSON.stringify(r.data).includes('QR câu riêng');
    check('TC-QR01', 'Chuẩn', 'Giảng viên xem câu bị nghi sai', 'GET /admin/questions', 'Có câu công khai kèm 22 lượt, 5% đúng, phân bố A/B; không lộ câu từ tài liệu riêng', r.status === 200 && row?.attempts === 22 && row.correctRate === 5 && row.picks?.B === 21 && row.options.length === 4 && !privShown && r.data.counts?.suspect >= 1, short({ row, privShown }));
    const sv = await call('GET', '/api/admin/questions', { token: A });
    const guest = await call('GET', '/api/admin/questions');
    const privPut = await call('PATCH', `/api/admin/questions/${priv.id}/status`, { token: ADM, body: { status: 'active' } });
    check('TC-QR02', 'Phân quyền', 'SV / khách xem; admin sửa câu từ tài liệu riêng', '3 lượt', '401/403; 404; câu riêng vẫn suspect', [401, 403].includes(sv.status) && [401, 403].includes(guest.status) && privPut.status === 404 && (await q(`SELECT status FROM questions WHERE id = $1`, [priv.id]))[0].status === 'suspect', short({ sv: sv.status, guest: guest.status, privPut: privPut.status }));

    const bad = [];
    for (const b of [{ question: 'ngắn', options: ['A. 1', 'B. 2', 'C. 3', 'D. 4'], answer: 'A' }, { question: 'Câu hỏi đủ dài?', options: ['A. Mot', 'B. Hai', 'C. Ba'], answer: 'A' },
      { question: 'Câu hỏi đủ dài?', options: ['A. Mot', 'B. Mot', 'C. Ba', 'D. Bon'], answer: 'A' }, { question: 'Câu hỏi đủ dài?', options: ['A. Mot', 'B. Hai', 'C. Ba', 'D. Bon'], answer: 'E' }]) {
      bad.push((await call('PUT', `/api/admin/questions/${pub.id}`, { token: GV, body: b })).status);
    }
    check('TC-QR03', 'Biên', 'Sửa câu: quá ngắn / thiếu phương án / trùng phương án / đáp án E', '4 lượt', 'Đều 400', bad.every((x) => x === 400), short(bad));

    const xss = '<img src=x onerror=alert(1)> Đáp án đúng là gì?';
    r = await call('PUT', `/api/admin/questions/${pub.id}`, { token: GV, body: { question: xss, options: ['Mot', 'Hai', 'Ba', 'Bon'], answer: 'b', explain: 'Vì hai' } });
    const [fixed] = await q(`SELECT question, answer, status, is_verified, options FROM questions WHERE id = $1`, [pub.id]);
    // Lượt làm mới vẫn sai nhiều: câu đã được admin xác nhận không được tự đánh dấu lại
    await call('POST', '/api/exams/attempt', { token: A, body: { answers: [{ subject: 'QA Review', isCorrect: false, questionId: pub.id, selected: 'A' }] } });
    await new Promise((ok) => setTimeout(ok, 300));
    const [still] = await q(`SELECT status FROM questions WHERE id = $1`, [pub.id]);
    check('TC-QR04', 'Chuẩn', 'Sửa câu + đáp án rồi phát lại', 'PUT /admin/questions/:id', '200; đáp án B, phương án chuẩn hóa "A. ", active + đã kiểm tra; lượt sai sau đó không đánh dấu lại; chữ HTML lưu nguyên dạng chữ', r.status === 200 && fixed.answer === 'B' && fixed.status === 'active' && fixed.is_verified === true && fixed.options[0] === 'A. Mot' && fixed.question === xss && still.status === 'active', short({ st: r.status, fixed, still }));

    const hide = await call('PATCH', `/api/admin/questions/${pub.id}/status`, { token: GV, body: { status: 'hidden' } });
    const hiddenList = await call('GET', '/api/admin/questions?status=hidden', { token: GV });
    const badSt = await call('PATCH', `/api/admin/questions/${pub.id}/status`, { token: GV, body: { status: 'deleted' } });
    const keep = await call('PATCH', `/api/admin/questions/${pub.id}/status`, { token: GV, body: { status: 'active' } });
    check('TC-QR05', 'Chuẩn', 'Ẩn câu / trạng thái lạ / phát lại', 'PATCH /status', 'Ẩn 200 và có trong danh sách ẩn; "deleted" 400; phát lại 200', hide.status === 200 && (hiddenList.data.data || []).some((x) => x.id === pub.id) && badSt.status === 400 && keep.status === 200, short({ hide: hide.status, badSt: badSt.status, keep: keep.status }));
    const acts = (await q(`SELECT action FROM admin_audit_logs WHERE target LIKE $1`, [`Câu #${pub.id} %`])).map((x) => x.action);
    check('TC-QR06', 'Chuẩn', 'Thao tác duyệt câu được ghi nhật ký', 'admin_audit_logs', 'SỬA, ẨN, GIỮ CÂU HỎI', ['SỬA CÂU HỎI', 'ẨN CÂU HỎI', 'GIỮ CÂU HỎI'].every((a) => acts.includes(a)), short(acts));
  } finally {
    await q(`DELETE FROM quiz_answer_attempts WHERE question_id = ANY($1)`, [[pub.id, priv.id]]);
    await q(`DELETE FROM questions WHERE id = ANY($1)`, [[pub.id, priv.id]]);
  }
}

// [RP1] Báo cáo học tập: chỉ admin; số liệu khớp dữ liệu; lọc; xuất Excel chặn chèn công thức
async function runReports({ ADM, GV, A }) {
  const [u] = await q(`INSERT INTO users (email, name, role, student_code, class_name, cohort, faculty, is_active, is_verified, verification_status, current_streak, school_id)
    VALUES ('rp1@student.ctuet.edu.vn', '=HYPERLINK("http://x")', 'student', 'RP001', 'RPLOP1', 'K25', 'QA Ngành RP', true, true, 'approved', 4, 1) RETURNING id`);
  const [v] = await q(`INSERT INTO users (email, name, role, student_code, class_name, cohort, faculty, is_active, is_verified, verification_status, school_id)
    VALUES ('rp2@student.ctuet.edu.vn', 'RP Ngủ Đông', 'student', 'RP002', 'RPLOP1', 'K25', 'QA Ngành RP', true, true, 'approved', 1) RETURNING id`);
  await q(`INSERT INTO quiz_answer_attempts (user_id, subject, is_correct) SELECT $1, 'RP Môn', g <= 3 FROM generate_series(1, 4) g`, [u.id]);
  await q(`INSERT INTO quiz_answer_attempts (user_id, subject, is_correct, created_at) VALUES ($1, 'RP Môn', true, NOW() - INTERVAL '100 days')`, [v.id]);
  try {
    const deny = [(await call('GET', '/api/admin/reports', { token: A })).status, (await call('GET', '/api/admin/reports')).status, (await call('GET', '/api/admin/reports/export', { token: A })).status];
    check('TC-RP01', 'Phân quyền', 'SV / khách xem hoặc xuất báo cáo', '3 lượt', '401/403', deny.every((x) => x === 401 || x === 403), short(deny));
    const r = await call('GET', `/api/admin/reports?days=30&faculty=${encodeURIComponent('QA Ngành RP')}&className=rplop1`, { token: GV });
    const cls = (r.data.byClass || [])[0], sub = (r.data.bySubject || [])[0];
    const idle = (r.data.inactive || []).map((x) => x.student_code);
    check('TC-RP02', 'Chuẩn', 'Giảng viên xem báo cáo một lớp 30 ngày', 'GET /admin/reports', '2 SV, 1 hoạt động, 4 lượt, 75% đúng (lượt 100 ngày trước không tính); RP002 trong danh sách ít hoạt động', r.status === 200 && r.data.summary.students === 2 && r.data.summary.active === 1 && r.data.summary.attempts === 4 && r.data.summary.correctRate === 75 && sub?.subject === 'RP Môn' && cls?.class_name === 'RPLOP1' && cls.active === 1 && idle.join() === 'RP002' && r.data.options.classes.includes('RPLOP1'), short({ s: r.data.summary, cls, idle }));
    const r180 = await call('GET', `/api/admin/reports?days=180&className=RPLOP1`, { token: ADM });
    const bad = await call('GET', `/api/admin/reports?days=99999&faculty=${encodeURIComponent("x' OR 1=1 --")}`, { token: ADM });
    check('TC-RP03', 'Biên', 'Kỳ 180 ngày / số ngày lạ / lọc chèn SQL', '2 lượt', '180 ngày: 5 lượt, 2 SV hoạt động; số ngày lạ về 30; chèn SQL ra 0 SV', r180.data.summary.attempts === 5 && r180.data.summary.active === 2 && bad.status === 200 && bad.data.filters.days === 30 && bad.data.summary.students === 0, short({ a: r180.data.summary, b: bad.data.summary }));
    const ex = await fetch(`http://127.0.0.1:${PORT}/api/admin/reports/export?className=RPLOP1`, { headers: { Authorization: 'Bearer ' + GV } });
    const buf = Buffer.from(await ex.arrayBuffer());
    const XL = require('xlsx');
    const wb = XL.read(buf, { type: 'buffer' });
    const idleSheet = XL.utils.sheet_to_json(wb.Sheets['SV ít hoạt động'], { header: 1 });
    const classSheet = XL.utils.sheet_to_json(wb.Sheets['Theo lớp'], { header: 1 });
    const cell = wb.Sheets['Theo lớp'] && Object.values(wb.Sheets['SV ít hoạt động']).some((c) => c && c.f);
    check('TC-RP04', 'Bảo mật', 'Xuất Excel; tên SV bắt đầu bằng "="', 'GET /admin/reports/export', 'File .xlsx 4 trang; không ô nào thành công thức', ex.status === 200 && /spreadsheetml/.test(ex.headers.get('content-type') || '') && wb.SheetNames.length === 4 && classSheet[1]?.[0] === 'RPLOP1' && idleSheet[1]?.[1] === 'RP002' && !cell, short({ st: ex.status, sheets: wb.SheetNames, row: classSheet[1] }));
    const tName = await call('GET', `/api/admin/reports?days=7&className=RPLOP1`, { token: ADM });
    check('TC-RP05', 'Rò rỉ', 'Báo cáo không trả email, mật khẩu băm', 'GET /admin/reports', 'Không có email, password_hash', !/@student\.ctuet|password_hash|otp_code/.test(JSON.stringify(tName.data)), '');
  } finally {
    await q(`DELETE FROM quiz_answer_attempts WHERE user_id = ANY($1)`, [[u.id, v.id]]);
    await q(`DELETE FROM users WHERE id = ANY($1)`, [[u.id, v.id]]);
  }
}

// [AUD1] Nhật ký quản trị: chỉ super admin; lọc, tìm (ký tự đặc biệt), theo ngày; thao tác SV/nhân sự đã được ghi
async function runAuditLogs({ ADM, GV, A }) {
  await call('POST', '/api/admin/users/verify', { token: ADM, body: { userId: 4, action: 'approve' } });
  const deny = [(await call('GET', '/api/admin/audit-logs', { token: GV })).status, (await call('GET', '/api/admin/audit-logs', { token: A })).status];
  check('TC-AU01', 'Phân quyền', 'Giảng viên / SV xem nhật ký', 'GET /admin/audit-logs', '403/401', deny.every((x) => x === 401 || x === 403), short(deny));
  const r = await call('GET', '/api/admin/audit-logs', { token: ADM });
  const acts = (r.data.actions || []).map((x) => x.action);
  check('TC-AU02', 'Chuẩn', 'Thao tác duyệt SV, quản lý nhân sự đã có trong nhật ký', 'GET /admin/audit-logs', '200, 30 dòng/trang, có DUYỆT SINH VIÊN', r.status === 200 && r.data.pageSize === 30 && r.data.data.length <= 30 && acts.includes('DUYỆT SINH VIÊN') && r.data.data.every((x) => x.createdAt && x.action), short(acts));
  const byAct = await call('GET', `/api/admin/audit-logs?action=${encodeURIComponent('DUYỆT SINH VIÊN')}`, { token: ADM });
  const pct = await call('GET', `/api/admin/audit-logs?q=${encodeURIComponent("%' OR 1=1 --")}`, { token: ADM });
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const day = await call('GET', `/api/admin/audit-logs?from=${today}&to=${today}`, { token: ADM });
  const old = await call('GET', '/api/admin/audit-logs?from=2000-01-01&to=2000-01-02&page=-5', { token: ADM });
  const junk = await call('GET', '/api/admin/audit-logs?from=2026-13-45&page=abc', { token: ADM });
  check('TC-AU03', 'Biên', 'Lọc theo loại / tìm "%\' OR 1=1" / theo ngày / ngày sai', '5 lượt', 'Đúng loại; 0 dòng (không bị chèn SQL); hôm nay có dòng; năm 2000 trống; ngày sai bị bỏ qua, không lỗi', byAct.data.data.every((x) => x.action === 'DUYỆT SINH VIÊN') && byAct.data.total > 0 && pct.status === 200 && pct.data.total === 0 && day.data.total > 0 && old.status === 200 && old.data.total === 0 && old.data.page === 1 && junk.status === 200, short({ a: byAct.data.total, p: pct.data.total, d: day.data.total, o: old.data.total, j: junk.status }));
}

// [CHAT-PRIV1] Tin ẩn danh + bắt đăng nhập, chạy với Socket.IO thật (chat.socket.js)
async function runChatPrivacy({ ADM, A, B }) {
  const http = require('http');
  const { Server } = require('socket.io');
  const { io: connect } = require('socket.io-client');
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const hs = http.createServer();
  const io = new Server(hs);
  require(path.join(SERVER, 'sockets', 'chat.socket'))(io);
  await new Promise((ok) => hs.listen(0, '127.0.0.1', ok));
  const oldIo = app.get('io');
  app.set('io', io);
  const clients = [];
  const open = async (token) => {
    const s = connect(`http://127.0.0.1:${hs.address().port}`, { auth: { token }, transports: ['websocket'], forceNew: true });
    const c = { s, got: [] };
    clients.push(c);
    s.onAny((ev, data) => c.got.push({ ev, data }));
    await new Promise((ok, fail) => { s.on('connect', ok); s.on('connect_error', fail); });
    s.emit('join_room', { category: 'all' });
    s.emit('join_room', { category: 'sys:admins' });
    return c;
  };
  const find = (c, ev, text) => c.got.filter((x) => x.ev === ev && (!text || x.data.content === text)).map((x) => x.data);
  const leaks = (x) => /SVA001|QA Student A|HTTT2311|client_user_id/.test(JSON.stringify(x)) || x.user_id !== null;
  try {
    const guest = await open(undefined), a = await open(A), b = await open(B), adm = await open(ADM);
    await wait(200);

    let r = await call('GET', '/api/community/messages/all');
    check('TC-CP01', 'Phân quyền', 'Khách đọc lịch sử chat', 'GET /community/messages/all không token', '401, không có tin', r.status === 401 && !r.data.messages, r.status);

    // Tài khoản C (id 6) đang khóa và A/B có thể còn trong cửa sổ chống gửi dồn -> gửi qua HTTP sau khi cửa sổ trôi qua nếu bị 429
    const post = async (body) => {
      let x = await call('POST', '/api/community/messages', { token: A, body });
      if (x.status === 429) { await wait(10500); x = await call('POST', '/api/community/messages', { token: A, body }); }
      return x;
    };
    r = await post({ content: 'cp-anon-http', isAnonymous: true, userName: 'QA Student A', avatar: 'x', userId: 'SVA001' });
    check('TC-CP02', 'Rò rỉ', 'Người gửi nhận phản hồi tin ẩn danh', 'POST isAnonymous=true', '200, isMine=true, không kèm danh tính', r.status === 200 && r.data.message.isMine === true && !leaks(r.data.message), short(r.data));
    a.s.emit('send_message', { content: 'cp-anon-socket', isAnonymous: true, userName: 'QA Student A', userId: 'SVA001' });
    a.s.emit('send_message', { content: 'cp-named', isAnonymous: false, userName: 'QA Student A', userId: 'SVA001' });
    a.s.emit('typing', { category: 'all', userId: 'SVA001', userName: 'IT_Student_1' });
    await wait(500);

    const bAnon = [...find(b, 'receive_message', 'cp-anon-http'), ...find(b, 'receive_message', 'cp-anon-socket')];
    check('TC-CP03', 'Rò rỉ', 'SV khác nhận tin ẩn danh trực tiếp (HTTP + socket)', 'socket B', '2 tin, không kèm danh tính, isMine=false', bAnon.length === 2 && bAnon.every((m) => !leaks(m) && m.isMine === false), short(bAnon));
    const aAnon = [...find(a, 'receive_message', 'cp-anon-http'), ...find(a, 'receive_message', 'cp-anon-socket')];
    check('TC-CP04', 'Chuẩn', 'Tác giả nhận mỗi tin đúng 1 lần, isMine=true', 'socket A', '2 tin isMine', aAnon.length === 2 && aAnon.every((m) => m.isMine === true), short(aAnon));
    const guestChat = guest.got.filter((x) => /message|typing/.test(x.ev));
    check('TC-CP05', 'Phân quyền', 'Kết nối không token không nghe được chat', 'socket khách', '0 sự kiện chat', guestChat.length === 0, short(guestChat));
    check('TC-CP06', 'Phân quyền', 'SV không tự vào được kênh quản trị', "join_room 'sys:admins'", 'B không nhận admin_new_message; admin nhận đủ danh tính', find(b, 'admin_new_message').length === 0 && find(adm, 'admin_new_message', 'cp-anon-http')[0]?.user_id === 3, `B=${find(b, 'admin_new_message').length}, ADM=${find(adm, 'admin_new_message').length}`);
    const typing = find(b, 'user_typing');
    check('TC-CP07', 'Rò rỉ', 'Sự kiện đang soạn tin', 'typing kèm MSSV + biệt danh', 'Có sự kiện, không lộ MSSV/biệt danh', typing.length === 1 && !/SVA001|IT_Student/.test(JSON.stringify(typing)), short(typing));

    r = await call('GET', '/api/community/messages/all', { token: B });
    const hist = (r.data.messages || []).filter((m) => /^cp-anon/.test(m.content));
    check('TC-CP08', 'Rò rỉ', 'SV khác tải lại lịch sử có tin ẩn danh', 'GET /messages/all (B)', '2 tin, vẫn ẩn danh', hist.length === 2 && hist.every((m) => !leaks(m) && m.isMine === false && m.user_name === 'Sinh viên ẩn danh'), short(hist));
    const named = (r.data.messages || []).find((m) => m.content === 'cp-named');
    check('TC-CP09', 'Chuẩn', 'Tin thường vẫn hiện tên', 'GET /messages/all (B)', 'Tên thật, isMine=false', named?.user_name === 'QA Student A' && named?.isMine === false, short(named));
    r = await call('GET', '/api/community/messages/all', { token: A });
    const own = (r.data.messages || []).filter((m) => /^cp-/.test(m.content));
    check('TC-CP10', 'Chuẩn', 'Tác giả tải lại vẫn nhận ra tin của mình', 'GET /messages/all (A)', '3 tin isMine=true', own.length === 3 && own.every((m) => m.isMine === true), short(own));
    r = await call('GET', '/api/admin/community/messages?search=cp-anon-http', { token: ADM });
    const adminRow = r.data.messages?.[0];
    check('TC-CP11', 'Chuẩn', 'Admin vẫn thấy người gửi tin ẩn danh để kiểm duyệt', 'GET /admin/community/messages', 'Có MSSV + cờ is_anonymous', adminRow?.student_code === 'SVA001' && adminRow?.is_anonymous === true, short(adminRow));
    r = await call('POST', '/api/community/messages/recall', { token: A, body: { messageId: hist[0]?.id } });
    const r2 = await call('POST', '/api/community/messages/recall', { token: B, body: { messageId: hist[1]?.id } });
    check('TC-CP12', 'IDOR', 'Thu hồi tin ẩn danh: chính chủ được, người khác không', 'A rồi B', '200 / 403', r.status === 200 && r2.status === 403, `${r.status}/${r2.status}`);

    // [CHAT-PRIV2] Cảnh cáo / khóa / mở khóa chỉ tới đúng người
    const PENALTY = /warn|lock/;
    const reset = () => clients.forEach((c) => { c.got.length = 0; });
    const others = () => [guest, b, adm].flatMap((c) => c.got.filter((x) => PENALTY.test(x.ev)));
    reset();
    r = await call('POST', '/api/community/user/warn', { token: ADM, body: { userId: 3, userName: 'QA Student A', reason: 'cp-ly-do' } });
    await wait(200);
    check('TC-CP13', 'Rò rỉ', 'Cảnh cáo A: người khác không nhận tên/lý do', 'POST /user/warn', 'Khách, B, admin: 0 sự kiện', r.status === 200 && others().length === 0, short(others()));
    check('TC-CP14', 'Chuẩn', 'A nhận cảnh cáo, userId là MSSV để app nhận ra', 'socket A', 'admin_warning_received + user_warned', find(a, 'admin_warning_received')[0]?.userId === 'SVA001' && find(a, 'user_warned')[0]?.reason === 'cp-ly-do', short(a.got));
    reset();
    r = await call('POST', '/api/community/user/lock', { token: ADM, body: { userId: 3, userName: 'QA Student A', duration: '1h', reason: 'cp-khoa' } });
    r = await call('POST', '/api/community/user/unlock', { token: ADM, body: { userId: 3, userName: 'QA Student A' } });
    await wait(200);
    check('TC-CP15', 'Rò rỉ', 'Khóa rồi mở khóa A: chỉ A nhận', 'POST /user/lock, /user/unlock', 'A nhận user_locked + user_unlocked, người khác 0', others().length === 0 && find(a, 'user_locked')[0]?.userId === 'SVA001' && find(a, 'user_unlocked').length === 1, short({ a: a.got, others: others() }));
    reset();
    b.s.emit('admin_warn_user', { targetUserId: 3, reason: 'giả mạo' });
    adm.s.emit('admin_warn_user', { targetUserId: 'SVA001', reason: 'cp-socket' });
    await wait(300);
    const viaSocket = find(a, 'admin_warning_received');
    check('TC-CP16', 'Phân quyền', 'Cảnh cáo qua socket: SV giả mạo bị bỏ qua, admin tới đúng A', 'admin_warn_user', 'A nhận 1 (của admin), người khác 0', viaSocket.length === 1 && viaSocket[0].reason === 'cp-socket' && others().length === 0, short(viaSocket));
    await q(`UPDATE users SET warning_count = 0, warning_reason = NULL, last_warning_reason = NULL WHERE id = 3`);
  } finally {
    clients.forEach((c) => c.s.disconnect());
    app.set('io', oldIo);
    io.close();
    await q(`DELETE FROM community_messages WHERE content LIKE 'cp-%'`);
  }
}

// [MT-A2][MT-A3] Hai trường: tài khoản trường 1 không đọc, không sửa, không nhận được gì của trường 2 và ngược lại
const MARK = 'ZZT2'; // có trong mọi dòng dữ liệu của trường 2; API trả về chuỗi này cho trường 1 là lộ
async function runSchoolIsolation({ ADM, A, B }) {
  const { SCHOOL_TABLES } = require(path.join(SERVER, 'config', 'migrations'));
  const hash = MARK.padEnd(64, '0');
  const one = async (sql, p) => (await q(sql, p))[0].id;
  // Id của trường 2 bắt đầu từ 900001 để không trùng số với dòng nào của trường 1 (trùng thì lệnh xóa hợp lệ sẽ xóa nhầm dữ liệu mẫu)
  const seqs = await q(`SELECT s.relname AS seq, t.relname AS tbl, a.attname AS col FROM pg_class s JOIN pg_depend d ON d.objid = s.oid AND d.deptype IN ('a', 'i') JOIN pg_class t ON t.oid = d.refobjid JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid WHERE s.relkind = 'S' AND t.relnamespace = 'public'::regnamespace`);
  for (const x of seqs) await q(`SELECT setval('public.${x.seq}', 900000)`);
  // Khóa/ngành/môn trùng hẳn với trường 1 để thử trường hợp dễ lẫn nhất
  await q(`INSERT INTO faculty_majors (major_code, major_name, school_id) VALUES ('MTCHUNG', 'Ngành trùng tên', 1) ON CONFLICT DO NOTHING`);
  const s = await one(`INSERT INTO schools (code, name) VALUES ('MTB', 'Trường ${MARK}') RETURNING id`);
  await q(`INSERT INTO school_email_domains (school_id, domain) VALUES ($1, 'sv.truong2.edu.vn')`, [s]);
  const user = (email, role, code) => one(
    `INSERT INTO users (email, name, role, student_code, class_name, cohort, faculty, zalo_id, xp_points, is_active, is_verified, verification_status, school_id)
     VALUES ($1, '${MARK} ' || $2::text, $2, $3, 'HTTT2311', 'K23', 'Hệ Thống Thông Tin', $1, 999999, true, true, 'approved', $4) RETURNING id`, [email, role, code, s]);
  const sv = await user('mt-sv@sv.truong2.edu.vn', 'student', 'SVA001'); // trùng MSSV với SV A của trường 1
  const ad = await user('mt-ad@sv.truong2.edu.vn', 'super_admin', 'MTAD');
  const pend = await one(`INSERT INTO users (email, name, role, is_active, verification_status, school_id) VALUES ('mt-gv@sv.truong2.edu.vn', '${MARK} gv', 'teacher', false, 'pending', $1) RETURNING id`, [s]);
  const major = await one(`INSERT INTO faculty_majors (major_code, major_name, school_id) VALUES ('MTCHUNG', 'Ngành trùng tên', $1) RETURNING id`, [s]);
  await q(`INSERT INTO faculty_majors (major_code, major_name, school_id) VALUES ('${MARK}', '${MARK}', $1)`, [s]);
  const cohort = await one(`INSERT INTO academic_cohorts (cohort_code, admission_year, school_id) VALUES ('${MARK}', 2023, $1) RETURNING id`, [s]);
  const plan = await one(`INSERT INTO curriculum_plans (cohort, class_name, academic_year, semester_index, semester_name, subject_code, subject_name, school_id) VALUES ('K23', 'HTTT2311', '2025-2026', 1, 'HK1', 'MT1', '${MARK} mon', $1) RETURNING id`, [s]);
  const sched = await one(`INSERT INTO schedules (schedule_scope, class_name, cohort, faculty_major, title, day_of_week, start_period, end_period, curriculum_plan_id, school_id) VALUES ('academic', 'HTTT2311', 'K23', 'Hệ Thống Thông Tin', '${MARK} lich', 2, 1, 3, $1, $2) RETURNING id`, [plan, s]);
  await q(`INSERT INTO schedules (schedule_scope, user_id, title, specific_date, school_id) VALUES ('personal', $1, '${MARK} rieng', CURRENT_DATE, $2)`, [sv, s]);
  const lib = await one(`INSERT INTO admin_library_resources (faculty_majors, subject_name, resource_type, title, school_id) VALUES (ARRAY['Hệ Thống Thông Tin'], '${MARK} mon', 'doc', '${MARK} tai lieu', $1) RETURNING id`, [s]);
  const ques = await one(`INSERT INTO questions (subject, question, options, answer, chunk_hash, school_id) VALUES ('Cơ sở dữ liệu', '${MARK} cau hoi', '["A. ${MARK}","B. b","C. c","D. d"]', 'A', $2, $1) RETURNING id`, [s, hash]);
  await q(`INSERT INTO questions (subject, question, options, answer, school_id) VALUES ('Cơ sở dữ liệu', '${MARK} cau hoi 2', '["A. ${MARK}","B. b","C. c","D. d"]', 'A', $1)`, [s]);
  const exam = await one(`INSERT INTO exam_tests (title, subject_name, school_id) VALUES ('${MARK} de', 'Cơ sở dữ liệu', $1) RETURNING id`, [s]);
  await q(`INSERT INTO exam_test_items (exam_id, question_id) VALUES ($1, $2)`, [exam, ques]);
  await q(`INSERT INTO doc_index (doc_key, visibility, title, doc_hash, school_id) VALUES ('lib:' || $1::int, 'public', '${MARK}', $2, $3)`, [lib, hash, s]);
  await q(`INSERT INTO doc_chunks (doc_key, position, chunk_hash) VALUES ('lib:' || $1::int, 0, $2)`, [lib, hash]);
  await q(`INSERT INTO chunk_texts (chunk_hash, text, school_id) VALUES ($1, '${MARK} doan', $2)`, [hash, s]);
  const msg = await one(`INSERT INTO community_messages (user_id, content, school_id) VALUES ($1, '${MARK} tin', $2) RETURNING id`, [sv, s]);
  await q(`INSERT INTO admin_audit_logs (actor_id, actor_name, actor_role, action, school_id) VALUES ($1, '${MARK}', 'super_admin', '${MARK}', $2)`, [ad, s]);
  await q(`INSERT INTO system_ai_settings (daily_token_limit_per_user, enable_ai_global, school_id) VALUES (777, true, $1)`, [s]);
  await q(`INSERT INTO ai_tasks (id, user_id, feature_id, content_hash, doc_name, status, result_data, school_id) VALUES ('mt-task', $1, 'summary', $2, '${MARK}', 'done', '"${MARK}"', $3)`, [sv, hash, s]);
  await q(`INSERT INTO user_documents (id, user_id, name, content) VALUES ('mt-doc', $1, '${MARK}', '${MARK} noi dung')`, [sv]);
  await q(`INSERT INTO student_course_grades (user_id, subject_code, subject_name) VALUES ($1, 'MT1', '${MARK}')`, [sv]);
  const tl = await one(`INSERT INTO learning_timelines (user_id, subject, goal_level, timeline_date, time_slot, task_type, title) VALUES ($1, '${MARK}', 'kha', CURRENT_DATE, '08:00', 'quiz', '${MARK}') RETURNING id`, [sv]);
  await q(`INSERT INTO streak_logs (user_id, activity_date) VALUES ($1, CURRENT_DATE)`, [sv]);
  await q(`INSERT INTO quiz_answer_attempts (user_id, question_id, subject, is_correct) VALUES ($1, $2, '${MARK}', true)`, [sv, ques]);
  await q(`INSERT INTO ai_token_logs (user_id, feature_type, total_tokens) VALUES ($1, '${MARK}', 123456)`, [sv]);
  await q(`INSERT INTO user_avatars (user_id, mime, data) VALUES ($1, 'image/png', '\\x00')`, [sv]);
  db.clearSchoolCache();
  const SV2 = tok(sv), AD2 = tok(ad, 'super_admin');

  // --- 1. Thẳng ở PostgreSQL: từng bảng ---
  await q(`INSERT INTO schedule_classes (schedule_id, class_name, curriculum_plan_id) VALUES ($1, '${MARK}', $2)`, [sched, plan]);
  await q(`INSERT INTO student_courses (user_id, subject_name, class_name) VALUES ($1, '${MARK}', '${MARK}')`, [sv]);
  await q(`INSERT INTO student_notifications (user_id, schedule_id, type, title, body) VALUES ($1, $2, 'cancelled', '${MARK}', '${MARK}')`, [sv, sched]);
  await q(`INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, 'https://fcm.googleapis.com/${MARK}', 'x', 'x')`, [sv]);
  const byUser = ['student_notifications', 'push_subscriptions', 'student_courses', 'student_course_grades', 'learning_timelines', 'streak_logs', 'quiz_answer_attempts', 'ai_token_logs', 'user_documents', 'user_avatars'];
  const foreign = {
    ...Object.fromEntries(SCHOOL_TABLES.map((t) => [t, `school_id = ${s}`])),
    ...Object.fromEntries(byUser.map((t) => [t, `user_id = ${sv}`])),
    exam_test_items: `exam_id = ${exam}`, schedule_classes: `schedule_id = ${sched}`, doc_chunks: `doc_key = 'lib:${lib}'`,
  };
  const count = async (school, t) => Number((await db.runAsSchool(school, () => db.query(`SELECT COUNT(*) AS n FROM ${t} WHERE ${foreign[t]}`))).rows[0].n);
  const seen = [], hidden = [], touched = [];
  for (const t of Object.keys(foreign)) {
    if (await count(1, t)) seen.push(t);
    if (!(await count(s, t))) hidden.push(t);
    const del = await db.runAsSchool(1, () => db.query(`DELETE FROM ${t} WHERE ${foreign[t]}`));
    if (del.rowCount) touched.push(t);
  }
  check('TC-IS01', 'Phân quyền', 'PostgreSQL: trường 1 đọc/xóa dòng của trường 2', '27 bảng', 'Không thấy, không xóa được; trường 2 thấy đủ', Object.keys(foreign).length === 27 && !seen.length && !hidden.length && !touched.length, short({ seen, hidden, touched }));
  const code = (school, sql, p) => db.runAsSchool(school, () => db.query(sql, p)).then(() => null, (e) => e.code);
  const forged = [
    await code(1, `INSERT INTO faculty_majors (major_code, major_name, school_id) VALUES ('X', 'X', $1)`, [s]),
    await code(1, `UPDATE faculty_majors SET school_id = $1 WHERE major_code = 'MTCHUNG'`, [s]),
    await code(1, `INSERT INTO streak_logs (user_id, activity_date) VALUES ($1, '2020-01-01')`, [sv]),
    await code(1, `INSERT INTO schedules (user_id, title) VALUES ($1, 'x')`, [sv]),
    await code(1, `INSERT INTO community_messages (user_id, content) VALUES ($1, 'x')`, [sv]),
    await code(1, `UPDATE schools SET name = 'x'`),
    await code(1, `SELECT * FROM school_email_domains`),
  ];
  check('TC-IS02', 'Phân quyền', 'PostgreSQL: trường 1 ghi dòng mang mã trường 2 / gắn vào SV trường 2 / sửa bảng trường', '7 câu lệnh', 'Đều bị chặn (42501)', forged.every((c) => c === '42501'), short(forged));
  const none = await db.runAsSchool(0, () => db.query(`SELECT (SELECT COUNT(*) FROM users)::int + (SELECT COUNT(*) FROM questions)::int AS n`));
  // Chạy ngoài mọi request: async context mới, không có phạm vi
  const noScope = await new Promise((ok) => { outsideScope(() => db.query('SELECT 1').then(() => ok('đã chạy'), (e) => ok(e.message))); });
  check('TC-IS03', 'Biên', 'Truy vấn quên gắn trường / không xác định được trường', 'db.query', 'Báo lỗi / 0 dòng', /chưa gắn với trường/.test(noScope) && none.rows[0].n === 0, `${noScope} / ${none.rows[0].n}`);
  const open = await q(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity`);
  check('TC-IS04', 'Phân quyền', 'Mọi bảng đều bật chặn theo trường (bắt bảng mới bị bỏ quên)', 'pg_class', '0 bảng', open.length === 0, short(open));
  // Nhiều truy vấn đan xen trên cùng nhóm kết nối: mã trường không được lẫn
  const mixed = await Promise.all(Array.from({ length: 200 }, (_, i) => {
    const id = i % 2 ? 1 : s;
    return db.runAsSchool(id, async () => {
      const r = await db.query(`SELECT public.app_school_id() AS id, (SELECT COUNT(*) FROM users WHERE school_id <> $1)::int AS other, current_user AS u`, [id]);
      return r.rows[0].id === id && r.rows[0].other === 0 && r.rows[0].u === 'tuna_app';
    });
  }));
  const after = await pool.query(`SELECT current_user AS u, current_setting('app.school_id', true) AS s`);
  check('TC-IS05', 'Bấm trùng', '200 truy vấn đan xen của 2 trường', 'runAsSchool x200', 'Đúng trường, trả kết nối sạch', mixed.every(Boolean) && after.rows[0].u !== 'tuna_app' && !after.rows[0].s, short({ sai: mixed.filter((x) => !x).length, after: after.rows[0] }));

  // --- 2. Mọi API, bằng tài khoản trường 1 với id của trường 2 ---
  const routes = [];
  for (const [base, router] of API) for (const l of router.stack) if (l.route) {
    for (const p of [].concat(l.route.path)) for (const m of Object.keys(l.route.methods)) routes.push({ m: m.toUpperCase(), p: base + p });
  }
  const snapshot = async () => {
    const out = {};
    for (const t of Object.keys(foreign)) out[t] = (await q(`SELECT md5(string_agg(x::text, '|' ORDER BY x::text)) AS h FROM ${t} x WHERE ${foreign[t]}`))[0].h;
    return out;
  };
  const ids = [...new Set([sv, pend, major, cohort, plan, sched, lib, ques, exam, msg, tl, 'mt-doc', 'mt-task', 'SVA001', 'HTTT2311'])];
  const fill = (p, id) => p.replace(/\{[^}]*\}/g, '').replace(/:([A-Za-z]+)/g, (_, k) => encodeURIComponent(/category/i.test(k) ? 'all' : /userId/i.test(k) ? sv : id));
  const query = `search=zzt2&userId=${sv}&user_id=${sv}&libraryId=${lib}&examId=${exam}&class_name=HTTT2311&className=HTTT2311&cohort=K23&limit=200`;
  const leaks = [], five = [];
  let reads = 0;
  for (const { m, p } of routes.filter((r) => r.m === 'GET')) {
    for (const id of /:(?!category|userId)/.test(p) ? ids : [0]) for (const token of [ADM, A, undefined]) for (const qs of [query, '']) {
      const r = await call('GET', `${fill(p, id)}?${qs}`, { token });
      reads += 1;
      if (JSON.stringify(r.data).includes(MARK)) leaks.push(`${p} ${id}`);
      if (r.status >= 500) five.push(`${p} ${r.status}`);
    }
  }
  check('TC-IS06', 'Rò rỉ', 'Mọi API đọc, bằng admin/SV trường 1 và khách, với id của trường 2', `${reads} lượt GET`, 'Không có dữ liệu trường 2, không lỗi 500', reads > 100 && !leaks.length && !five.length, short({ reads, leaks: [...new Set(leaks)], five: [...new Set(five)] }));

  const before = await snapshot();
  const leaks2 = [];
  let writes = 0;
  for (const { m, p } of routes.filter((r) => r.m !== 'GET')) {
    for (const id of /:(?!category|userId)/.test(p) ? ids : [sv, msg, major]) for (const token of [ADM, A]) {
      const body = {
        id, ids: [id, msg], userId: sv, user_id: sv, targetUserId: sv, studentId: sv, userIds: [sv], messageId: msg, deleteMessageId: msg, messageIds: [msg], libraryId: lib, examId: exam,
        docId: 'mt-doc', questionId: ques, questionIds: [ques], question_ids: [ques], results: [{ questionId: ques, isCorrect: true, selected: 'A' }], email: 'mt-gv@sv.truong2.edu.vn',
        fullName: 'x', name: 'x', studentCode: 'SVA001', className: 'HTTT2311', class_name: 'HTTT2311', cohort: 'K23', faculty: 'Hệ Thống Thông Tin', major_code: 'MTCHUNG', major_name: 'Ngành trùng tên',
        title: 'x', subject: 'x', status: 'approved', action: 'approve', isApprove: true, role: 'teacher', reason: 'x', duration: '1h', newPassword: 'matkhau-thu-123', enabled: false, content: 'x', scope: 'group',
      };
      const r = await call(m, fill(p, id), { token, body });
      writes += 1;
      if (JSON.stringify(r.data).includes(MARK)) leaks2.push(`${m} ${p}`);
    }
  }
  const now = await snapshot();
  const changed = Object.keys(before).filter((t) => before[t] !== now[t]);
  check('TC-IS07', 'IDOR', 'Mọi API ghi, bằng admin/SV trường 1 với id của trường 2', `${writes} lượt ghi`, '23 bảng của trường 2 không đổi, không lộ', writes > 100 && !changed.length && !leaks2.length, short({ writes, changed, leaks: [...new Set(leaks2)] }));

  // --- 3. Trường 2 vẫn dùng được bình thường, không thấy trường 1 ---
  let r = await call('GET', '/api/community/messages/all', { token: SV2 });
  check('TC-IS08', 'Chuẩn', 'SV trường 2 đọc chat', 'GET /messages/all', 'Chỉ 1 tin của trường mình', r.data.messages?.length === 1 && r.data.messages[0].isMine, short(r.data.messages?.map((x) => x.content)));
  r = await call('GET', '/api/majors', { token: AD2 });
  const codes = (r.data.data || r.data.majors || r.data || []).map((x) => x.major_code || x.code);
  check('TC-IS09', 'Chuẩn', 'Admin trường 2 xem ngành', 'GET /majors', 'Đúng 2 ngành của mình', codes.length === 2 && codes.includes(MARK), short(codes));
  r = await call('GET', '/api/admin/users?limit=200', { token: AD2 });
  check('TC-IS10', 'Rò rỉ', 'Super admin trường 2 xem người dùng', 'GET /admin/users', 'Không có SV trường 1', r.status === 200 && JSON.stringify(r.data).includes(MARK) && !/QA Student|@student\.ctuet/.test(JSON.stringify(r.data)), short(r.data));
  const syncBoth = await Promise.all([[A, 1], [SV2, s]].map(([token]) => call('POST', '/api/questions/from-document', { token, body: { kind: 'quiz', content: 'Cùng một nội dung ôn tập về khóa ngoại. '.repeat(20), count: 1 } })));
  const keys = await q(`SELECT school_id FROM doc_index WHERE doc_key LIKE 'content:%' AND doc_hash = (SELECT doc_hash FROM doc_index WHERE doc_key LIKE 'content:${s}:%' LIMIT 1)`);
  check('TC-IS11', 'Bấm trùng', 'Hai trường gửi cùng một nội dung tài liệu', 'POST /questions/from-document x2', 'Mỗi trường một bản, không đụng khóa', keys.length === 2 && syncBoth.every((x) => x.status !== 500), short({ keys, st: syncBoth.map((x) => x.status) }));
  const upsert = async (school) => db.runAsSchool(school, async () => {
    const run = (sql) => db.query(sql).then(() => null, (e) => e.code);
    return [await run(`INSERT INTO chunk_texts (chunk_hash, text) VALUES ('${'c'.repeat(64)}', 'x') ON CONFLICT (school_id, chunk_hash) DO NOTHING`),
      await run(`INSERT INTO questions (subject, question, options, answer) VALUES ('MT', 'mt-chung', '[]', 'A') ON CONFLICT (school_id, subject, question) DO NOTHING`),
      await run(`INSERT INTO academic_cohorts (cohort_code, admission_year) VALUES ('MTK', 2023) ON CONFLICT (school_id, cohort_code) DO NOTHING`)];
  });
  const ups = [...(await upsert(1)), ...(await upsert(s)), ...(await upsert(s))];
  const [rowsBoth] = await q(`SELECT COUNT(*)::int AS n FROM academic_cohorts WHERE cohort_code = 'MTK'`);
  check('TC-IS12', 'Biên', 'Hai trường trùng khóa/câu hỏi/đoạn tài liệu', 'INSERT ... ON CONFLICT', 'Không lỗi, mỗi trường một dòng', ups.every((x) => x === null) && rowsBoth.n === 2, short({ ups, n: rowsBoth.n }));
  // Tải file: thư viện multer từng làm mất phạm vi trường
  const form = new FormData();
  form.append('file', new Blob([Buffer.alloc(400 * 1024, 65)]), 'thu.xlsx');
  form.append('target_major', 'Ngành trùng tên'); form.append('target_cohort', 'K23');
  const lost = scopeErrors.length;
  for (const p of ['/api/curriculum/upload-excel', '/api/schedules/admin/upload-excel']) await fetch(`http://127.0.0.1:${PORT}${p}`, { method: 'POST', headers: { Authorization: 'Bearer ' + ADM }, body: form });
  const afterUpload = await new Promise((ok) => {
    const probe = express();
    probe.use(optionalAuth);
    probe.post('/', db.keepScope(require('multer')().single('file')), async (_req, res) => res.json({ id: await db.currentSchoolId().catch((e) => e.message) }));
    const srv = probe.listen(0, '127.0.0.1', async () => {
      const x = await fetch(`http://127.0.0.1:${srv.address().port}/`, { method: 'POST', headers: { Authorization: 'Bearer ' + ADM }, body: form });
      ok((await x.json()).id); srv.close();
    });
  });
  check('TC-IS13', 'Biên', 'Tải tệp 400KB lên xong vẫn đúng trường', 'multer + keepScope', 'Trường 1, không lỗi mất phạm vi', afterUpload === 1 && scopeErrors.length === lost, short({ afterUpload, loi: scopeErrors.slice(lost) }));

  // --- 4. Đăng nhập ---
  r = await call('GET', '/api/majors');
  const guestRows = JSON.stringify(r.data).includes('Ngành trùng tên');
  check('TC-IS14', 'Biên', 'Khách khi có 2 trường', 'GET /majors không token', 'Không đoán trường, danh sách rỗng', r.status === 200 && !guestRows, short(r.data));
  const g2 = async (email, body = {}) => {
    process.env.GOOGLE_CLIENT_ID = 'qa-web-client.apps.googleusercontent.com';
    googleAuth.verify = async (t) => JSON.parse(String(t).slice(5));
    try { return await call('POST', '/api/auth/student-google-login', { body: { credential: gtok(email), ...body } }); }
    finally { googleAuth.verify = realVerify; delete process.env.GOOGLE_CLIENT_ID; }
  };
  const m2 = await g2('mt-moi@sv.truong2.edu.vn');
  check('TC-IS15', 'Chuẩn', 'SV mới của trường 2 đăng nhập Google lần đầu', 'POST /student-google-login', 'needsProfile, nhận ra đúng trường 2 (tên trường 2)', m2.status === 200 && m2.data.needsProfile === true && String(m2.data.profile?.schoolName).includes(MARK), short(m2.data));
  r = await g2('mt-moi@sv.truong2.edu.vn', { userCode: 'SVB002', name: 'MT' });
  const [u2] = await q(`SELECT school_id FROM users WHERE email = 'mt-moi@sv.truong2.edu.vn'`);
  check('TC-IS16', 'Biên', 'SV trường 2 có MSSV trùng SV trường 1', 'userCode=SVB002', '200, tài khoản thuộc trường 2 (MSSV chỉ cần không trùng trong trường)', r.status === 200 && r.data.user?.student_code === 'SVB002' && u2?.school_id === s, short({ st: r.status, u2 }));
  const bad = [];
  for (const e of ['mt-x@la.edu.vn', 'mt-x@ctuet.edu.vn', 'mt-x@fakectuet.edu.vn', 'mt-x@ctuet.edu.vn.evil.com']) bad.push((await g2(e, { userCode: 'MTX1', name: 'X' })).status);
  check('TC-IS17', 'Phân quyền', 'Email lạ hoặc giả đuôi trường', '4 email', 'Đều 400 hoặc 429 (giới hạn), không tạo tài khoản', bad[0] === 400 && bad.every((x) => x === 400 || x === 429) && !(await q(`SELECT 1 FROM users WHERE email LIKE 'mt-x@%'`)).length, short(bad));
  await q(`UPDATE users SET password_hash = $1 WHERE id = $2`, [await require('bcryptjs').hash('matkhau-t2', 4), ad]);
  await q(`UPDATE users SET student_code = 'MTAD' WHERE id = 2`); // cùng tên tài khoản ở trường 1
  const amb = await call('POST', '/api/auth/admin-password-login', { body: { account: 'MTAD', password: 'matkhau-t2' } });
  const byMail = await call('POST', '/api/auth/admin-password-login', { body: { account: 'mt-ad@sv.truong2.edu.vn', password: 'matkhau-t2' } });
  check('TC-IS18', 'Phân quyền', 'Hai trường trùng tên tài khoản quản trị', 'admin-password-login', 'Tên: yêu cầu dùng email; email: vào được', amb.status === 400 && byMail.status === 200, `${amb.status}/${byMail.status}`);

  // --- 5. Chat trực tiếp ---
  const { Server } = require('socket.io');
  const { io: connect } = require('socket.io-client');
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const hs = require('http').createServer();
  const io = new Server(hs);
  require(path.join(SERVER, 'sockets', 'chat.socket'))(io);
  await new Promise((ok) => hs.listen(0, '127.0.0.1', ok));
  const oldIo = app.get('io'); app.set('io', io);
  const clients = [];
  const join = async (token) => {
    const c = { got: [], s: connect(`http://127.0.0.1:${hs.address().port}`, { auth: { token }, transports: ['websocket'], forceNew: true }) };
    clients.push(c);
    c.s.onAny((ev, data) => c.got.push({ ev, data }));
    await new Promise((ok, fail) => { c.s.on('connect', ok); c.s.on('connect_error', fail); });
    for (const cat of ['all', `sys:members:${s}`, `sys:admins:${s}`, `chat:${s}:all`]) c.s.emit('join_room', { category: cat });
    return c;
  };
  try {
    const guest = await join(), b = await join(B), adm = await join(ADM), sv2 = await join(SV2), ad2 = await join(AD2);
    await wait(300);
    const reset = () => clients.forEach((c) => { c.got.length = 0; });
    const total = (...cs) => cs.reduce((n, c) => n + c.got.length, 0);
    const has = (c, ev) => c.got.some((x) => x.ev === ev);
    reset();
    sv2.s.emit('typing', { category: 'all' });
    sv2.s.emit('send_message', { category: 'all', content: 'mt-live', userName: 'x' });
    await wait(400);
    check('TC-IS19', 'Rò rỉ', 'SV trường 2 nhắn tin trực tiếp', 'socket send_message + typing', 'Trường 2 nhận; trường 1 và khách: 0 sự kiện', has(sv2, 'receive_message') && has(ad2, 'admin_new_message') && has(ad2, 'user_typing') && total(guest, b, adm) === 0, short({ b: b.got, adm: adm.got }));
    const [live] = await q(`SELECT id, school_id FROM community_messages WHERE content = 'mt-live'`);
    reset();
    sv2.s.emit('recall_message', { messageId: live?.id });
    await wait(300);
    check('TC-IS20', 'Rò rỉ', 'Thu hồi tin ở trường 2', 'socket recall_message', 'Chỉ trường 2 nhận', live?.school_id === s && has(ad2, 'message_recalled') && total(guest, b, adm) === 0, short(b.got));
    reset();
    adm.s.emit('admin_warn_user', { targetUserId: sv, reason: 'x' });
    await call('POST', '/api/community/user/warn', { token: ADM, body: { userId: sv, reason: 'x' } });
    await wait(300);
    const [w] = await q(`SELECT warning_count FROM users WHERE id = $1`, [sv]);
    check('TC-IS21', 'IDOR', 'Admin trường 1 cảnh cáo SV trường 2', 'socket + POST /user/warn', 'Không tác dụng, SV không nhận gì', !w.warning_count && total(sv2) === 0, short({ w, got: sv2.got }));
    reset();
    const { notifyProfile } = require(path.join(SERVER, 'sockets', 'chat.socket'));
    await db.runAsSchool(1, () => notifyProfile(io, 4, { status: 'approved', isVerified: true }));
    await wait(200);
    check('TC-IS22', 'Rò rỉ', 'Duyệt hồ sơ SV B', 'notifyProfile', 'B + admin trường 1 nhận; khách và trường 2 không', has(b, 'user_verify_status_4') && !has(b, 'student_profile_updated') && has(adm, 'student_profile_updated') && !has(adm, 'user_verify_status_4') && total(guest, sv2, ad2) === 0, short({ b: b.got, adm: adm.got }));
  } finally {
    clients.forEach((c) => c.s.disconnect());
    app.set('io', oldIo); io.close();
  }

  // --- 6. Tạm ngưng trường ---
  await q(`UPDATE schools SET is_active = false WHERE id = $1`, [s]);
  db.clearSchoolCache();
  const off = await call('GET', '/api/community/messages/all', { token: SV2 });
  const on = await call('GET', '/api/community/messages/all', { token: A });
  check('TC-IS23', 'Phân quyền', 'Tạm ngưng trường 2', 'schools.is_active = false', 'SV trường 2: 401; trường 1 bình thường', off.status === 401 && on.status === 200, `${off.status}/${on.status}`);

  // Dọn: xóa hẳn trường 2
  await q(`DELETE FROM quiz_answer_attempts WHERE user_id IN (SELECT id FROM users WHERE school_id = $1)`, [s]);
  for (const t of ['admin_audit_logs', 'community_messages', 'ai_tasks', 'schedules', 'exam_tests', 'doc_index', 'chunk_texts', 'questions', 'admin_library_resources', 'curriculum_plans', 'academic_cohorts', 'faculty_majors', 'system_ai_settings', 'users']) await q(`DELETE FROM ${t} WHERE school_id = $1`, [s]);
  await q(`DELETE FROM academic_cohorts WHERE cohort_code = 'MTK'`); await q(`DELETE FROM questions WHERE question = 'mt-chung'`);
  await q(`DELETE FROM school_email_domains WHERE school_id = $1`, [s]); await q(`DELETE FROM schools WHERE id = $1`, [s]);
  for (const x of seqs) await q(`SELECT setval('public.${x.seq}', (SELECT COALESCE(MAX(${x.col}), 1) FROM public.${x.tbl}))`);
  db.clearSchoolCache();
  check('TC-IS24', 'Biên', 'Cả bộ test không có truy vấn nào quên gắn trường', 'console.error', '0 lỗi', scopeErrors.length === 0, short(scopeErrors));
}

// [MT-A1] Cấu trúc nhiều trường: áp dụng, chạy lại, chặn sai trường, hoàn tác khi lỗi, gỡ ra
async function runSchoolSchema() {
  const { inspectSchoolSchema, ensureSchoolSchema, revertSchoolSchema, SCHOOL_TABLES } = require(path.join(SERVER, 'config', 'migrations'));
  const fails = async (sql, p) => { try { await q(sql, p); return null; } catch (e) { return e.code; } };
  const newCols = async () => (await q(`SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_schema = 'public' AND column_name IN ('school_id', 'campus_id')`))[0].n;
  const counts = async () => {
    const out = {};
    for (const t of SCHOOL_TABLES) out[t] = (await q(`SELECT COUNT(*)::int AS n FROM ${t}`))[0].n;
    return JSON.stringify(out);
  };
  const clean = async () => {
    await q(`DELETE FROM users WHERE email LIKE 'mt-%'`);
    await q(`DELETE FROM campuses`);
    await q(`DELETE FROM schools WHERE id <> 1`);
  };
  await runSqlFile('a2_go_bo.sql'); // thử A1 trên cấu trúc chưa có A2
  try {
    const st = await inspectSchoolSchema(pool);
    const wrong = [];
    for (const t of SCHOOL_TABLES) if ((await q(`SELECT 1 FROM ${t} WHERE school_id <> 1 LIMIT 1`)).length) wrong.push(t);
    check('TC-MT01', 'Chuẩn', 'A1 đủ, mọi dòng do API hiện tại ghi thuộc CTUT', '14 bảng', 'applied, 0 dòng sai trường', st.applied && !wrong.length, short({ todo: st.todo, wrong }));
    const again = await ensureSchoolSchema(pool);
    check('TC-MT02', 'Bấm trùng', 'Chạy A1 lần hai', 'ensureSchoolSchema', 'Không đổi gì', again.changes.length === 0, short(again));

    const [s2] = await q(`INSERT INTO schools (code, name) VALUES ('MT2', 'Trường thử 2') RETURNING id`);
    const [c2] = await q(`INSERT INTO campuses (school_id, code, name) VALUES ($1, 'CS1', 'Cơ sở 1') RETURNING id`, [s2.id]);
    const wrongCampus = await fails(`UPDATE users SET campus_id = $1 WHERE id = 3`, [c2.id]);
    check('TC-MT03', 'Phân quyền', 'Gán SV trường 1 vào cơ sở của trường 2', 'UPDATE campus_id', 'Bị chặn (23503)', wrongCampus === '23503', wrongCampus);
    const okCampus = await fails(`INSERT INTO users (email, name, school_id, campus_id) VALUES ('mt-1@truong2.test', 'MT', $1, $2)`, [s2.id, c2.id]);
    check('TC-MT04', 'Chuẩn', 'SV trường 2 vào cơ sở của trường 2', 'INSERT users', 'Được', okCampus === null, okCampus);
    const noSchool = await fails(`INSERT INTO users (email, name, school_id) VALUES ('mt-2@x.test', 'MT', 999999)`);
    const delSchool = await fails(`DELETE FROM schools WHERE id = 1`);
    check('TC-MT05', 'Biên', 'Trường không tồn tại / xóa trường còn dữ liệu', 'school_id 999999; DELETE schools 1', 'Cả hai bị chặn', noSchool === '23503' && !!delSchool, `${noSchool}/${delSchool}`);
    const dupDomain = await fails(`INSERT INTO school_email_domains (school_id, domain) VALUES ($1, 'ctuet.edu.vn')`, [s2.id]);
    check('TC-MT06', 'Phân quyền', 'Trường 2 khai lại đuôi email của CTUT', 'INSERT domain', 'Bị chặn (23505)', dupDomain === '23505', dupDomain);
    const refuse = await revertSchoolSchema(pool).then(() => null, (e) => e.message);
    check('TC-MT07', 'Biên', 'Gỡ A1 khi đã có trường 2', 'revertSchoolSchema', 'Từ chối', /Không gỡ được/.test(refuse || ''), refuse);

    await clean();
    const before = await counts();
    await revertSchoolSchema(pool);
    const left = await newCols();
    check('TC-MT08', 'Chuẩn', 'Gỡ A1: hết cột mới, dữ liệu cũ còn nguyên', 'revertSchoolSchema', '0 cột, số dòng không đổi', left === 0 && (await counts()) === before, left);
    // Tạo dữ liệu trùng (CSDL lệch chuẩn) -> phải báo trước và không để lại gì
    await q(`ALTER TABLE academic_cohorts DROP CONSTRAINT academic_cohorts_cohort_code_key`);
    await q(`INSERT INTO academic_cohorts (cohort_code, admission_year) VALUES ('MTX', 2099), ('MTX', 2099)`);
    const dup = await ensureSchoolSchema(pool).then(() => null, (e) => e.message);
    check('TC-MT09', 'Biên', 'CSDL có dữ liệu trùng', 'ensureSchoolSchema', 'Báo bảng bị trùng, không ghi gì', /academic_cohorts có 1 nhóm/.test(dup || '') && (await newCols()) === 0, dup);
    await q(`DELETE FROM academic_cohorts WHERE cohort_code = 'MTX'`);
    await q(`ALTER TABLE academic_cohorts ADD CONSTRAINT academic_cohorts_cohort_code_key UNIQUE (cohort_code)`);
    // Lỗi giữa chừng (tên ràng buộc đã bị một chỉ mục khác chiếm) -> hoàn tác toàn bộ
    await q(`CREATE INDEX chunk_texts_school_hash_key ON chunk_texts (created_at)`);
    const mid = await ensureSchoolSchema(pool).then(() => null, (e) => e.code);
    const [sch] = await q(`SELECT to_regclass('public.schools') AS t`);
    check('TC-MT10', 'Biên', 'Lỗi ở bước cuối cùng', 'ensureSchoolSchema', 'Hoàn tác: không còn bảng/cột mới', !!mid && sch.t === null && (await newCols()) === 0, `${mid}, ${await newCols()} cột`);
    await q(`DROP INDEX chunk_texts_school_hash_key`);
    const both = await Promise.all([ensureSchoolSchema(pool), ensureSchoolSchema(pool)]).then((x) => x.map((y) => y.changes.length), (e) => e.message);
    check('TC-MT11', 'Bấm trùng', 'Hai người chạy A1 cùng lúc', 'ensureSchoolSchema x2', 'Một lần đổi, một lần không', Array.isArray(both) && both.filter((n) => n === 0).length === 1 && (await counts()) === before, short(both));
  } finally {
    await q(`DROP INDEX IF EXISTS chunk_texts_school_hash_key`).catch(() => {});
    await ensureSchoolSchema(pool);
    await clean();
    await runSqlFile('a2_tach_du_lieu.sql');
    await runSqlFile('a2_truoc_khi_them_truong.sql');
    await runSqlFile('b1_lop_ghep_mon_hoc.sql');
    await runSqlFile('b4_bao_nghi_thong_bao.sql');
    await runSqlFile('b5_nhac_lich_doi_lich.sql');
  }
}

// Dựng bảng nếu CSDL kiểm thử còn trống (chạy nhiều lượt để vượt thứ tự khoá ngoại)
const runSqlFile = (name) => pool.query(require('fs').readFileSync(path.join(SERVER, 'scripts', name), 'utf8'));
const ensureSchoolSplit = async () => { await runSqlFile('a2_tach_du_lieu.sql'); await runSqlFile('a2_truoc_khi_them_truong.sql'); await runSqlFile('b1_lop_ghep_mon_hoc.sql'); await runSqlFile('b4_bao_nghi_thong_bao.sql'); await runSqlFile('b5_nhac_lich_doi_lich.sql'); };
async function ensureSchema() {
  const { ensureCommunitySchema, ensureAvatarSchema, ensureQuestionBankSchema, ensurePerformanceIndexes, ensureSchoolSchema } = require(path.join(SERVER, 'config', 'migrations'));
  const { rows } = await pool.query(`SELECT to_regclass('public.users') AS t`);
  if (rows[0].t) { await ensureCommunitySchema(pool); await ensureAvatarSchema(pool); await ensureQuestionBankSchema(pool); await ensurePerformanceIndexes(pool); await ensureSchoolSchema(pool); return ensureSchoolSplit(); }
  const fs = require('fs');
  let pending = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    .split(/;\s*\n/)
    .map((x) => x.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
  for (let pass = 0; pass < 5 && pending.length; pass++) {
    const failed = [];
    for (const stmt of pending) {
      try { await pool.query(stmt); } catch (e) { if (e.code !== '42P07' && e.code !== '42710') failed.push(stmt); }
    }
    pending = failed;
  }
  if (pending.length) throw new Error(`Không dựng được ${pending.length} câu lệnh trong tests/schema.sql`);
  await ensureCommunitySchema(pool);
  await ensureAvatarSchema(pool);
  await ensureQuestionBankSchema(pool);
  await ensurePerformanceIndexes(pool);
  await ensureSchoolSchema(pool);
  await ensureSchoolSplit();
}

// Đào tạo ↔ Học liệu: tests/qa.study.js. 
// Chia phần để chạy song song (mỗi phần một CSDL + một QA_PORT): QA_ONLY=core | chat | modules | modules2 | study | notices. Bỏ trống = chạy hết.
const runStudyCases = require('./qa.study')({ q, call, check, short, tok, PORT });
// Nhập danh sách sinh viên, lịch cá nhân khi chưa duyệt: tests/qa.students.js (chạy cùng phần study)
const runStudents = require('./qa.students')({ q, call, check, short, tok, app, PORT });
// Quét ảnh thời khóa biểu, lưu không trùng: tests/qa.scan.js (chạy cùng phần study)
const runScan = require('./qa.scan')({ q, call, check, short, tok });
const runStudy = async (ctx) => { await runStudyCases(ctx); await runStudents(ctx); await runScan(ctx); };
// Báo nghỉ, học bù, thông báo: tests/qa.notices.js
const runNotices = require('./qa.notices')({ q, call, check, short, tok, app, db });
const runNoticesOnly = async () => { await seed(); await runNotices({ ADM: tok(1, 'super_admin'), GV: tok(2, 'teacher'), SV: tok(3) }); };
const runStudyOnly = async () => { await seed(); await runStudy({ ADM: tok(1, 'super_admin'), GV: tok(2, 'teacher'), SV: tok(3) }); };

// Chạy toàn bộ kịch bản, trả về mảng { id, group, name, input, expected, status, actual }
const runQa = () =>
  new Promise((resolve, reject) => {
    const srv = app.listen(PORT, '127.0.0.1', async () => {
      try {
        await ensureSchema();
        const only = process.env.QA_ONLY;
        if (only === 'study') await runStudyOnly();
        else if (only === 'notices') await runNoticesOnly();
        else if (only === 'chat') { await seed(); await runChat(); }
        else if (only === 'modules') { await seed(); await runModules(); }
        else if (only === 'modules2') { await seed(); await runModules2(); }
        else await run();
        resolve(results);
      } catch (e) {
        console.error('Dừng giữa chừng, các ca hỏng trước đó:', JSON.stringify(results.filter((r) => r.status !== 'Pass'), null, 1));
        reject(e);
      } finally {
        srv.close();
        await pool.end().catch(() => {});
      }
    });
  });

module.exports = { runQa };
