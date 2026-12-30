// middlewares/auth.js
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// [Bảo mật] Không còn giá trị dự phòng hardcode: thiếu JWT_SECRET thì dừng khởi động
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('[SECURITY] Thiếu biến môi trường JWT_SECRET. Server dừng khởi động để tránh ký token bằng khóa yếu.');
}
if (JWT_SECRET.length < 32) {
  console.warn('⚠️ [SECURITY] JWT_SECRET nên dài tối thiểu 32 ký tự ngẫu nhiên.');
}

const ADMIN_ROLES = ['teacher', 'super_admin'];

// [S-1] Phiên sinh viên: 30 ngày, tự gia hạn khi còn dưới 7 ngày mà người dùng vẫn đang dùng app
const STUDENT_SESSION = '30d';
const RENEW_WHEN_LEFT_SEC = 7 * 24 * 60 * 60;
const RENEWED_TOKEN_HEADER = 'X-Renewed-Token';
const SESSION_EXPIRED = { success: false, code: 'SESSION_EXPIRED', message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại!' };

const signStudentToken = (u) =>
  jwt.sign(
    { id: u.id, role: u.role, studentCode: u.student_code, email: u.email },
    JWT_SECRET,
    { expiresIn: STUDENT_SESSION }
  );

const extractToken = (req) => {
  const header = req.headers['authorization'] || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token || token === 'null' || token === 'undefined') return null;
  return token;
};

const verifyToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return null;
  }
};

// Bắt buộc đăng nhập
const authenticateToken = (req, res, next) => {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ success: false, message: 'Chưa đăng nhập' });

  // [S-2] Token hết hạn / sai chữ ký là "chưa xác thực" -> 401 (trước đây 403, app không phân biệt được với "không có quyền")
  const decoded = verifyToken(token);
  if (!decoded) return res.status(401).json(SESSION_EXPIRED);

  req.user = decoded;
  next();
};

// Không bắt buộc: nếu có token hợp lệ thì gắn req.user, nếu không thì bỏ qua
// [MT-A2] Đồng thời gắn request với trường của tài khoản (khách: trường duy nhất) — mọi truy vấn CSDL phía sau chỉ thấy trường đó
const optionalAuth = (req, res, next) => {
  const token = extractToken(req);
  if (token) {
    const decoded = verifyToken(token);
    if (decoded) req.user = decoded;
  }
  pool.runAsUser(req.user?.id, next);
};

// Kiểm tra vai trò trực tiếp từ CSDL (phòng trường hợp tài khoản bị khóa/hạ quyền sau khi cấp token)
const requireRole = (...roles) => async (req, res, next) => {
  if (!req.user?.id) return res.status(401).json({ success: false, message: 'Chưa đăng nhập' });
  try {
    const { rows } = await pool.query(
      `SELECT id, role, name, COALESCE(is_active, true) AS is_active, verification_status
       FROM users WHERE id = $1 LIMIT 1`,
      [req.user.id]
    );
    const u = rows[0];
    const pendingOrRejected = u && ADMIN_ROLES.includes(u.role) && ['pending', 'rejected'].includes(u.verification_status);
    if (!u || !u.is_active || pendingOrRejected || !roles.includes(u.role)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện thao tác này!' });
    }
    req.user.role = u.role;
    req.user.name = req.user.name || u.name;
    next();
  } catch (err) {
    next(err);
  }
};

// [P3] Token còn hạn nhưng tài khoản đã bị xóa → 401 (trước đây lọt vào route và gây lỗi 500 khóa ngoại)
// [S-1] Sinh viên còn đang dùng app mà phiên sắp hết (< 7 ngày) -> gửi kèm token mới ở header X-Renewed-Token
const ensureUserExists = async (req, res, next) => {
  const id = Number(req.user?.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(401).json(SESSION_EXPIRED);
  try {
    const { rows } = await pool.query('SELECT id, role, student_code, email FROM users WHERE id = $1 LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(401).json({ ...SESSION_EXPIRED, message: 'Tài khoản không còn tồn tại, vui lòng đăng nhập lại!' });
    }
    const u = rows[0];
    const secondsLeft = Number(req.user.exp) - Math.floor(Date.now() / 1000);
    if (u.role === 'student' && req.user.role === 'student' && secondsLeft > 0 && secondsLeft < RENEW_WHEN_LEFT_SEC) {
      res.setHeader(RENEWED_TOKEN_HEADER, signStudentToken(u));
    }
    next();
  } catch (err) {
    next(err);
  }
};

const requireUser = [authenticateToken, ensureUserExists];
const requireAdmin = [authenticateToken, requireRole(...ADMIN_ROLES)];
const requireSuperAdmin = [authenticateToken, requireRole('super_admin')];

// Lấy user id (INTEGER) duy nhất từ JWT — KHÔNG tin header x-user-id / body / query do client gửi
const getAuthUserId = (req) => {
  const id = Number(req.user?.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const isAdminToken = (req) => ADMIN_ROLES.includes(req.user?.role);

// [PF1] Quản trị hệ thống (người vận hành TUNA, quản lý MỌI trường) = super_admin có email nằm trong
// biến môi trường PLATFORM_ADMIN_EMAILS (cách nhau dấu phẩy). Không cấp được qua giao diện hay CSDL.
// Email đọc lại từ CSDL mỗi lần, không tin email trong token.
const platformAdminEmails = () =>
  new Set(
    String(process.env.PLATFORM_ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
const isPlatformEmail = (email) => !!email && platformAdminEmails().has(String(email).trim().toLowerCase());

const platformCheck = async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT email FROM users WHERE id = $1 LIMIT 1`, [req.user.id]);
    if (!isPlatformEmail(rows[0]?.email)) {
      return res.status(403).json({ success: false, message: 'Chỉ quản trị hệ thống mới thực hiện được thao tác này!' });
    }
    req.user.email = rows[0].email;
    next();
  } catch (err) {
    next(err);
  }
};
const requirePlatformAdmin = [...requireSuperAdmin, platformCheck];

module.exports = {
  signStudentToken,
  RENEWED_TOKEN_HEADER,
  JWT_SECRET,
  ADMIN_ROLES,
  verifyToken,
  authenticateToken,
  optionalAuth,
  requireRole,
  requireUser,
  requireAdmin,
  requireSuperAdmin,
  requirePlatformAdmin,
  isPlatformEmail,
  getAuthUserId,
  isAdminToken,
};
