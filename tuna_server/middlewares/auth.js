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

  const decoded = verifyToken(token);
  if (!decoded) return res.status(403).json({ success: false, message: 'Token không hợp lệ hoặc đã hết hạn' });

  req.user = decoded;
  next();
};

// Không bắt buộc: nếu có token hợp lệ thì gắn req.user, nếu không thì bỏ qua
const optionalAuth = (req, res, next) => {
  const token = extractToken(req);
  if (token) {
    const decoded = verifyToken(token);
    if (decoded) req.user = decoded;
  }
  next();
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
const ensureUserExists = async (req, res, next) => {
  const id = Number(req.user?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại!' });
  }
  try {
    const { rows } = await pool.query('SELECT 1 FROM users WHERE id = $1 LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Tài khoản không còn tồn tại, vui lòng đăng nhập lại!' });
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

module.exports = {
  JWT_SECRET,
  ADMIN_ROLES,
  verifyToken,
  authenticateToken,
  optionalAuth,
  requireRole,
  requireUser,
  requireAdmin,
  requireSuperAdmin,
  getAuthUserId,
  isAdminToken,
};
