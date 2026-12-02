// config/migrations.js
// [A4] Cấu trúc cho ảnh đại diện tự tải lên (chạy lúc server khởi động, an toàn khi chạy nhiều lần).
// Ảnh lưu trong CSDL (bảng user_avatars) vì ổ đĩa của Render bị xóa sau mỗi lần deploy.
// users.avatar KHÔNG bị đụng tới (trang Admin vẫn đọc cột này như cũ); app sinh viên dùng users.avatar_version.
const ensureAvatarSchema = (pool) =>
  pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_version BIGINT;
    CREATE TABLE IF NOT EXISTS user_avatars (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mime VARCHAR(20) NOT NULL,
      data BYTEA NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

module.exports = { ensureAvatarSchema };
