// routes/staff.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { requireSuperAdmin } = require('../middlewares/auth');
const { logAdmin } = require('../utils/audit'); // [AUD1]

// [Bảo mật] Toàn bộ API quản lý nhân sự chỉ dành cho Super Admin
router.use(requireSuperAdmin);

const MIN_PASSWORD_LENGTH = 8;
const generateTempPassword = () => `Tuna@${crypto.randomBytes(6).toString('base64url')}`;

// 1. Danh sách Quản trị viên & Giảng viên chính thức
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, 
              COALESCE(student_code, email) AS username, 
              email, 
              name AS "fullName", 
              role, 
              assigned_subject AS "assignedSubject",
              COALESCE(is_active, true) AS "isActive",
              TO_CHAR(created_at, 'DD/MM/YYYY HH24:MI') AS "createdAt"
       FROM users 
       WHERE role IN ('super_admin', 'teacher') 
         AND verification_status = 'approved'
       ORDER BY id ASC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Lỗi staff.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 2. Tạo thủ công tài khoản Quản trị / Giảng viên
router.post('/', async (req, res) => {
  const { username, email, fullName, role, password, assignedSubject } = req.body;
  try {
    if (!email || !fullName) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đủ Email và Họ tên!' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const baseUsername = (username?.trim() || cleanEmail.split('@')[0])
      .replace(/[^a-zA-Z0-9_]/g, '')
      .toLowerCase();

    const targetRole = role === 'super_admin' ? 'super_admin' : 'teacher';
    const providedPassword = password?.trim();
    if (providedPassword && providedPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, message: `Mật khẩu phải có tối thiểu ${MIN_PASSWORD_LENGTH} ký tự!` });
    }
    const rawPassword = providedPassword || generateTempPassword();
    const hashedPassword = await bcrypt.hash(rawPassword, 10);
    const permissions = targetRole === 'super_admin' ? ['all'] : ['curriculum', 'schedules', 'users', 'library', 'community'];

    const insertRes = await pool.query(
      `INSERT INTO users (student_code, email, name, role, password_hash, assigned_subject, is_active, is_verified, verification_status, custom_permissions)
       VALUES ($1, $2, $3, $4, $5, $6, true, true, 'approved', $7)
       RETURNING id, student_code AS username, email, name AS "fullName", role, is_active AS "isActive"`,
      [baseUsername, cleanEmail, fullName.trim(), targetRole, hashedPassword, assignedSubject || null, permissions]
    );

    await logAdmin(req, 'TẠO TÀI KHOẢN QUẢN TRỊ', `${fullName.trim()} (#${insertRes.rows[0].id})`, `${cleanEmail} | Vai trò: ${targetRole}`);
    res.json({
      success: true,
      message: providedPassword
        ? 'Tạo tài khoản quản trị thành công!'
        : `Tạo tài khoản quản trị thành công! Mật khẩu tạm thời: ${rawPassword}`,
      data: insertRes.rows[0],
      ...(providedPassword ? {} : { tempPassword: rawPassword }),
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ success: false, message: 'Email hoặc Tên đăng nhập đã tồn tại trong hệ thống!' });
    }
    console.error('Lỗi staff.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 3. Cập nhật thông tin Quản trị viên
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { fullName, role, email, password } = req.body;

  try {
    if (!email || !fullName) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đủ Email và Họ tên!' });
    }
    if (password && password.trim() !== '' && password.trim().length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, message: `Mật khẩu phải có tối thiểu ${MIN_PASSWORD_LENGTH} ký tự!` });
    }
    const cleanEmail = email.trim().toLowerCase();
    const targetRole = role === 'super_admin' ? 'super_admin' : 'teacher';

    const checkEmail = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = $1 AND id != $2`,
      [cleanEmail, id]
    );
    if (checkEmail.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'Email đã tồn tại trên một tài khoản khác!' });
    }

    let passwordClause = '';
    const params = [fullName.trim(), cleanEmail, targetRole, id];

    if (password && password.trim() !== '') {
      const hashedPassword = await bcrypt.hash(password.trim(), 10);
      params.splice(3, 0, hashedPassword);
      passwordClause = `, password_hash = $4`;
    }

    const updateRes = await pool.query(
      `UPDATE users 
       SET name = $1, email = $2, role = $3 ${passwordClause}
       WHERE id = $${params.length} AND role IN ('super_admin', 'teacher')
       RETURNING id, COALESCE(student_code, email) AS username, email, name AS "fullName", role, is_active AS "isActive"`,
      params
    );

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản!' });
    }

    await logAdmin(req, 'SỬA TÀI KHOẢN QUẢN TRỊ', `${fullName.trim()} (#${id})`,
      `${cleanEmail} | Vai trò: ${targetRole}${passwordClause ? ' | Đổi mật khẩu' : ''}`);
    res.json({ success: true, message: 'Cập nhật tài khoản thành công!', data: updateRes.rows[0] });
  } catch (err) {
    // [MT-A2] Email có thể thuộc tài khoản ở trường khác (câu kiểm tra phía trên không thấy)
    if (err.code === '23505') return res.status(400).json({ success: false, message: 'Email đã tồn tại trên một tài khoản khác!' });
    console.error('Lỗi staff.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 4. Khóa / Mở khóa tài khoản
router.patch('/:id/toggle', async (req, res) => {
  const { id } = req.params;
  try {
    const check = await pool.query(`SELECT id, role, is_active, name, email FROM users WHERE id = $1`, [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tài khoản không tồn tại!' });
    }

    if (check.rows[0].role === 'super_admin') {
      return res.status(400).json({ success: false, message: 'Không được phép khóa tài khoản Super Admin!' });
    }

    const newStatus = !check.rows[0].is_active;
    await pool.query(`UPDATE users SET is_active = $1 WHERE id = $2`, [newStatus, id]);
    await logAdmin(req, newStatus ? 'MỞ KHÓA TÀI KHOẢN QUẢN TRỊ' : 'KHÓA TÀI KHOẢN QUẢN TRỊ', `${check.rows[0].name || ''} (#${id})`, check.rows[0].email);

    res.json({ 
      success: true, 
      isActive: newStatus, 
      message: newStatus ? 'Đã kích hoạt lại tài khoản' : 'Đã tạm khóa tài khoản' 
    });
  } catch (err) {
    console.error('Lỗi staff.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 5. Xóa tài khoản
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const check = await pool.query(`SELECT role, name, email FROM users WHERE id = $1`, [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản!' });
    }
    if (check.rows[0].role === 'super_admin') {
      return res.status(400).json({ success: false, message: 'Không thể xóa tài khoản Super Admin!' });
    }

    await pool.query(`DELETE FROM users WHERE id = $1`, [id]);
    await logAdmin(req, 'XÓA TÀI KHOẢN QUẢN TRỊ', `${check.rows[0].name || ''} (#${id})`, check.rows[0].email);
    res.json({ success: true, message: 'Đã xóa tài khoản khỏi hệ thống!' });
  } catch (err) {
    console.error('Lỗi staff.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 6. Danh sách yêu cầu cấp quyền Giảng viên (Truy vấn ngay từ users pending)
router.get('/access-requests', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name AS "fullName", email, faculty AS reason, 
              role AS "requestedRole", 
              verification_status AS status,
              TO_CHAR(created_at, 'DD/MM/YYYY HH24:MI') AS "createdAt"
       FROM users 
       WHERE role = 'teacher' AND verification_status = 'pending'
       ORDER BY created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.json({ success: true, data: [] });
  }
});

// 7. Danh sách yêu cầu đặt lại mật khẩu (Lọc tài khoản staff có yêu cầu reset)
router.get('/password-resets', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, email, name AS "fullName", role, 
              COALESCE(student_code, email) AS username,
              'Yêu cầu cấp lại mật khẩu' AS note,
              'pending' AS status,
              TO_CHAR(created_at, 'DD/MM/YYYY HH24:MI') AS "createdAt"
       FROM users 
       WHERE role IN ('super_admin', 'teacher') 
         AND otp_code = 'RESET_REQ'
       ORDER BY created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.json({ success: true, data: [] });
  }
});

// 8. Duyệt / Từ chối yêu cầu cấp quyền Giảng viên
router.post('/approve-access', async (req, res) => {
  const { requestId, email, action = 'approve' } = req.body;
  try {
    if (action === 'reject') {
      await pool.query(
        `UPDATE users SET verification_status = 'rejected', is_active = false
         WHERE (id = $1 OR LOWER(email) = LOWER($2)) AND role = 'teacher' AND verification_status = 'pending'`,
        [requestId || null, email || null]
      );
      await logAdmin(req, 'TỪ CHỐI CẤP QUYỀN', email || `#${requestId}`, null);
      return res.json({ success: true, message: `Đã từ chối cấp quyền` });
    }

    await pool.query(
      `UPDATE users 
       SET verification_status = 'approved', is_verified = true, is_active = true 
       WHERE (id = $1 OR LOWER(email) = LOWER($2)) AND role = 'teacher' AND verification_status = 'pending'`,
      [requestId || null, email || null]
    );

    await logAdmin(req, 'DUYỆT CẤP QUYỀN', email || `#${requestId}`, 'Giảng viên');
    res.json({ success: true, message: `Đã duyệt và kích hoạt tài khoản thành công!` });
  } catch (err) {
    console.error('Lỗi staff.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 9. Duyệt và đặt lại mật khẩu tài khoản
router.post('/approve-reset-password', async (req, res) => {
  const { email, newPassword } = req.body;
  try {
    if (!email || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Thiếu email tài khoản cần đặt lại mật khẩu!' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const providedPassword = newPassword?.trim();
    if (providedPassword && providedPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, message: `Mật khẩu phải có tối thiểu ${MIN_PASSWORD_LENGTH} ký tự!` });
    }
    const finalPassword = providedPassword || generateTempPassword();
    const hashedPassword = await bcrypt.hash(finalPassword, 10);

    const updateRes = await pool.query(
      `UPDATE users 
       SET password_hash = $1, otp_code = NULL, otp_expires_at = NULL 
       WHERE LOWER(email) = $2 AND role IN ('super_admin', 'teacher')`,
      [hashedPassword, cleanEmail]
    );
    if (updateRes.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản quản trị!' });
    }

    await logAdmin(req, 'ĐẶT LẠI MẬT KHẨU', cleanEmail, null);
    res.json({
      success: true,
      message: providedPassword
        ? `Đã đặt lại mật khẩu cho tài khoản ${cleanEmail}.`
        : `Đã đặt lại mật khẩu cho tài khoản ${cleanEmail}. Mật khẩu tạm thời: ${finalPassword}`,
      ...(providedPassword ? {} : { tempPassword: finalPassword }),
    });
  } catch (err) {
    console.error('Lỗi staff.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 10. Thông báo chờ duyệt cho Super Admin (Lấy từ bảng users)
router.get('/notifications', async (req, res) => {
  try {
    const accessReqs = await pool.query(
      `SELECT id, name AS "fullName", email, role,
              'access' AS "type",
              TO_CHAR(created_at, 'HH24:MI DD/MM') AS "time"
       FROM users 
       WHERE role = 'teacher' AND verification_status = 'pending'
       ORDER BY created_at DESC LIMIT 5`
    );

    res.json({
      success: true,
      totalPending: accessReqs.rows.length,
      notifications: accessReqs.rows.map((r) => ({
        id: `acc_${r.id}`,
        rawId: r.id,
        type: 'access',
        title: `Yêu cầu cấp quyền: ${r.fullName}`,
        desc: `${r.email} xin cấp quyền Giảng viên`,
        time: r.time,
      })),
    });
  } catch (err) {
    res.json({ success: true, totalPending: 0, notifications: [] });
  }
});

module.exports = router;