// config/db.js
const { Pool } = require('pg');

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: {
        rejectUnauthorized: false,
      },
    }
  : {
      user: process.env.DB_USER || 'postgres',
      host: process.env.DB_HOST || 'localhost',
      database: process.env.DB_NAME || 'tuna_project_db',
      password: process.env.DB_PASSWORD,
      port: Number(process.env.DB_PORT) || 5432,
    };

const pool = new Pool(poolConfig);

// [DB-ERR1] Kết nối đang rảnh trong pool bị DB/mạng cắt (Supabase bảo trì, khởi động lại, 57P01…) phát sự kiện 'error'.
// Không có listener thì Node coi là lỗi chưa xử lý và tắt cả server. Ghi log rồi bỏ qua: pool tự loại kết nối hỏng
// và mở kết nối mới ở truy vấn sau. Chỉ ghi code + message (không in cấu hình chứa mật khẩu).
pool.on('error', (err) => {
  console.error(`⚠️ [PostgreSQL] Kết nối rảnh bị ngắt (${err.code || 'no-code'}): ${err.message}`);
});

pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Lỗi kết nối PostgreSQL:', err.message);
  } else {
    console.log('✅ Đã kết nối thành công đến PostgreSQL database!');
    release();
  }
});

// ---------------------------------------------------------------------------
// [MT-A2] Mỗi truy vấn chỉ thấy dữ liệu của MỘT trường.
// Server biết trường từ tài khoản trong JWT (không tin app gửi lên), rồi PostgreSQL chặn bằng Row Level Security:
// truy vấn chạy trong giao dịch với vai trò tuna_app + app.school_id (xem scripts/a2_tach_du_lieu.sql).
// Truy vấn không thuộc phạm vi nào -> báo lỗi, không trả dữ liệu.
// ---------------------------------------------------------------------------
const { AsyncLocalStorage, AsyncResource } = require('async_hooks');

const NO_SCHOOL = 0; // không trường nào có mã 0 -> không thấy dữ liệu
const PLATFORM = Symbol('platform');
const USER_TTL_MS = 5 * 60 * 1000;
const GUEST_TTL_MS = 60 * 1000;
const MAX_CACHED_USERS = 20000;

const scopeStore = new AsyncLocalStorage();
const userSchools = new Map();
let guestSchool = { id: NO_SCHOOL, until: 0 };

// Trường của một tài khoản; tài khoản không tồn tại hoặc trường đã tạm ngưng -> NO_SCHOOL
const schoolOfUser = async (userId) => {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return NO_SCHOOL;
  const hit = userSchools.get(id);
  if (hit && hit.until > Date.now()) return hit.schoolId;
  const { rows } = await pool.query(
    `SELECT u.school_id FROM public.users u JOIN public.schools s ON s.id = u.school_id AND s.is_active WHERE u.id = $1`,
    [id]
  );
  if (!rows[0]) { userSchools.delete(id); return NO_SCHOOL; }
  if (userSchools.size >= MAX_CACHED_USERS) userSchools.clear();
  userSchools.set(id, { schoolId: rows[0].school_id, until: Date.now() + USER_TTL_MS });
  return rows[0].school_id;
};

// Khách chưa đăng nhập: chỉ có một trường thì xem được phần công khai của trường đó; nhiều trường thì không đoán
const schoolOfGuest = async () => {
  if (guestSchool.until > Date.now()) return guestSchool.id;
  const { rows } = await pool.query(`SELECT id FROM public.schools WHERE is_active LIMIT 2`);
  guestSchool = { id: rows.length === 1 ? rows[0].id : NO_SCHOOL, until: Date.now() + GUEST_TTL_MS };
  return guestSchool.id;
};

// Gọi khi thêm/tạm ngưng trường để không phải chờ hết hạn nhớ tạm
const clearSchoolCache = () => {
  userSchools.clear();
  guestSchool = { id: NO_SCHOOL, until: 0 };
};

// Chỉ tra trường khi có truy vấn đầu tiên (trang không dùng CSDL như /health không bị chậm hay lỗi theo)
const lazyScope = (find) => {
  let found = null;
  return () => {
    if (!found) found = find().catch((err) => { found = null; throw err; });
    return found;
  };
};
const runAsUser = (userId, fn) => scopeStore.run(lazyScope(() => (userId ? schoolOfUser(userId) : schoolOfGuest())), fn);
const runAsSchool = (schoolId, fn) => {
  if (!Number.isInteger(schoolId) || schoolId < 0) throw new Error('Mã trường không hợp lệ');
  return scopeStore.run(async () => schoolId, fn);
};
// CHỈ dùng khi chưa biết trường (đăng nhập, tra email): thấy dữ liệu mọi trường
const runAsPlatform = (fn) => scopeStore.run(async () => PLATFORM, fn);

const currentScope = () => {
  const scope = scopeStore.getStore();
  if (!scope) return Promise.reject(new Error('[MT-A2] Truy vấn CSDL chưa gắn với trường nào'));
  return scope();
};

const openScope = (client, schoolId) =>
  client.query(`BEGIN; SET LOCAL ROLE tuna_app; SET LOCAL app.school_id = '${Number(schoolId)}'`);

const isPlainSelect = (text) => typeof text === 'string' && /^\s*SELECT\b/i.test(text) && !/\bFOR\s+(NO\s+KEY\s+)?UPDATE\b/i.test(text);

const scopedQuery = async (text, params) => {
  const schoolId = await currentScope();
  if (schoolId === PLATFORM) return pool.query(text, params);
  const client = await pool.connect();
  let result;
  try {
    await openScope(client, schoolId);
    result = await client.query(text, params);
  } catch (err) {
    await client.query('ROLLBACK').then(() => client.release(), (e) => client.release(e));
    throw err;
  }
  const finished = client.query('COMMIT').then(() => client.release(), (e) => { client.release(e); throw e; });
  if (isPlainSelect(text)) finished.catch(() => {}); // chỉ đọc: không bắt người dùng chờ COMMIT
  else await finished;
  return result;
};

const scopedConnect = async () => {
  const schoolId = await currentScope();
  const client = await pool.connect();
  if (schoolId === PLATFORM) return client;
  let open = false;
  const query = async (text, params) => {
    const command = typeof text === 'string' ? text.trim().replace(/;$/, '').toUpperCase() : '';
    if (command === 'BEGIN') { open = true; return openScope(client, schoolId); }
    if (command === 'COMMIT' || command === 'ROLLBACK') {
      const r = await client.query(command);
      open = false;
      return r;
    }
    if (open) return client.query(text, params);
    // Truy vấn lẻ ngoài BEGIN/COMMIT vẫn phải gắn với trường
    try {
      await openScope(client, schoolId);
      const r = await client.query(text, params);
      await client.query('COMMIT');
      return r;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    }
  };
  // Trả kết nối khi giao dịch còn mở -> hủy kết nối để không lẫn sang yêu cầu khác
  return { query, release: (err) => client.release(err || open) };
};

// Một số thư viện (multer) gọi next() từ luồng đọc dữ liệu nên làm mất phạm vi -> giữ lại
const keepScope = (middleware) => (req, res, next) => middleware(req, res, AsyncResource.bind(next));

const currentSchoolId = async () => {
  const id = await currentScope();
  return id === PLATFORM ? null : id;
};

// Trả về câu báo lỗi nếu CSDL chưa có bước A2; lỗi mạng thì ném ra như bình thường
const schoolSetupProblem = async () => {
  try {
    await runAsSchool(NO_SCHOOL, () => scopedQuery(`SELECT public.app_school_id(), (SELECT COUNT(*) FROM public.users) AS n`));
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
         AND NOT c.relrowsecurity AND to_regrole('tuna_app') IS NOT NULL AND has_table_privilege('tuna_app', c.oid, 'SELECT')`
    );
    if (rows[0].n) return `Có ${rows[0].n} bảng chưa bật chặn theo trường`;
    // [B1] Bảng/cột của buổi học nhiều lớp, môn học ghép, học liệu nhiều ngành
    await runAsSchool(NO_SCHOOL, () => scopedQuery(
      `SELECT (SELECT COUNT(*) FROM public.schedule_classes) + (SELECT COUNT(*) FROM public.student_courses)
            + (SELECT COUNT(related_codes) FROM public.admin_library_resources) + (SELECT COUNT(related_codes) + COUNT(faculty_majors) FROM public.exam_tests) AS n`
    )).catch((err) => { throw Object.assign(err, { message: `${err.message} (thiếu scripts/b1_lop_ghep_mon_hoc.sql)` }); });
    // [B4] Báo nghỉ, buổi học bù, thông báo cho sinh viên
    await runAsSchool(NO_SCHOOL, () => scopedQuery(
      `SELECT (SELECT COUNT(cancelled_at) + COUNT(cancel_reason) + COUNT(cancelled_by) + COUNT(makeup_of) FROM public.schedules)
            + (SELECT COUNT(*) FROM public.student_notifications) + (SELECT COUNT(*) FROM public.push_subscriptions) AS n`
    )).catch((err) => { throw Object.assign(err, { message: `${err.message} (thiếu scripts/b4_bao_nghi_thong_bao.sql)` }); });
    // [B5] Nhắc lịch thi, giữ chuỗi, báo đổi lịch
    const { rows: b5 } = await pool.query(
      `SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_notifications_type_check' AND pg_get_constraintdef(oid) LIKE '%exam%')
          AND to_regclass('public.student_notifications_exam_once') IS NOT NULL
          AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'push_subscriptions' AND column_name = 'streak_reminded_on') AS ok`
    );
    if (!b5[0].ok) return 'thiếu scripts/b5_nhac_lich_doi_lich.sql';
    return null;
  } catch (err) {
    // 22023: chưa có vai trò; 42501: chưa cấp quyền; 42883/42P01/42703: thiếu hàm/bảng/cột
    if (['22023', '42501', '42883', '42P01', '42703'].includes(err.code)) return err.message;
    throw err;
  }
};

module.exports = {
  query: scopedQuery,
  connect: scopedConnect,
  end: () => pool.end(),
  platform: pool, // kết nối gốc: chỉ cho migration/kiểm thử, KHÔNG dùng trong route
  runAsUser,
  runAsSchool,
  runAsPlatform,
  keepScope,
  schoolOfUser,
  clearSchoolCache,
  currentSchoolId,
  schoolSetupProblem,
};
