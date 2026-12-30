// routes/auth.routes.js
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const pool = require('../config/db');
const { JWT_SECRET, signStudentToken } = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/rateLimit');
const { cleanText } = require('../utils/validate');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID || '');

const RESET_MARKER = 'RESET_REQ';
const OTP_REGEX = /^\d{6}$/;
const MAX_OTP_ATTEMPTS = 5;

// Đếm số lần nhập sai OTP theo email (trong bộ nhớ, tự hết hạn cùng OTP)
const otpFailures = new Map();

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

// [LOGIN1] Hồ sơ đã được giảng viên duyệt thì "khóa" MSSV/họ tên: đăng nhập lại không cần khai,
// và màn OTP không được ghi đè (muốn đổi phải sửa ở trang Hồ sơ -> về Chờ duyệt).
// Cùng điều kiện "Đã duyệt" với ProfileSection.jsx (isApproved).
const isProfileLocked = (u) =>
  !!u && (u.verification_status === 'approved' ||
    (u.is_verified === true && !['pending', 'rejected'].includes(u.verification_status)));

// Giới hạn tần suất các cổng xác thực
const sendOtpIpLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10, message: 'Bạn đã yêu cầu quá nhiều mã OTP, vui lòng thử lại sau ít phút.' });
const sendOtpEmailLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 1,
  keyFn: (req) => `otp:${normalizeEmail(req.body?.email)}`,
  message: 'Vui lòng đợi 60 giây trước khi yêu cầu mã OTP mới.',
});
const verifyOtpLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 });
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10, message: 'Đăng nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút.' });
const requestLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 5 });

// =============================================================================
// 1. CỔNG XÁC THỰC EMAIL SINH VIÊN (đuôi email khai báo theo trường)
// =============================================================================
router.post('/send-otp', sendOtpIpLimiter, sendOtpEmailLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ email của bạn!' });
    }

    const targetEmail = normalizeEmail(email);

    const school = /^[^\s@]+@([a-z0-9-]+\.)+[a-z]{2,}$/.test(targetEmail) ? await schoolOfEmail(targetEmail) : null;
    if (!school) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng dùng email sinh viên do trường cấp. Email này chưa thuộc trường nào đang dùng TUNA!',
      });
    }

    // [P1] Kiểm tra cấu hình email TRƯỚC khi ghi user/OTP, tránh tạo tài khoản rác khi không gửi được mail
    if (!process.env.SMTP_USER || !process.env.BREVO_API_KEY) {
      console.error('❌ [Brevo API] Thiếu cấu hình SMTP_USER hoặc BREVO_API_KEY.');
      return res.status(500).json({ success: false, message: 'Hệ thống gửi email chưa được cấu hình!' });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const existing = await pool.query(
      `SELECT id, role, is_verified, verification_status FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [targetEmail]
    );
    if (existing.rows.length > 0 && existing.rows[0].role !== 'student') {
      return res.status(400).json({ success: false, message: 'Email này thuộc tài khoản quản trị, vui lòng đăng nhập tại trang Admin!' });
    }
    otpFailures.delete(targetEmail);
    if (existing.rows.length > 0) {
      await pool.query(
        `UPDATE users SET otp_code = $1, otp_expires_at = $2 WHERE id = $3`,
        [otp, expiresAt, existing.rows[0].id]
      );
    } else {
      const cleanCode = targetEmail.split('@')[0].toUpperCase();
      const generatedZaloId = `${school.code.toLowerCase()}_${cleanCode.toLowerCase()}`;
      await pool.query(
        `INSERT INTO users (zalo_id, student_code, email, name, role, otp_code, otp_expires_at, is_verified, verification_status, school_id)
         VALUES ($1, $2, $3, $4, 'student', $5, $6, FALSE, 'pending', $7)`,
        [generatedZaloId, cleanCode, targetEmail, `Sinh viên ${cleanCode}`, otp, expiresAt, school.id]
      );
    }

    const emailPayload = {
      sender: { 
        name: "TUNA - Trợ Lý Học Tập", 
        email: process.env.SMTP_USER
      },
      to: [{ email: targetEmail }],
      subject: `[TUNA] Mã xác thực tài khoản: ${otp}`,
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px;">
          <h2 style="color: #0045ce; text-align: center; margin-bottom: 8px;">Xác Thực Tài Khoản TUNA</h2>
          <p style="color: #475569; font-size: 14px;">Xin chào bạn,</p>
          <p style="color: #475569; font-size: 14px;">Mã xác thực đăng nhập của bạn là:</p>
          <div style="text-align: center; margin: 24px 0;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #0045ce; background: #eff6ff; padding: 12px 24px; border-radius: 12px; border: 1px dashed #3b82f6;">${otp}</span>
          </div>
          <p style="color: #64748b; font-size: 12px; line-height: 1.5;">Mã này có hiệu lực trong vòng <b>5 phút</b>. Vui lòng không chia sẻ mã này cho người khác.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Trợ lý học tập TUNA • ${school.name}</p>
        </div>
      `,
    };

    fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify(emailPayload),
    }).catch((err) => console.error(`❌ [Brevo API] Lỗi mạng:`, err.message));

    return res.json({
      success: true,
      message: `Đã gửi mã OTP đến ${targetEmail}`,
      targetEmail,
      // [LOGIN1] Chỉ là cờ true/false (không trả tên/MSSV cho người chưa xác thực)
      needsProfile: !isProfileLocked(existing.rows[0]),
    });
  } catch (error) {
    console.error('❌ Lỗi send-otp:', error);
    return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi tạo mã OTP!' });
  }
});

router.post('/verify-otp', verifyOtpLimiter, async (req, res) => {
  try {
    const { email, userCode, otp, name } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin xác thực!' });
    }

    const cleanEmail = normalizeEmail(email);
    const cleanCode = cleanText(userCode || cleanEmail.split('@')[0], 30).toUpperCase();
    const cleanOtp = String(otp).trim();
    // [P2] Họ tên: bỏ thẻ HTML, cắt ≤ 100 ký tự (trước đây tên quá dài làm lỗi 500 do vượt varchar(255))
    const cleanName = cleanText(name, 100) || null;

    // Chỉ chấp nhận OTP đúng 6 chữ số (chặn dùng mã đánh dấu nội bộ như RESET_REQ)
    if (!OTP_REGEX.test(cleanOtp)) {
      return res.status(400).json({ success: false, message: 'Mã OTP không đúng hoặc đã hết hạn!' });
    }

    const failCount = otpFailures.get(cleanEmail) || 0;
    if (failCount >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ success: false, message: 'Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã OTP mới!' });
    }

    // Chỉ tài khoản sinh viên mới đăng nhập qua OTP
    const otpCheck = await pool.query(
      `SELECT * FROM users 
       WHERE LOWER(email) = $1 AND otp_code = $2 AND otp_expires_at > NOW() AND role = 'student'
       LIMIT 1`,
      [cleanEmail, cleanOtp]
    );

    if (otpCheck.rows.length === 0) {
      const nextFail = failCount + 1;
      otpFailures.set(cleanEmail, nextFail);
      if (nextFail >= MAX_OTP_ATTEMPTS) {
        // Vô hiệu hóa OTP hiện tại để chống dò mã
        await pool.query(
          `UPDATE users SET otp_code = NULL, otp_expires_at = NULL WHERE LOWER(email) = $1 AND role = 'student'`,
          [cleanEmail]
        ).catch(() => {});
      }
      return res.status(400).json({ success: false, message: 'Mã OTP không đúng hoặc đã hết hạn!' });
    }
    otpFailures.delete(cleanEmail);

    // [LOGIN1] Hồ sơ đã duyệt: chỉ xác thực, bỏ qua MSSV/họ tên gửi kèm (chặn đổi danh tính lách bước duyệt)
    if (isProfileLocked(otpCheck.rows[0])) {
      const lockedRes = await pool.query(
        `UPDATE users SET otp_code = NULL, otp_expires_at = NULL WHERE id = $1 RETURNING *`,
        [otpCheck.rows[0].id]
      );
      const lockedUser = lockedRes.rows[0];
      const { otp_code: _o, otp_expires_at: _e, password_hash: _p, ...safeLocked } = lockedUser;
      return res.json({ success: true, message: 'Xác thực thành công!', user: safeLocked, token: signStudentToken(lockedUser) });
    }

    const codeConflict = await pool.query(
      `SELECT id FROM users WHERE UPPER(TRIM(student_code)) = $1 AND id != $2 AND school_id = $3 LIMIT 1`,
      [cleanCode, otpCheck.rows[0].id, otpCheck.rows[0].school_id]
    );
    if (codeConflict.rows.length > 0) {
      return res.status(409).json({ success: false, message: `MSSV ${cleanCode} đã được đăng ký bởi tài khoản khác!` });
    }

    const updateRes = await pool.query(
      `UPDATE users 
       SET otp_code = NULL, 
           otp_expires_at = NULL,
           name = COALESCE($1, name), 
           student_code = $2 
       WHERE id = $3 
       RETURNING *`,
      [cleanName, cleanCode, otpCheck.rows[0].id]
    );

    const finalUser = updateRes.rows[0];

    const token = signStudentToken(finalUser); // [S-1] cùng định dạng với token gia hạn

    const { otp_code, otp_expires_at, password_hash, ...safeUser } = finalUser;

    return res.json({
      success: true,
      message: 'Xác thực thành công!',
      user: safeUser,
      token,
    });
  } catch (error) {
    console.error('Lỗi xác thực OTP:', error);
    return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi xác thực!' });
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
    if (!process.env.GOOGLE_CLIENT_ID) {
      console.error('[SECURITY] Thiếu biến môi trường GOOGLE_CLIENT_ID — đã chặn đăng nhập Google.');
      return res.status(503).json({ success: false, message: 'Đăng nhập Google tạm thời chưa được cấu hình. Vui lòng liên hệ quản trị hệ thống.' });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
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

    // Đánh dấu cần reset bằng mã nội bộ (mã này KHÔNG thể dùng để đăng nhập qua /verify-otp)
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
// Mini App hiện dùng xác thực OTP email. Muốn bật lại phải xác minh access token Zalo phía server.
// =============================================================================
router.post('/zalo-login', (req, res) => {
  res.status(410).json({
    success: false,
    message: 'Phương thức đăng nhập này đã ngừng hỗ trợ. Vui lòng xác thực bằng email do trường cấp!',
  });
});

module.exports = router;