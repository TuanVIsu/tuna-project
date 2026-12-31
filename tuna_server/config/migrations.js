// config/migrations.js
// [A4] Cấu trúc cho ảnh đại diện tự tải lên (chạy lúc server khởi động, an toàn khi chạy nhiều lần).
// Ảnh lưu trong CSDL (bảng user_avatars) vì ổ đĩa của Render bị xóa sau mỗi lần deploy.
// users.avatar KHÔNG bị đụng tới (trang Admin vẫn đọc cột này như cũ); app sinh viên dùng users.avatar_version.
const ensureAvatarSchema = (pool) =>
  pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_version BIGINT;
    -- [KH1] Khóa tuyển sinh do SV tự chọn (dạng K23), Admin duyệt xác nhận
    ALTER TABLE users ADD COLUMN IF NOT EXISTS cohort VARCHAR(20);
    -- [HS1] Yêu cầu sửa hồ sơ của SV đã duyệt, chờ Admin quyết định (utils/profileRequest.js)
    ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_request JSONB;
    -- [RST1] otp_code giữ dấu "admin xin đặt lại mật khẩu" RESET_REQ (9 ký tự); cột cũ VARCHAR(6) làm lỗi 500.
    -- Nới độ dài varchar không ghi lại bảng; chỉ chạy khi cột còn ngắn hơn 20.
    DO $$ BEGIN
      IF (SELECT character_maximum_length FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'otp_code') < 20 THEN
        ALTER TABLE users ALTER COLUMN otp_code TYPE VARCHAR(20);
      END IF;
    END $$;
    CREATE TABLE IF NOT EXISTS user_avatars (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mime VARCHAR(20) NOT NULL,
      data BYTEA NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

// [Q1] Ngân hàng câu hỏi theo ĐOẠN tài liệu (an toàn khi chạy nhiều lần; chỉ THÊM bảng/cột, không sửa dữ liệu cũ).
//  - doc_index : mỗi tài liệu (của SV "user:<id>", học liệu admin "lib:<id>", nội dung gửi thẳng "content:<hash>")
//  - doc_chunks: tài liệu gồm những đoạn nào (hash đoạn + vị trí). Câu hỏi gắn với HASH ĐOẠN, không gắn với tài liệu,
//                nên tài liệu khác có cùng đoạn dùng lại được, và tài liệu đổi nội dung chỉ cần đổi danh sách đoạn.
//  - chunk_texts: nội dung chữ của đoạn thuộc tài liệu CÔNG KHAI (học liệu admin) để sinh câu chạy nền.
//                Đoạn của tài liệu riêng của SV KHÔNG lưu ở đây.
//  - questions : thêm chunk_hash, kind (quiz/flashcard), prompt_version, status, visibility, origin, report_count.
//                Câu cũ giữ nguyên (origin 'legacy', visibility 'public' như trước).
const ensureQuestionBankSchema = (pool) =>
  pool.query(`
    CREATE TABLE IF NOT EXISTS doc_index (
      doc_key VARCHAR(160) PRIMARY KEY,
      owner_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      visibility VARCHAR(10) NOT NULL DEFAULT 'private',
      title VARCHAR(255),
      subject VARCHAR(150),
      doc_hash CHAR(64) NOT NULL,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS doc_chunks (
      doc_key VARCHAR(160) NOT NULL REFERENCES doc_index(doc_key) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      chunk_hash CHAR(64) NOT NULL,
      char_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (doc_key, position)
    );
    CREATE INDEX IF NOT EXISTS idx_doc_chunks_hash ON doc_chunks (chunk_hash);
    CREATE TABLE IF NOT EXISTS chunk_texts (
      chunk_hash CHAR(64) PRIMARY KEY,
      text TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS chunk_hash CHAR(64);
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS kind VARCHAR(16) NOT NULL DEFAULT 'quiz';
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS prompt_version INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active';
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS visibility VARCHAR(10) NOT NULL DEFAULT 'public';
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS origin VARCHAR(16) NOT NULL DEFAULT 'legacy';
    ALTER TABLE questions ADD COLUMN IF NOT EXISTS report_count INTEGER NOT NULL DEFAULT 0;
    CREATE INDEX IF NOT EXISTS idx_questions_chunk ON questions (chunk_hash, kind, difficulty) WHERE chunk_hash IS NOT NULL;
  `);

// [IDX1] Chỉ mục cho 2 truy vấn chạy thường xuyên:
//  - lịch sử làm bài của 1 SV (bài hằng ngày: đoạn đã nắm, bậc độ khó, câu đã làm)
//  - token đã dùng trong ngày của 1 người (kiểm tra hạn mức mỗi lần gọi AI)
// Chỉ tạo khi chưa có (CSDL thật đã tạo tay bằng CONCURRENTLY) -> có rồi thì không đụng tới bảng, không khóa ghi.
const PERFORMANCE_INDEXES = [
  ['idx_attempts_user_question', 'CREATE INDEX IF NOT EXISTS idx_attempts_user_question ON quiz_answer_attempts (user_id, question_id)'],
  ['idx_token_logs_user_time', 'CREATE INDEX IF NOT EXISTS idx_token_logs_user_time ON ai_token_logs (user_id, created_at)'],
  // [EX2] tìm đề chứa một câu hỏi (khóa duy nhất hiện có bắt đầu bằng exam_id nên không dùng được)
  ['idx_exam_items_question', 'CREATE INDEX IF NOT EXISTS idx_exam_items_question ON exam_test_items (question_id)'],
];
const ensurePerformanceIndexes = async (pool) => {
  const created = [];
  for (const [name, sql] of PERFORMANCE_INDEXES) {
    const { rows } = await pool.query(`SELECT to_regclass($1) AS idx`, [`public.${name}`]);
    if (rows[0].idx) continue;
    await pool.query(sql);
    created.push(name);
  }
  return created;
};

// [CHAT-PRIV1] Cờ tin ẩn danh (chỉ THÊM cột). Tin cũ không có thông tin này nên nhận mặc định FALSE.
const ensureCommunitySchema = (pool) =>
  pool.query(`ALTER TABLE community_messages ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT FALSE`);

// ---------------------------------------------------------------------------
// [MT-A1] Nền tảng nhiều trường. KHÔNG tự chạy lúc server khởi động: chạy bằng scripts/migrate-schools.js sau khi sao lưu.
// Chỉ THÊM bảng/cột/ràng buộc; dữ liệu hiện có thuộc trường số 1 (CTUT). Ràng buộc "không trùng toàn hệ thống" cũ
// vẫn giữ vì code hiện tại còn dùng trong ON CONFLICT -> CHƯA thêm được trường thứ hai cho tới khi xong đợt A2, A3.
// ---------------------------------------------------------------------------
const FIRST_SCHOOL = { id: 1, code: 'CTUT', name: 'Trường Đại học Kỹ thuật - Công nghệ Cần Thơ', shortName: 'CTUT', domain: 'ctuet.edu.vn' };

const SCHOOL_TABLES = [
  'users', 'faculty_majors', 'academic_cohorts', 'curriculum_plans', 'schedules', 'admin_library_resources', 'questions',
  'exam_tests', 'doc_index', 'chunk_texts', 'community_messages', 'admin_audit_logs', 'system_ai_settings', 'ai_tasks',
];
const CAMPUS_TABLES = ['users', 'schedules'];
// [bảng, tên ràng buộc, các cột không được trùng trong cùng một trường]
const SCHOOL_UNIQUES = [
  ['users', 'users_school_student_code_key', ['student_code']],
  ['faculty_majors', 'faculty_majors_school_code_key', ['major_code']],
  ['faculty_majors', 'faculty_majors_school_name_key', ['major_name']],
  ['academic_cohorts', 'academic_cohorts_school_code_key', ['cohort_code']],
  ['curriculum_plans', 'curriculum_plans_school_record_key', ['class_name', 'cohort', 'semester_index', 'subject_code']],
  ['questions', 'questions_school_content_key', ['subject', 'question']],
  ['chunk_texts', 'chunk_texts_school_hash_key', ['chunk_hash']],
];

const hasConstraint = async (db, table, name) =>
  (await db.query(`SELECT 1 FROM pg_constraint WHERE conname = $1 AND conrelid = to_regclass($2)`, [name, `public.${table}`])).rows.length > 0;

// Chỉ ĐỌC. problems rỗng nghĩa là áp dụng được; applied cho biết A1 đã có đủ hay chưa.
const inspectSchoolSchema = async (db) => {
  const problems = [];
  const { rows: cols } = await db.query(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`
  );
  const has = (t, c) => cols.some((x) => x.table_name === t && (!c || x.column_name === c));

  for (const t of SCHOOL_TABLES) if (!has(t)) problems.push(`Thiếu bảng ${t}`);
  for (const [t, , keys] of SCHOOL_UNIQUES) {
    if (!has(t)) continue;
    const missing = keys.filter((c) => !has(t, c));
    if (missing.length) { problems.push(`Bảng ${t} thiếu cột ${missing.join(', ')}`); continue; }
    // Chỉ đếm số nhóm trùng, không in giá trị (có thể là MSSV)
    const { rows } = await db.query(
      `SELECT COUNT(*)::int AS n FROM (
         SELECT 1 FROM public.${t} WHERE ${keys.map((c) => `${c} IS NOT NULL`).join(' AND ')}
         GROUP BY ${[...(has(t, 'school_id') ? ['school_id'] : []), ...keys].join(', ')} HAVING COUNT(*) > 1) d`
    );
    if (rows[0].n) problems.push(`Bảng ${t} có ${rows[0].n} nhóm dữ liệu trùng (${keys.join(' + ')})`);
  }

  const todo = [];
  for (const t of ['schools', 'campuses', 'school_email_domains']) if (!has(t)) todo.push(`tạo bảng ${t}`);
  for (const t of SCHOOL_TABLES) if (!has(t, 'school_id')) todo.push(`${t}: thêm school_id`);
  for (const t of CAMPUS_TABLES) if (!has(t, 'campus_id')) todo.push(`${t}: thêm campus_id`);
  for (const [t, name] of SCHOOL_UNIQUES) if (!(await hasConstraint(db, t, name))) todo.push(`${t}: thêm ràng buộc ${name}`);
  return { problems, todo, applied: todo.length === 0 };
};

// Chạy fn trong MỘT giao dịch; lỗi ở đâu cũng hoàn tác toàn bộ. Chờ khóa quá 10 giây thì bỏ, không treo app đang chạy.
const inSchoolTransaction = async (pool, fn) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '10s'`);
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('tuna_school_schema'))`);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

const ensureSchoolSchema = (pool) =>
  inSchoolTransaction(pool, async (client) => {
    const before = await inspectSchoolSchema(client);
    if (before.problems.length) throw new Error(`Chưa áp dụng được: ${before.problems.join('; ')}`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schools (
        id SERIAL PRIMARY KEY,
        code VARCHAR(20) NOT NULL UNIQUE,
        name VARCHAR(255) NOT NULL,
        short_name VARCHAR(50),
        logo_url TEXT,
        primary_color VARCHAR(20),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS public.campuses (
        id SERIAL PRIMARY KEY,
        school_id INTEGER NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
        code VARCHAR(20) NOT NULL,
        name VARCHAR(255) NOT NULL,
        address TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        CONSTRAINT campuses_school_code_key UNIQUE (school_id, code),
        CONSTRAINT campuses_id_school_key UNIQUE (id, school_id)
      );
      CREATE TABLE IF NOT EXISTS public.school_email_domains (
        id SERIAL PRIMARY KEY,
        school_id INTEGER NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
        domain VARCHAR(255) NOT NULL UNIQUE CHECK (domain = LOWER(domain)),
        include_subdomains BOOLEAN NOT NULL DEFAULT FALSE
      );
    `);

    const s = FIRST_SCHOOL;
    await client.query(
      `INSERT INTO public.schools (id, code, name, short_name) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
      [s.id, s.code, s.name, s.shortName]
    );
    const { rows } = await client.query(`SELECT code FROM public.schools WHERE id = $1`, [s.id]);
    if (rows[0]?.code !== s.code) throw new Error(`Trường số ${s.id} không phải ${s.code}, dừng để không gán nhầm dữ liệu`);
    await client.query(`SELECT setval(pg_get_serial_sequence('public.schools', 'id'), (SELECT MAX(id) FROM public.schools))`);
    await client.query(
      `INSERT INTO public.school_email_domains (school_id, domain, include_subdomains) VALUES ($1, $2, TRUE) ON CONFLICT (domain) DO NOTHING`,
      [s.id, s.domain]
    );

    for (const t of SCHOOL_TABLES) {
      await client.query(
        `ALTER TABLE public.${t} ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT ${s.id}
           CONSTRAINT ${t}_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT`
      );
    }
    for (const t of CAMPUS_TABLES) {
      await client.query(`ALTER TABLE public.${t} ADD COLUMN IF NOT EXISTS campus_id INTEGER`);
      // Khóa ngoại 2 cột: cơ sở phải thuộc đúng trường của dòng đó
      if (!(await hasConstraint(client, t, `${t}_campus_school_fkey`))) {
        await client.query(
          `ALTER TABLE public.${t} ADD CONSTRAINT ${t}_campus_school_fkey
             FOREIGN KEY (campus_id, school_id) REFERENCES public.campuses (id, school_id) ON DELETE RESTRICT`
        );
      }
    }
    for (const [t, name, keys] of SCHOOL_UNIQUES) {
      if (!(await hasConstraint(client, t, name))) {
        await client.query(`ALTER TABLE public.${t} ADD CONSTRAINT ${name} UNIQUE (school_id, ${keys.join(', ')})`);
      }
    }

    const after = await inspectSchoolSchema(client);
    if (!after.applied) throw new Error(`Còn thiếu sau khi chạy: ${after.todo.join('; ')}`);
    return { changes: before.todo };
  });

// Gỡ A1. Từ chối khi đã có trường khác hoặc cơ sở, vì lúc đó gỡ là mất dữ liệu.
const revertSchoolSchema = (pool) =>
  inSchoolTransaction(pool, async (client) => {
    const { rows: t } = await client.query(`SELECT to_regclass('public.schools') AS s, to_regclass('public.campuses') AS c`);
    if (!t[0].s) return { reverted: false };
    const { rows } = await client.query(
      `SELECT (SELECT COUNT(*) FROM public.schools WHERE id <> $1)::int AS schools, (SELECT COUNT(*) FROM public.campuses)::int AS campuses`,
      [FIRST_SCHOOL.id]
    );
    if (rows[0].schools || rows[0].campuses) {
      throw new Error(`Không gỡ được: đang có ${rows[0].schools} trường khác và ${rows[0].campuses} cơ sở`);
    }
    // Bỏ cột thì ràng buộc và khóa ngoại dùng cột đó tự mất theo
    for (const name of CAMPUS_TABLES) await client.query(`ALTER TABLE public.${name} DROP COLUMN IF EXISTS campus_id`);
    for (const name of SCHOOL_TABLES) await client.query(`ALTER TABLE public.${name} DROP COLUMN IF EXISTS school_id`);
    await client.query(`DROP TABLE public.school_email_domains, public.campuses, public.schools`);
    return { reverted: true };
  });

module.exports = {
  ensureCommunitySchema, ensureAvatarSchema, ensureQuestionBankSchema, ensurePerformanceIndexes,
  inspectSchoolSchema, ensureSchoolSchema, revertSchoolSchema, SCHOOL_TABLES,
};
