// utils/audit.js — [AUD1] Ghi nhật ký quản trị (admin_audit_logs) dùng chung cho mọi route.
// Ghi lỗi không được làm hỏng thao tác chính -> nuốt lỗi, chỉ log ra console.
// school_id: mặc định là trường của truy vấn đang chạy (app_default_school); thao tác cấp hệ thống
// (runAsPlatform) phải truyền schoolId của trường bị tác động. Gọi SAU khi giao dịch chính đã COMMIT.
const pool = require('../config/db');

const clip = (v, n) => (v == null ? null : String(v).slice(0, n));

const logAdmin = async (req, action, target, details, { schoolId = null } = {}) => {
  const u = req.user || {};
  const params = [
    Number.isInteger(Number(u.id)) && Number(u.id) > 0 ? Number(u.id) : null,
    clip(u.name || u.full_name || u.email || 'Quản trị viên', 100),
    clip(u.role || 'unknown', 30),
    clip(action, 100),
    clip(target, 150),
    clip(details, 2000),
  ];
  const sql = schoolId
    ? `INSERT INTO admin_audit_logs (actor_id, actor_name, actor_role, action, target, details, school_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`
    : `INSERT INTO admin_audit_logs (actor_id, actor_name, actor_role, action, target, details)
       VALUES ($1, $2, $3, $4, $5, $6)`;
  if (schoolId) params.push(schoolId);
  try {
    await pool.query(sql, params);
  } catch (err) {
    console.error('[AUD1] Không ghi được nhật ký quản trị:', err.message);
  }
};

module.exports = { logAdmin };
