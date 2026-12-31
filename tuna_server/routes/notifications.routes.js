// routes/notifications.routes.js — [NGHI2] Đăng ký / hủy nhận thông báo đẩy của sinh viên.
// Danh sách tin ở chuông vẫn là GET /api/student/notifications.
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { requireUser, getAuthUserId } = require('../middlewares/auth');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimit');
const { publicError, errorStatus } = require('../utils/publicError');
const { MAX_DEVICES, parseSubscription, publicKey } = require('../utils/push');

const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 60, keyFn: byUserOrIp });

const handle = (label, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error(`Lỗi ${label}:`, err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
};

// Khóa công khai để trình duyệt đăng ký; enabled = false khi server chưa cấu hình khóa VAPID
router.get('/push/key', requireUser, (req, res) => {
  const key = publicKey();
  res.json({ success: true, enabled: Boolean(key), publicKey: key });
});

router.post('/push/subscribe', requireUser, limiter, handle('/notifications/push/subscribe', async (req, res) => {
  if (!publicKey()) return res.status(503).json({ success: false, message: 'Trường chưa bật thông báo đẩy!' });
  const sub = parseSubscription(req.body);
  if (!sub) return res.status(400).json({ success: false, message: 'Thông tin thiết bị không hợp lệ!' });
  const userId = getAuthUserId(req);
  // Một trình duyệt chỉ thuộc tài khoản đang đăng nhập: người dùng trước (có thể ở trường khác) thôi nhận tin trên máy này.
  // Địa chỉ endpoint là chuỗi bí mật chỉ trình duyệt đó biết nên không ai gỡ được thiết bị của người khác.
  await pool.runAsPlatform(() => pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id <> $2', [sub.endpoint, userId]));
  await pool.query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, created_at = CURRENT_TIMESTAMP`,
    [userId, sub.endpoint, sub.p256dh, sub.auth]
  );
  await pool.query(
    `DELETE FROM push_subscriptions WHERE user_id = $1
       AND id NOT IN (SELECT id FROM push_subscriptions WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT ${MAX_DEVICES})`,
    [userId]
  );
  res.json({ success: true, message: 'Đã bật thông báo trên thiết bị này!' });
}));

router.post('/push/unsubscribe', requireUser, limiter, handle('/notifications/push/unsubscribe', async (req, res) => {
  const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.slice(0, 1000) : '';
  if (!endpoint) return res.status(400).json({ success: false, message: 'Thiếu thông tin thiết bị!' });
  await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [endpoint, getAuthUserId(req)]);
  res.json({ success: true, message: 'Đã tắt thông báo trên thiết bị này!' });
}));

module.exports = router;
