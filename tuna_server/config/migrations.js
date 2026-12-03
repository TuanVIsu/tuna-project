// config/migrations.js
// [A4] Cấu trúc cho ảnh đại diện tự tải lên (chạy lúc server khởi động, an toàn khi chạy nhiều lần).
// Ảnh lưu trong CSDL (bảng user_avatars) vì ổ đĩa của Render bị xóa sau mỗi lần deploy.
// users.avatar KHÔNG bị đụng tới (trang Admin vẫn đọc cột này như cũ); app sinh viên dùng users.avatar_version.
const ensureAvatarSchema = (pool) =>
  pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_version BIGINT;
    -- [KH1] Khóa tuyển sinh do SV tự chọn (dạng K23), Admin duyệt xác nhận
    ALTER TABLE users ADD COLUMN IF NOT EXISTS cohort VARCHAR(20);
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

module.exports = { ensureAvatarSchema, ensureQuestionBankSchema, ensurePerformanceIndexes };
