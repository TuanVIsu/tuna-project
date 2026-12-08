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

module.exports = pool;
