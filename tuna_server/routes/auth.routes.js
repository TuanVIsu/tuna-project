// routes/auth.routes.js
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { JWT_SECRET, signStudentToken } = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/rateLimit');
const { cleanText } = require('../utils/validate');
const googleAuth = require('../utils/googleAuth');

// Cột otp_code chỉ còn dùng làm dấu "admin xin đặt lại mật khẩu" (đăng nhập OTP đã bỏ ở GG-LOGIN1)
const RESET_MARKER = 'RESET_REQ';
// [GG-LOGIN1] MSSV: chữ, số và . _ - (mỗi trường một quy ước, không ép độ dài cố định)
const STUDENT_CODE_REGEX = /^[A-Z0-9._-]{2,30}$/;

const GOOGLE_NOT_CONFIGURED = {
  success: false,
  message: 'Đăng nhập Google tạm thời chưa được cấu hình. Vui lòng liên hệ quản trị hệ thống.',
};

// [MT-A2] Lúc đăng nhập chưa biết người dùng thuộc trường nào nên phải tra trên mọi trường.
// Các câu ghi trong file này vì vậy phải tự nêu school_id.
router.use((req, res, next) => pool.runAsPlatform(next));

// Trường của một email theo đuôi đã khai báo (school_email_domains). include_subdomains: nhận tên miền con
// (student.truong.edu.vn). exactOnParent: nhận cả đuôi gốc (email giảng viên), email sinh viên thì không.
const schoolOfEmail = async (email, { exactOnParent = false } = {}) => {
  const domain = email.split('@')[1] || '';
  const { rows } = await pool.query(
    `SELECT s.id, s.code, s.name FROM school_email_domains d JOIN schools s ON s.id = d.school_id AND s.is_active
     WHERE (d.domain = $1 AND (NOT d.include_subdomains OR $2)) OR (d.include_subdomains AND right($1, length(d.domain) + 1) = '.' || d.domain)
     ORDER BY length(d.domain) DESC LIMIT 1`,
    [domain, exactOnParent]
  );
  return rows[0] || null;
};
const onlySchool = async () => {
  const { rows } = await pool.query(`SELECT id, code, name FROM schools WHERE is_active LIMIT 2`);
  return rows.length === 1 ? rows[0] : null;
};

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// [LOGIN1] Hồ sơ đã được giảng viên duyệt thì "khóa" MSSV/họ tên: đăng nhập không được ghi đè
// (muốn đổi phải sửa ở trang Hồ sơ -> về Chờ duyệt). Cùng điều kiện "Đã duyệt" với ProfileSection.jsx (isApproved).
const isProfileLocked = (u) =>
  !!u && (u.verification_status === 'approved' ||
    (u.is_verified === true && !['pending', 'rejected'].includes(u.verification_status)));

// Giới hạn tần suất các cổng xác thực
const studentLoginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, message: 'Bạn đăng nhập quá nhiều lần, vui lòng thử lại sau ít phút.' });
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10, message: 'Đăng nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút.' });
const requestLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 5 });

const publicStudent = (u) => {
  const { otp_code: _o, otp_expires_at: _e, password_hash: _p, ...safe } = u;
  return safe;
};

// =============================================================================
// 1. [GG-LOGIN1] ĐĂNG NHẬP SINH VIÊN BẰNG GOOGLE (thay cho email + OTP)
// Trường của sinh viên = trường khai đuôi email trong school_email_domains (do quản trị hệ thống khai).
// Lần đầu (chưa có tài khoản hoặc chưa có MSSV): trả needsProfile, chưa tạo gì; client gửi lại cùng
// credential kèm userCode (+ name) thì mới tạo tài khoản thuộc đúng trường, trạng thái Chờ duyệt.
// =============================================================================
router.post('/student-google-login', studentLoginLimiter, async (req, res) => {
  try {
    const { credential, userCode, name } = req.body || {};
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({ success: false, message: 'Thiếu mã xác thực Google!' });
    }
    if (!googleAuth.isConfigured()) {
      console.error('[SECURITY] Thiếu biến môi trường GOOGLE_CLIENT_ID — đã chặn đăng nhập Google.');
      return res.status(503).json(GOOGLE_NOT_CONFIGURED);
    }

    let payload;
    try {
      payload = await googleAuth.verify(credential);
    } catch (err) {
      console.warn('[student-google-login] Token Google không hợp lệ:', err.message);
      return res.status(401).json({ success: false, message: 'Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn, vui lòng thử lại!' });
    }

    const email = normalizeEmail(payload.email);
    if (!email || payload.email_verified !== true) {
      return res.status(401).json({ success: false, message: 'Tài khoản Google này chưa xác minh email!' });
    }
    const googleSub = String(payload.sub || '');
    const googleName = cleanText(payload.name, 100) || null;

    const school = await schoolOfEmail(email);
    if (!school) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng dùng tài khoản Google email sinh viên do trường cấp. Email này chưa thuộc trường nào đang dùng TUNA!',
      });
    }

    const found = await pool.query(`SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1`, [email]);
    let user = found.rows[0] || null;

    if (user && user.role !== 'student') {
      return res.status(400).json({ success: false, message: 'Email này thuộc tài khoản quản trị, vui lòng đăng nhập tại trang Admin!' });
    }
    if (user && user.is_active === false) {
      return res.status(403).json({ success: false, message: 'Tài khoản này đã bị vô hiệu hóa, vui lòng liên hệ nhà trường!' });
    }
    // Email đã gắn với một tài khoản Google khác (vd. trường cấp lại email cho người khác) -> không cho vào thay
    if (user && user.google_id && googleSub && user.google_id !== googleSub) {
      return res.status(403).json({ success: false, message: 'Email này đã gắn với một tài khoản Google khác, vui lòng liên hệ nhà trường!' });
    }

    // Đã có MSSV (hồ sơ đã khai hoặc đã duyệt): vào thẳng, không đổi MSSV/họ tên tại đây
    if (user && user.student_code) {
      const upd = await pool.query(
        `UPDATE users SET google_id = COALESCE(google_id, $1) WHERE id = $2 RETURNING *`,
        [googleSub || null, user.id]
      );
      user = upd.rows[0];
      return res.json({ success: true, message: 'Đăng nhập thành công!', user: publicStudent(user), token: signStudentToken(user) });
    }

    // Lần đầu: cần MSSV. Chưa gửi -> báo client hiện ô MSSV (họ tên gợi ý lấy theo Google)
    // Kiểm tra trên chuỗi gốc: "<script>" phải bị từ chối, không được làm sạch thành rỗng rồi coi như chưa nhập
    const cleanCode = typeof userCode === 'string' ? userCode.trim().toUpperCase() : '';
    if (!cleanCode) {
      return res.json({
        success: true,
        needsProfile: true,
        profile: { email, name: (user && user.name) || googleName || '', schoolName: school.name },
      });
    }
    if (!STUDENT_CODE_REGEX.test(cleanCode)) {
      return res.status(400).json({ success: false, field: 'userCode', message: 'MSSV chỉ gồm chữ, số và dấu . _ - (2–30 ký tự)!' });
    }
    const cleanName = cleanText(name, 100) || googleName;
    if (!cleanName) {
      return res.status(400).json({ success: false, field: 'fullName', message: 'Vui lòng nhập họ và tên!' });
    }

    const conflict = await pool.query(
      `SELECT id FROM users WHERE UPPER(TRIM(student_code)) = $1 AND school_id = $2 AND ($3::int IS NULL OR id <> $3) LIMIT 1`,
      [cleanCode, school.id, user ? user.id : null]
    );
    if (conflict.rows.length > 0) {
      return res.status(409).json({ success: false, field: 'userCode', message: `MSSV ${cleanCode} đã được đăng ký bởi tài khoản khác!` });
    }

    try {
      if (!user) {
        // ON CONFLICT: bấm 2 lần cùng lúc chỉ tạo 1 tài khoản
        await pool.query(
          `INSERT INTO users (email, name, role, student_code, google_id, is_active, is_verified, verification_status, school_id)
           VALUES ($1, $2, 'student', $3, $4, TRUE, FALSE, 'pending', $5)
           ON CONFLICT (email) DO NOTHING`,
          [email, cleanName, cleanCode, googleSub || null, school.id]
        );
      }
      const saved = await pool.query(
        `UPDATE users SET
           student_code = COALESCE(student_code, $1),
           name = CASE WHEN student_code IS NULL THEN $2 ELSE name END,
           google_id = COALESCE(google_id, $3)
         WHERE LOWER(email) = $4 AND role = 'student'
         RETURNING *`,
        [cleanCode, cleanName, googleSub || null, email]
      );
      user = saved.rows[0];
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ success: false, field: 'userCode', message: `MSSV ${cleanCode} đã được đăng ký bởi tài khoản khác!` });
      }
      throw err;
    }
    if (!user) {
      return res.status(500).json({ success: false, message: 'Không tạo được tài khoản, vui lòng thử lại!' });
    }

    return res.json({ success: true, message: 'Đăng nhập thành công!', user: publicStudent(user), token: signStudentToken(user) });
  } catch (error) {
    console.error('❌ Lỗi student-google-login:', error.message);
    return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi đăng nhập, vui lòng thử lại!' });
  }
});

// =============================================================================
// 2. CỔNG ĐĂNG NHẬP & QUẢN TRỊ ADMIN (ROLE: 'teacher' & 'super_admin')
// =============================================================================
router.post('/admin-google-login', async (req, res) => {
  const { credential, intent = 'login' } = req.body;

  try {
    if (!credential) {
      return res.status(400).json({ success: false, message: 'Thiếu mã xác thực Google!' });
    }

    // [J1] Thiếu GOOGLE_CLIENT_ID thì verifyIdToken bỏ qua kiểm tra audience -> chấp nhận token Google
    // cấp cho BẤT KỲ ứng dụng nào. Từ chối đăng nhập thay vì chạy ở chế độ không an toàn.
    if (!googleAuth.isConfigured()) {
      console.error('[SECURITY] Thiếu biến môi trường GOOGLE_CLIENT_ID — đã chặn đăng nhập Google.');
      return res.status(503).json(GOOGLE_NOT_CONFIGURED);
    }

    const payload = await googleAuth.verify(credential);
    const googleEmail = (payload.email || '').toLowerCase();
    const googleName = payload.name || 'Người dùng Google';
    const googleAvatar = payload.picture || '';
    const googleSub = payload.sub;

    let adminRes = await pool.query(
      `SELECT * FROM users 
       WHERE LOWER(email) = $1 AND role IN ('teacher', 'super_admin') 
       LIMIT 1`,
      [googleEmail]
    );

    if (adminRes.rows.length === 0) {
      if (intent === 'request_permission') {
        return res.json({
          success: false,
          requiresPermission: true,
          googleProfile: {
            email: googleEmail,
            name: googleName,
            avatar: googleAvatar,
            googleId: googleSub,
          },
          message: 'Tài khoản chưa có quyền truy cập. Vui lòng gửi yêu cầu cấp quyền.',
        });
      }

      return res.status(401).json({
        success: false,
        message: 'Tài khoản Google này chưa được cấp quyền quản trị trên hệ thống!',
      });
    }

    const admin = adminRes.rows[0];

    if (!admin.is_active || ['pending', 'rejected'].includes(admin.verification_status)) {
      return res.status(403).json({ success: false, message: 'Tài khoản này đang bị tạm khóa hoặc chưa được phê duyệt!' });
    }

    await pool.query(`UPDATE users SET google_id = $1 WHERE id = $2`, [googleSub, admin.id]);

    const token = jwt.sign(
      {
        id: admin.id,
        email: admin.email,
        role: admin.role,
        permissions: admin.custom_permissions || ['all'],
      },
      JWT_SECRET,
      { expiresIn: '3d' }
    );

    res.json({
      success: true,
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        full_name: admin.name,
        role: admin.role,
        permissions: admin.custom_permissions || ['all'],
      },
    });
  } catch (error) {
    console.error('❌ Lỗi Google OAuth:', error.message);
    res.status(500).json({ success: false, message: 'Lỗi xác thực Google, vui lòng thử lại!' });
  }
});

router.post('/admin-password-login', loginLimiter, async (req, res) => {
  const { account, password } = req.body;

  try {
    if (!account || !password) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập tài khoản và mật khẩu!' });
    }

    const result = await pool.query(
      `SELECT id, email, name, role, password_hash, custom_permissions, is_active, verification_status 
       FROM users 
       WHERE (LOWER(email) = LOWER($1) OR student_code = $1) 
         AND role IN ('teacher', 'super_admin')
       ORDER BY (LOWER(email) = LOWER($1)) DESC NULLS LAST
       LIMIT 2`,
      [account.trim()]
    );

    // [MT-A2] Hai trường có thể có cùng tên tài khoản; email thì không trùng
    if (result.rows.length > 1 && result.rows[0].email?.toLowerCase() !== account.trim().toLowerCase()) {
      return res.status(400).json({ success: false, message: 'Tên tài khoản này có ở nhiều trường, vui lòng đăng nhập bằng email!' });
    }

    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Tài khoản không tồn tại trong danh sách quản trị!' });
    }

    const admin = result.rows[0];

    if (!admin.is_active || ['pending', 'rejected'].includes(admin.verification_status)) {
      return res.status(403).json({ success: false, message: 'Tài khoản đang bị tạm khóa hoặc chưa được phê duyệt!' });
    }

    // Chỉ chấp nhận mật khẩu đã băm bcrypt (đã bỏ mật khẩu mặc định & so sánh văn bản thô)
    const storedHash = admin.password_hash || '';
    const isBcrypt = /^\$2[aby]\$/.test(storedHash);
    if (!isBcrypt) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản chưa thiết lập mật khẩu. Vui lòng đăng nhập bằng Google hoặc gửi yêu cầu cấp lại mật khẩu!',
      });
    }
    const isMatch = await bcrypt.compare(String(password), storedHash);

    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Mật khẩu không chính xác!' });
    }

    const token = jwt.sign(
      {
        id: admin.id,
        email: admin.email,
        role: admin.role,
        permissions: admin.custom_permissions || ['all'],
      },
      JWT_SECRET,
      { expiresIn: '3d' }
    );

    res.json({
      success: true,
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        full_name: admin.name,
        role: admin.role,
        permissions: admin.custom_permissions || ['all'],
      },
    });
  } catch (error) {
    console.error('Lỗi admin-password-login:', error.message);
    res.status(500).json({ success: false, message: 'Lỗi hệ thống khi đăng nhập!' });
  }
});

// Gửi yêu cầu cấp quyền (Lưu trực tiếp vào users pending)
router.post('/admin-request-access', requestLimiter, async (req, res) => {
  const { fullName, email, reason } = req.body;

  try {
    if (!fullName || !email) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền họ tên và email liên hệ!' });
    }

    const cleanEmail = normalizeEmail(email);

    const existingUser = await pool.query(
      `SELECT id, role, is_active, verification_status FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [cleanEmail]
    );

    if (existingUser.rows.length > 0) {
      const u = existingUser.rows[0];
      // [Bảo mật] Không bao giờ đổi vai trò của tài khoản đã tồn tại qua cổng công khai này
      if (u.role !== 'teacher' || u.verification_status === 'approved') {
        return res.status(400).json({
          success: false,
          message: 'Email này đã được sử dụng trên hệ thống. Vui lòng liên hệ Super Admin để được hỗ trợ!',
        });
      }

      await pool.query(
        `UPDATE users SET name = $1, faculty = $2, verification_status = 'pending', is_active = false
         WHERE id = $3 AND role = 'teacher'`,
        [String(fullName).trim(), reason || 'Đăng ký quyền Giảng viên', u.id]
      );
      return res.json({ success: true, message: 'Đã gửi yêu cầu cấp quyền thành công tới Super Admin!' });
    }

    const school = (await schoolOfEmail(cleanEmail, { exactOnParent: true })) || (await onlySchool());
    if (!school) {
      return res.status(400).json({ success: false, message: 'Chưa xác định được trường của bạn. Vui lòng dùng email do trường cấp!' });
    }

    const baseUsername = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '');

    await pool.query(
      `INSERT INTO users (student_code, email, name, role, is_active, is_verified, verification_status, faculty, school_id)
       VALUES ($1, $2, $3, 'teacher', false, false, 'pending', $4, $5)
       ON CONFLICT DO NOTHING`,
      [baseUsername, cleanEmail, String(fullName).trim(), reason || 'Đăng ký quyền Giảng viên', school.id]
    );

    res.json({ success: true, message: 'Đã gửi yêu cầu cấp quyền thành công tới Super Admin!' });
  } catch (error) {
    console.error('Lỗi gửi đơn cấp quyền:', error.message);
    res.status(500).json({ success: false, message: 'Lỗi hệ thống khi gửi yêu cầu!' });
  }
});

// Gửi yêu cầu quên mật khẩu
router.post('/admin-request-reset-password', requestLimiter, async (req, res) => {
  const { email } = req.body;

  try {
    if (!email || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ email!' });
    }

    const cleanEmail = email.trim().toLowerCase();

    const checkUser = await pool.query(
      `SELECT id, name FROM users 
       WHERE LOWER(email) = $1 AND role IN ('teacher', 'super_admin') 
       LIMIT 1`,
      [cleanEmail]
    );

    // Đánh dấu cần reset bằng mã nội bộ (không có cổng nào đăng nhập bằng otp_code)
    if (checkUser.rows.length > 0) {
      await pool.query(
        `UPDATE users SET otp_code = $2, otp_expires_at = NOW() + INTERVAL '24 hours' WHERE id = $1`,
        [checkUser.rows[0].id, RESET_MARKER]
      );
    }

    res.json({
      success: true,
      // Trả cùng một thông điệp dù email có tồn tại hay không (chống dò tài khoản quản trị)
      message: 'Nếu email thuộc tài khoản quản trị, yêu cầu khôi phục đã được chuyển đến Super Admin phê duyệt!',
    });
  } catch (error) {
    console.error('Lỗi gửi yêu cầu reset mật khẩu:', error.message);
    res.status(500).json({ success: false, message: 'Lỗi hệ thống khi gửi yêu cầu!' });
  }
});

// =============================================================================
// 3. ĐĂNG NHẬP QUA ZALO CŨ (ĐÃ VÔ HIỆU HÓA)
// Lý do: endpoint cũ tin hoàn toàn zaloId do client gửi lên -> ai cũng có thể đăng nhập thành người khác.
// Sinh viên hiện đăng nhập bằng Google (student-google-login).
// =============================================================================
router.post('/zalo-login', (req, res) => {
  res.status(410).json({
    success: false,
    message: 'Phương thức đăng nhập này đã ngừng hỗ trợ. Vui lòng đăng nhập bằng tài khoản Google email trường!',
  });
});

module.exports = router;