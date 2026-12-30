// routes/community.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { requireAdmin, requireUser, getAuthUserId, isAdminToken } = require('../middlewares/auth');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimit');
const { toPublicMessage, broadcastMessage, notifyPenalty, notifyMembers } = require('../sockets/chat.socket'); // [CHAT-PRIV1] che danh tính tin ẩn danh

// Chống spam: tối đa 20 tin / phút / người
const messageLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20, keyFn: byUserOrIp, message: 'Bạn gửi tin nhắn quá nhanh, vui lòng chậm lại!' });
// [P9] Chặn gửi dồn dập: tối đa 5 tin / 10 giây / người (giới hạn 20 tin/phút ở trên không chặn được 6 tin trong 1 giây)
const burstLimiter = createRateLimiter({ windowMs: 10 * 1000, max: 5, keyFn: (req) => `burst:${byUserOrIp(req)}`, message: 'Bạn gửi tin nhắn quá nhanh, vui lòng chậm lại!' });
const MAX_CONTENT_LENGTH = 4000;
const MAX_IMAGE_LENGTH = 3 * 1024 * 1024; // ~3MB chuỗi base64/URL

// Helper: Phân giải user_id (INTEGER) chính xác từ định danh (Không khớp theo tên để tránh trùng sinh viên)
const resolveUserId = async (rawId) => {
  if (!rawId || rawId === 'guest_user') return null;
  const cleanId = String(rawId).trim();
  if (/^\d+$/.test(cleanId)) return parseInt(cleanId, 10);

  const uRes = await pool.query(
    `SELECT id FROM users 
     WHERE zalo_id = $1 OR student_code = $1 OR LOWER(email) = LOWER($1)
     ORDER BY id DESC LIMIT 1`,
    [cleanId]
  ).catch(() => ({ rows: [] }));

  return uRes.rows[0]?.id || null;
};

// =============================================================================
// 1. DÀNH CHO APP SINH VIÊN (ChatSection.jsx)
// =============================================================================

// GET /messages/:category - Lấy lịch sử tin nhắn
// [CHAT-PRIV1] Bắt buộc đăng nhập (trước đây ai có địa chỉ API cũng đọc được tên, MSSV, lớp)
router.get('/messages/:category', requireUser, async (req, res) => {
  try {
    const { category } = req.params;

    // Lấy 150 tin MỚI NHẤT (sắp giảm dần), sau đó đảo lại theo thứ tự thời gian tăng dần để hiển thị
    const query = `
      SELECT * FROM (
      SELECT
        m.id,
        m.category, 
        m.user_id, 
        COALESCE(u.name, 'Thành viên') AS user_name, 
        u.student_code,
        u.class_name,
        COALESCE(u.avatar, '') AS avatar, 
        m.content, 
        m.image_url, 
        m.is_ai,
        m.is_anonymous,
        m.reply_to AS "replyTo",
        COALESCE(m.is_recalled, false) AS "is_recalled",
        m.created_at,
        TO_CHAR(m.created_at, 'HH24:MI') AS time,
        TO_CHAR(m.created_at, 'YYYY-MM-DD') AS date
      FROM community_messages m
      LEFT JOIN users u ON m.user_id = u.id
      WHERE m.category = $1 OR $1 = 'all'
      ORDER BY m.created_at DESC
      LIMIT 150
      ) AS latest
      ORDER BY latest.created_at ASC
    `;
    const { rows } = await pool.query(query, [category || 'all']);
    const viewerId = getAuthUserId(req);
    res.json({ success: true, messages: rows.map((m) => toPublicMessage(m, viewerId)) });
  } catch (err) {
    console.error("Lỗi nạp tin nhắn phòng chat:", err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err), messages: [] });
  }
});

// POST /messages - Gửi tin nhắn qua HTTP POST
router.post('/messages', requireUser, burstLimiter, messageLimiter, async (req, res) => {
  try {
    const { category = 'all', userName, avatar, content, imageUrl, replyTo, isAnonymous } = req.body;
    if ((!content || !String(content).trim()) && !imageUrl) {
      return res.status(400).json({ success: false, message: 'Nội dung không được để trống' });
    }
    if (content && String(content).length > MAX_CONTENT_LENGTH) {
      return res.status(400).json({ success: false, message: `Tin nhắn tối đa ${MAX_CONTENT_LENGTH} ký tự!` });
    }
    if (imageUrl && (typeof imageUrl !== 'string' || imageUrl.length > MAX_IMAGE_LENGTH || !/^(data:image\/(png|jpe?g|gif|webp);base64,|https:\/\/)/i.test(imageUrl))) {
      return res.status(400).json({ success: false, message: 'Ảnh không hợp lệ hoặc vượt quá dung lượng cho phép!' });
    }

    // [Bảo mật] Người gửi được xác định từ JWT, không tin userId do client gửi lên
    const numericUserId = getAuthUserId(req);

    // Kiểm tra và tự động mở khóa nếu đã hết hạn phạt
    const checkRes = await pool.query(
      `SELECT id, is_locked, lock_until, lock_reason FROM users WHERE id = $1`,
      [numericUserId]
    );

    if (checkRes.rows.length > 0 && checkRes.rows[0].is_locked) {
      const u = checkRes.rows[0];
      if (u.lock_until && new Date() > new Date(u.lock_until)) {
        await pool.query(
          `UPDATE users SET is_locked = FALSE, lock_until = NULL, lock_reason = NULL WHERE id = $1`,
          [numericUserId]
        );
      } else {
        return res.status(403).json({
          success: false,
          isLocked: true,
          lockUntil: u.lock_until,
          message: u.lock_reason || 'Tài khoản của bạn đang bị khóa quyền thảo luận!'
        });
      }
    }

    const displayName = isAnonymous ? 'Sinh viên ẩn danh' : (userName || 'Sinh viên');
    const replyJson = replyTo ? (typeof replyTo === 'string' ? replyTo : JSON.stringify(replyTo)) : null;

    const insertRes = await pool.query(`
      INSERT INTO community_messages (category, user_id, content, image_url, reply_to, is_anonymous, is_ai, is_recalled)
      VALUES ($1, $2, $3, $4, $5, $6, FALSE, FALSE)
      RETURNING id, category, user_id, content, image_url, is_ai, is_anonymous,
                reply_to AS "replyTo", is_recalled, created_at,
                TO_CHAR(created_at, 'HH24:MI') as time,
                TO_CHAR(created_at, 'YYYY-MM-DD') as date,
                TO_CHAR(created_at, 'DD/MM/YYYY HH24:MI:SS') as "createdAt"
    `, [category, numericUserId, String(content || '').trim(), imageUrl || null, replyJson, Boolean(isAnonymous)]);

    const savedMsg = {
      ...insertRes.rows[0],
      user_name: displayName,
      avatar: isAnonymous ? '' : (avatar || '')
    };

    const io = req.app.get('io');
    if (io) await broadcastMessage(io, savedMsg);

    res.json({ success: true, message: toPublicMessage(savedMsg, numericUserId) });
  } catch (err) {
    console.error("Lỗi gửi tin nhắn HTTP:", err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err) });
  }
});

// POST /messages/recall - Thu hồi tin nhắn trong vòng 60 phút
router.post('/messages/recall', requireUser, async (req, res) => {
  try {
    const { messageId } = req.body;
    if (!messageId) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin tin nhắn!' });
    }

    const numericUserId = getAuthUserId(req);
    const checkRes = await pool.query(
      `SELECT id, user_id, created_at FROM community_messages WHERE id = $1`,
      [Number(messageId)]
    );

    if (checkRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tin nhắn không tồn tại hoặc đã bị xóa!' });
    }

    const msg = checkRes.rows[0];
    if (msg.user_id !== numericUserId) {
      return res.status(403).json({ success: false, message: 'Bạn chỉ có thể thu hồi tin nhắn của chính mình!' });
    }

    const diffMinutes = (Date.now() - new Date(msg.created_at).getTime()) / (1000 * 60);
    if (diffMinutes > 60) {
      return res.status(400).json({
        success: false,
        message: 'Đã quá 60 phút kể từ khi gửi, không thể thu hồi tin nhắn này!'
      });
    }

    await pool.query(
      `UPDATE community_messages 
       SET content = 'Tin nhắn đã được thu hồi', image_url = NULL, is_recalled = TRUE 
       WHERE id = $1`,
      [Number(messageId)]
    );

    const io = req.app.get('io');
    if (io) await notifyMembers(io, 'message_recalled', { messageId: Number(messageId) });

    res.json({ success: true, message: 'Thu hồi tin nhắn thành công!' });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// GET /user-status/:userId
// [P5] Bắt buộc đăng nhập; chỉ chính chủ hoặc quản trị viên xem được lý do khóa/cảnh cáo
router.get('/user-status/:userId', requireUser, async (req, res) => {
  try {
    const { userId } = req.params;
    const numericUserId = await resolveUserId(userId);
    if (!numericUserId) {
      return res.json({ success: true, isLocked: false, warningCount: 0 });
    }
    if (numericUserId !== getAuthUserId(req) && !isAdminToken(req)) {
      return res.status(403).json({ success: false, message: 'Bạn chỉ xem được trạng thái của chính mình!' });
    }

    const { rows } = await pool.query(
      `SELECT id, is_locked, lock_until, lock_reason, warning_count, warning_reason, last_warning_reason
       FROM users WHERE id = $1`,
      [numericUserId]
    );

    if (rows.length === 0) {
      return res.json({ success: true, isLocked: false, warningCount: 0 });
    }

    const u = rows[0];
    if (u.is_locked && u.lock_until && new Date() > new Date(u.lock_until)) {
      await pool.query(`UPDATE users SET is_locked = FALSE, lock_until = NULL, lock_reason = NULL WHERE id = $1`, [u.id]);
      u.is_locked = false;
    }

    const isLocked = Boolean(u.is_locked);
    const warnReason = u.warning_reason || u.last_warning_reason || null;

    res.json({
      success: true,
      isLocked,
      lockUntil: u.lock_until,
      lockReason: u.lock_reason,
      durationText: u.lock_until ? new Date(u.lock_until).toLocaleString('vi-VN') : 'Vĩnh viễn',
      warningCount: u.warning_count || 0,
      warningReason: warnReason,
      lastWarningReason: warnReason
    });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err) });
  }
});

// GET /categories
router.get('/categories', async (req, res) => {
  try {
    const majorsRes = await pool.query(`SELECT major_code, major_name FROM faculty_majors ORDER BY id ASC`).catch(() => ({ rows: [] }));
    const usedCatRes = await pool.query(`SELECT DISTINCT category FROM community_messages WHERE category IS NOT NULL AND category <> '' AND category <> 'all'`).catch(() => ({ rows: [] }));

    const colorPalette = [
      "bg-primary-subtle text-primary border-primary-subtle",
      "bg-info-subtle text-info-emphasis border-info-subtle",
      "bg-success-subtle text-success border-success-subtle",
      "bg-warning-subtle text-warning-emphasis border-warning-subtle",
      "bg-danger-subtle text-danger border-danger-subtle"
    ];

    const categories = [
      { id: "all", label: "Tất cả chuyên mục", color: "bg-light text-dark border" },
      { id: "cntt_general", label: "Khoa CNTT (Chung)", color: "bg-primary-subtle text-primary border-primary-subtle" }
    ];

    majorsRes.rows.forEach((m, idx) => {
      const codeKey = m.major_code.toLowerCase();
      if (!categories.some(c => c.id === codeKey)) {
        categories.push({ id: codeKey, label: m.major_name, color: colorPalette[idx % colorPalette.length] });
      }
    });

    usedCatRes.rows.forEach((r, idx) => {
      if (!categories.some(c => c.id === r.category)) {
        categories.push({
          id: r.category,
          label: r.category.toUpperCase(),
          color: colorPalette[(idx + majorsRes.rows.length) % colorPalette.length]
        });
      }
    });

    res.json({ success: true, categories });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// 2. DÀNH CHO ADMIN KIỂM DUYỆT (ManageCommunity.jsx)
// =============================================================================
router.get('/messages', requireAdmin, async (req, res) => {
  try {
    const { category, search, hasImage, isAi, penaltyStatus } = req.query;

    // Tự động giải phóng các tài khoản đã hết thời hạn khóa trước khi truy vấn
    await pool.query(`
      UPDATE users 
      SET is_locked = FALSE, lock_until = NULL, lock_reason = NULL 
      WHERE is_locked = TRUE AND lock_until IS NOT NULL AND lock_until <= CURRENT_TIMESTAMP
    `).catch(() => {});

    let query = `
      SELECT 
        m.id, 
        m.category, 
        m.user_id, 
        COALESCE(u.name, 'Sinh viên') AS user_name, 
        u.student_code,
        u.class_name,
        COALESCE(u.avatar, '') AS avatar, 
        m.content, 
        m.image_url, 
        m.is_ai,
        m.is_anonymous,
        m.reply_to AS "replyTo",
        COALESCE(m.is_recalled, false) AS "is_recalled",
        TO_CHAR(m.created_at, 'DD/MM/YYYY HH24:MI:SS') AS "createdAt",
        TO_CHAR(m.created_at, 'HH24:MI') AS time,
        COALESCE(u.warning_count, 0) AS warning_count,
        COALESCE(u.warning_reason, u.last_warning_reason) AS warning_reason,
        CASE 
          WHEN u.is_locked = TRUE AND (u.lock_until IS NULL OR u.lock_until > CURRENT_TIMESTAMP) THEN TRUE
          ELSE FALSE
        END AS is_currently_locked,
        TO_CHAR(u.lock_until, 'HH24:MI DD/MM/YYYY') AS lock_until_formatted,
        u.lock_reason
      FROM community_messages m
      LEFT JOIN users u ON m.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (category && category !== 'all') {
      params.push(category);
      query += ` AND m.category = $${params.length}`;
    }
    if (hasImage === 'true') {
      query += ` AND m.image_url IS NOT NULL AND m.image_url <> ''`;
    }
    if (isAi === 'true') {
      query += ` AND m.is_ai = TRUE`;
    } else if (isAi === 'false') {
      query += ` AND (m.is_ai IS NULL OR m.is_ai = FALSE)`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (
        LOWER(m.content) ILIKE $${params.length} 
        OR LOWER(COALESCE(u.name, '')) ILIKE $${params.length}
        OR LOWER(COALESCE(u.student_code, '')) ILIKE $${params.length}
        OR LOWER(COALESCE(u.class_name, '')) ILIKE $${params.length}
      )`;
    }
    if (penaltyStatus === 'locked') {
      query += ` AND u.is_locked = TRUE AND (u.lock_until IS NULL OR u.lock_until > CURRENT_TIMESTAMP)`;
    } else if (penaltyStatus === 'warned') {
      query += ` AND COALESCE(u.warning_count, 0) > 0 AND (u.is_locked = FALSE OR u.is_locked IS NULL)`;
    }

    query += ` ORDER BY m.created_at DESC LIMIT 250`;
    const { rows } = await pool.query(query, params);

    // Thống kê đầy đủ cả 5 chỉ số (Sửa lỗi total_locked và total_warned bị 0)
    const [msgStatsRes, userStatsRes] = await Promise.all([
      pool.query(`
        SELECT 
          COUNT(*)::INT AS total,
          COUNT(CASE WHEN image_url IS NOT NULL AND image_url <> '' THEN 1 END)::INT AS with_image,
          COUNT(CASE WHEN is_ai = TRUE THEN 1 END)::INT AS ai_replies
        FROM community_messages
      `),
      pool.query(`
        SELECT 
          COUNT(CASE WHEN is_locked = TRUE AND (lock_until IS NULL OR lock_until > CURRENT_TIMESTAMP) THEN 1 END)::INT AS total_locked,
          COUNT(CASE WHEN COALESCE(warning_count, 0) > 0 AND (is_locked = FALSE OR is_locked IS NULL) THEN 1 END)::INT AS total_warned
        FROM users
      `)
    ]);

    res.json({
      success: true,
      messages: rows,
      stats: {
        ...msgStatsRes.rows[0],
        ...userStatsRes.rows[0]
      },
    });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.delete('/messages/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query(`DELETE FROM community_messages WHERE id = $1`, [id]);
    const io = req.app.get('io');
    if (io) await notifyMembers(io, 'message_deleted', Number(id));
    res.json({ success: true, message: 'Đã xóa tin nhắn!' });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.post('/messages/bulk-delete', requireAdmin, async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Danh sách ID không hợp lệ' });
    }
    await pool.query(`DELETE FROM community_messages WHERE id = ANY($1::int[])`, [ids]);
    const io = req.app.get('io');
    if (io) for (const id of ids) await notifyMembers(io, 'message_deleted', Number(id));
    res.json({ success: true, message: `Đã xóa ${ids.length} tin nhắn!` });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.post('/user/warn', requireAdmin, async (req, res) => {
  try {
    const { userId, userName = 'Sinh viên', reason, deleteMessageId } = req.body;
    if (!userId || !reason) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin người dùng hoặc lý do' });
    }

    const targetId = await resolveUserId(userId);
    if (!targetId) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng trong CSDL' });
    }

    const updateRes = await pool.query(
      `UPDATE users 
       SET warning_count = COALESCE(warning_count, 0) + 1, 
           warning_reason = $1, 
           last_warning_reason = $1 
       WHERE id = $2
       RETURNING warning_count`, 
      [reason, targetId]
    );

    const newWarnCount = updateRes.rows[0]?.warning_count || 1;
    const io = req.app.get('io');

    // Nếu Admin tích chọn xóa luôn tin nhắn vi phạm
    if (deleteMessageId) {
      await pool.query(`DELETE FROM community_messages WHERE id = $1`, [Number(deleteMessageId)]).catch(() => {});
      if (io) await notifyMembers(io, 'message_deleted', Number(deleteMessageId));
    }

    // Ghi log kiểm toán
    await pool.query(`
      INSERT INTO admin_audit_logs (actor_id, actor_name, actor_role, action, target, details)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [
      req.user?.id || null,
      req.user?.name || req.user?.full_name || 'Ban Quản Trị',
      req.user?.role || 'super_admin',
      'CẢNH BÁO VI PHẠM',
      `${userName} (#${targetId})`,
      `Lần ${newWarnCount} | Lý do: ${reason}`
    ]).catch(() => {});

    if (io) {
      const warningPayload = {
        userName: userName,
        warningCount: newWarnCount,
        reason: reason,
        warnedBy: 'Ban Quản Trị',
        timestamp: new Date().toISOString()
      };

      await notifyPenalty(io, targetId, ['admin_warning_received', 'user_warned'], warningPayload);
    }

    res.json({ success: true, message: `Đã gửi cảnh báo (Lần ${newWarnCount}) tới ${userName}!`, warningCount: newWarnCount });
  } catch (err) {
    console.error("Lỗi cảnh báo:", err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.post('/user/lock', requireAdmin, async (req, res) => {
  try {
    const { userId, userName = 'Sinh viên', duration, reason, deleteMessageId } = req.body;
    if (!userId || !duration || !reason) {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp đầy đủ thông tin thời hạn và lý do' });
    }

    let lockUntil = null;
    let durationText = 'Vĩnh viễn';

    if (duration === '1h' || duration === 'lock_1h') {
      lockUntil = new Date(Date.now() + 60 * 60 * 1000);
      durationText = '1 Giờ';
    } else if (duration === '24h' || duration === 'lock_24h') {
      lockUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
      durationText = '24 Giờ';
    }

    const targetId = await resolveUserId(userId);
    if (!targetId) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }

    await pool.query(
      `UPDATE users SET is_locked = TRUE, lock_until = $1, lock_reason = $2 WHERE id = $3`,
      [lockUntil, reason, targetId]
    );

    const io = req.app.get('io');
    if (deleteMessageId) {
      await pool.query(`DELETE FROM community_messages WHERE id = $1`, [Number(deleteMessageId)]).catch(() => {});
      if (io) await notifyMembers(io, 'message_deleted', Number(deleteMessageId));
    }

    await pool.query(`
      INSERT INTO admin_audit_logs (actor_id, actor_name, actor_role, action, target, details)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [
      req.user?.id || null,
      req.user?.name || req.user?.full_name || 'Ban Quản Trị',
      req.user?.role || 'super_admin',
      'KHÓA TÀI KHOẢN',
      `${userName} (#${targetId})`,
      `Thời hạn: ${durationText} | Lý do: ${reason}`
    ]).catch(() => {});

    if (io) {
      await notifyPenalty(io, targetId, ['user_locked'], { userName, isLocked: true, lockUntil, reason, durationText });
    }
    res.json({ success: true, message: `Đã khóa tài khoản (${durationText}) thành công!`, lockUntil });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.post('/user/unlock', requireAdmin, async (req, res) => {
  try {
    const { userId, userName = 'Sinh viên', reason } = req.body;
    const targetId = await resolveUserId(userId);

    if (!targetId) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }

    await pool.query(
      `UPDATE users 
       SET is_locked = FALSE, lock_until = NULL, lock_reason = NULL, warning_count = 0, warning_reason = NULL
       WHERE id = $1`,
      [targetId]
    );

    await pool.query(`
      INSERT INTO admin_audit_logs (actor_id, actor_name, actor_role, action, target, details)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [
      req.user?.id || null,
      req.user?.name || req.user?.full_name || 'Ban Quản Trị',
      req.user?.role || 'super_admin',
      'MỞ KHÓA TÀI KHOẢN',
      `${userName} (#${targetId})`,
      reason || 'Admin ân xá gỡ phạt'
    ]).catch(() => {});

    const io = req.app.get('io');
    if (io) {
      await notifyPenalty(io, targetId, ['user_unlocked'], { userName, isLocked: false });
    }
    res.json({ success: true, message: `Đã mở khóa và xóa cảnh báo cho ${userName}!` });
  } catch (err) {
    console.error('Lỗi community.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;