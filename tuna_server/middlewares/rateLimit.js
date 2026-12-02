// middlewares/rateLimit.js
// Bộ giới hạn tần suất đơn giản trong bộ nhớ (đủ cho 1 instance). Nếu chạy nhiều instance, nên chuyển sang Redis.

const createRateLimiter = ({ windowMs, max, keyFn, message }) => {
  const hits = new Map();

  // Dọn bản ghi hết hạn định kỳ để tránh rò rỉ bộ nhớ
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, Math.max(windowMs, 60 * 1000)).unref();

  return (req, res, next) => {
    const key = (keyFn ? keyFn(req) : null) || req.ip || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        message: message || `Bạn thao tác quá nhanh, vui lòng thử lại sau ${retryAfter} giây.`,
      });
    }
    next();
  };
};

const byUserOrIp = (req) => (req.user?.id ? `u:${req.user.id}` : `ip:${req.ip}`);

module.exports = { createRateLimiter, byUserOrIp };
