// tuna_server/server.js
require('dotenv').config();
// [AI-GEO1] Ưu tiên IPv4 cho mọi kết nối ra ngoài (Gemini, DB, email). Node 18+ giữ thứ tự DNS trả về nên có thể
// đi IPv6 trước; Gemini hay nhận nhầm vị trí dải IPv6 của nhà cung cấp máy chủ -> "User location is not supported".
// Không có IPv4 thì Node vẫn thử IPv6 nên không chặn kết nối nào.
require('dns').setDefaultResultOrder('ipv4first');
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const isProduction = process.env.NODE_ENV === 'production';

// Chạy sau proxy của Render: cần để req.ip đúng (phục vụ giới hạn tần suất)
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Middleware xác thực (nạp sớm để kiểm tra JWT_SECRET ngay khi khởi động)
const { optionalAuth } = require('./middlewares/auth');

// Khởi tạo kết nối PostgreSQL pool
const pool = require('./config/db');

// TỰ ĐỘNG ĐỒNG BỘ CẤU TRÚC KHI KHỞI ĐỘNG (AN TOÀN CHO SCHEMA SUPABASE)
// Trong khối IIFE tự động kiểm tra CSDL ở server.js:
(async () => {
  try {
    await pool.platform.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS email VARCHAR(255),
      ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS lock_until TIMESTAMP WITH TIME ZONE DEFAULT NULL,
      ADD COLUMN IF NOT EXISTS lock_reason TEXT DEFAULT NULL,
      ADD COLUMN IF NOT EXISTS warning_count INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS warning_reason TEXT DEFAULT NULL,
      ADD COLUMN IF NOT EXISTS last_warning_reason TEXT DEFAULT NULL;

      -- 👉 BỔ SUNG CỘT CHO FACULTY_MAJORS:
      ALTER TABLE faculty_majors 
      ADD COLUMN IF NOT EXISTS total_years INTEGER DEFAULT 4,
      ADD COLUMN IF NOT EXISTS semesters_per_year INTEGER DEFAULT 3,
      ADD COLUMN IF NOT EXISTS total_credits_required INTEGER DEFAULT 130,
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
    `);

    console.log("✅ [PostgreSQL Schema Check] Đồng bộ kết nối cơ sở dữ liệu thành công!");
  } catch (err) {
    console.warn("⚠️ [PostgreSQL Schema Warning]:", err.message);
  }
})();

// [A4] Bảng ảnh đại diện (chạy riêng để lỗi ở khối trên không chặn khối này và ngược lại)
require('./config/migrations')
  .ensureAvatarSchema(pool.platform)
  .catch((err) => console.warn('⚠️ [PostgreSQL Schema Warning] avatar:', err.message));

// [CHAT-PRIV1] Cột is_anonymous của tin nhắn cộng đồng
require('./config/migrations')
  .ensureCommunitySchema(pool.platform)
  .catch((err) => console.warn('⚠️ [PostgreSQL Schema Warning] community:', err.message));

// [Q1] Ngân hàng câu hỏi theo đoạn tài liệu
require('./config/migrations')
  .ensureQuestionBankSchema(pool.platform)
  .catch((err) => console.warn('⚠️ [PostgreSQL Schema Warning] question bank:', err.message));

// [IDX1] Chỉ mục lịch sử làm bài + nhật ký token (chỉ tạo khi chưa có)
require('./config/migrations')
  .ensurePerformanceIndexes(pool.platform)
  .catch((err) => console.warn('⚠️ [PostgreSQL Schema Warning] indexes:', err.message));

// Hàm kiểm tra nguồn gốc truy cập (CORS whitelist)
// Có thể khai báo thêm domain qua biến môi trường ALLOWED_ORIGINS (phân tách bằng dấu phẩy),
// ví dụ: ALLOWED_ORIGINS=https://tuna-admin.onrender.com,https://admin.example.com
const EXTRA_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);
// Mặc định vẫn cho phép *.onrender.com để không làm gián đoạn bản admin đang triển khai.
// Khi đã khai báo ALLOWED_ORIGINS, đặt ALLOW_ONRENDER_ORIGINS=false để siết chặt hơn.
const ALLOW_ONRENDER = process.env.ALLOW_ONRENDER_ORIGINS !== 'false';

const isOriginAllowed = (origin) => {
  if (!origin) return true; // request không qua trình duyệt (app native, server-to-server)
  if (EXTRA_ORIGINS.includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  if (ALLOW_ONRENDER && /^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(origin)) return true;
  return false;
};

// 1. Cấu hình Socket.IO với CORS Whitelist
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      callback(null, isOriginAllowed(origin));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    credentials: true,
  },
});

app.set('io', io);

// 2. Cấu hình CORS chuẩn cho Express
const corsOptions = {
  origin: function (origin, callback) {
    callback(null, isOriginAllowed(origin));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'x-user-id',
    'bypass-tunnel-reminder',
    'x-requested-with',
    'Accept'
  ],
  credentials: true,
  optionsSuccessStatus: 200,
  // [S-1] cho app đọc được token gia hạn trả kèm response
  exposedHeaders: ['X-Renewed-Token'],
};

app.use(cors(corsOptions));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Gắn req.user nếu request có JWT hợp lệ (không bắt buộc); các route tự quyết định có yêu cầu đăng nhập hay không
app.use(optionalAuth);

// [Bảo mật] Ở môi trường production, không trả chi tiết lỗi nội bộ (SQL, stack...) cho client với lỗi 5xx
if (isProduction) {
  app.use((req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      // [AI-ERR3] 503 = route cố ý báo "tạm thời chưa phục vụ được" kèm câu tiếng Việt viết sẵn (hết lượt AI, AI tạm dừng,
      // AI không tạo được câu, Google đăng nhập chưa cấu hình) -> giữ nguyên câu. Lỗi bất ngờ (500…) vẫn bị che.
      // Lưu ý: chỉ dùng status(503) với câu viết tay, KHÔNG kèm err.message kỹ thuật.
      if (res.statusCode >= 500 && res.statusCode !== 503 && body && typeof body === 'object') {
        const safeBody = { ...body };
        if ('error' in safeBody) safeBody.error = 'Lỗi máy chủ nội bộ';
        if (typeof safeBody.message === 'string') safeBody.message = 'Lỗi máy chủ nội bộ, vui lòng thử lại sau!';
        return originalJson(safeBody);
      }
      return originalJson(body);
    };
    next();
  });
}

// Trang chủ: báo server đang chạy
app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>TUNA Platform Backend</title>
</head>
<body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc;">
  <div style="text-align: center; padding: 24px; background: white; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
    <h1 style="color: #2563eb; margin-bottom: 8px;">🚀 TUNA Backend</h1>
    <p style="color: #64748b; margin: 0;">Server đang hoạt động bình thường trên Render.</p>
  </div>
</body>
</html>`);
});

// Route Health check
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
// [Bảo mật] Phục vụ file tải lên dưới dạng tải xuống, chặn trình duyệt đoán kiểu nội dung (tránh XSS qua file upload)
app.use('/uploads', express.static(uploadDir, {
  dotfiles: 'deny',
  setHeaders: (res, filePath) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!/\.(png|jpe?g|gif|webp)$/i.test(filePath)) {
      res.setHeader('Content-Disposition', 'attachment');
    }
  },
}));

// Kích hoạt Socket
require('./sockets/chat.socket')(io);

// Khai báo các router
const aiRouter = require('./routes/ai.routes');
const schedulesRouter = require('./routes/schedules.routes');
const streakRouter = require('./routes/streak.routes');
const tasksRouter = require('./routes/tasks.routes');
const usersRoutes = require('./routes/users.routes');

// Đăng ký các router dịch vụ
app.use('/api/admin', require('./routes/admin.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/student', require('./routes/student.routes'));
app.use('/api/documents', require('./routes/documents.routes'));
app.use('/api/tasks', tasksRouter);
app.use('/api/library', require('./routes/library.routes'));
app.use('/api/exams', require('./routes/exams.routes'));
app.use('/api/questions', require('./routes/questions.routes')); // [Q1] ngân hàng câu hỏi theo đoạn tài liệu
app.use('/api/community', require('./routes/community.routes'));
app.use('/api/admin/community', require('./routes/community.routes'));

// Users
app.use('/api/admin/users', usersRoutes);
app.use('/api/users', usersRoutes);

app.use('/api/admin/staff', require('./routes/staff.routes'));
app.use('/api/admin/questions', require('./routes/questionReview.routes')); // [QR1] duyệt câu bị nghi sai
app.use('/api/admin/reports', require('./routes/reports.routes')); // [RP1] báo cáo học tập
app.use('/api/platform', require('./routes/platform.routes')); // [PF1] quản lý trường (quản trị hệ thống)
app.use('/api/curriculum', require('./routes/curriculum.routes'));
app.use('/api/majors', require('./routes/major.routes'));
app.use('/api/courses', require('./routes/courses.routes')); // [GHEP1] môn học ghép (học vượt, học lại, cải thiện)
app.use('/api/notifications', require('./routes/notifications.routes')); // [NGHI2] đăng ký nhận thông báo đẩy
// [D2] Lịch tự học cá nhân — phải khai báo TRƯỚC các router gắn ở '/api' (streak '/:userId' sẽ bắt mất request)
app.use('/api/timelines', require('./routes/timelines.routes'));
// Streak & Leaderboard
app.use('/api/streak', streakRouter);
app.use('/api', streakRouter);

// Schedules
app.use('/api/schedules', schedulesRouter);
app.use('/api', schedulesRouter);

// AI & Daily Quiz Routes
app.use('/api/admin/ai', aiRouter);
app.use('/api/ai', aiRouter);
app.use('/api', aiRouter);

// Middleware xử lý lỗi toàn cục
app.use((err, req, res, next) => {
  console.error('🔥 Server Error Handler:', err);

  // Lỗi upload (sai định dạng, vượt dung lượng) -> 400 với thông điệp rõ ràng
  const isUploadError = err && (err.name === 'MulterError' || /Định dạng file|Chỉ chấp nhận file/.test(err.message || ''));
  if (isUploadError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File vượt quá dung lượng cho phép!' : err.message;
    return res.status(400).json({ success: false, message });
  }

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: status >= 500 && isProduction ? 'Lỗi máy chủ nội bộ' : (err.message || 'Lỗi máy chủ nội bộ'),
  });
});

const PORT = process.env.PORT || 5000;
// [MT-A2] CSDL chưa có lớp chặn theo trường thì không khởi động (Render giữ bản đang chạy).
// Chỉ mất mạng tới CSDL thì vẫn mở cổng như trước, từng truy vấn sẽ tự báo lỗi.
pool.schoolSetupProblem()
  .catch((err) => {
    console.warn('⚠️ [MT-A2] Chưa kiểm tra được CSDL:', err.message);
    return null;
  })
  .then((problem) => {
    if (problem) {
      console.error(`❌ [MT-A2] CSDL chưa sẵn sàng cho bản server này: ${problem}. Hãy chạy lần lượt scripts/a2_tach_du_lieu.sql, b1_lop_ghep_mon_hoc.sql, b4_bao_nghi_thong_bao.sql, b5_nhac_lich_doi_lich.sql (bỏ qua file đã chạy), rồi khởi động lại.`);
      process.exit(1);
    }
    server.listen(PORT, () => {
      console.log(`🚀 Tuna Server đang chạy mượt mà tại port ${PORT}`);
      require('./utils/reminders').startReminders(app.get('io')); // [NHAC1] nhắc lịch thi, giữ chuỗi học
    });
  });