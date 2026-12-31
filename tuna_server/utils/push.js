// utils/push.js — [NGHI2] Thông báo đẩy ra điện thoại/máy tính (Web Push), hiện cả khi đã đóng web.
// Cần hai biến môi trường VAPID_PUBLIC_KEY và VAPID_PRIVATE_KEY (tạo bằng: npx web-push generate-vapid-keys).
// Thiếu hoặc sai khóa thì phần đẩy tự tắt; chuông thông báo và tin trong app vẫn chạy bình thường.
const webpush = require('web-push');
const pool = require('../config/db');

const MAX_DEVICES = 5; // mỗi sinh viên giữ tối đa 5 thiết bị gần nhất
const BATCH = 20; // số tin gửi cùng lúc
const TTL_SECONDS = 24 * 60 * 60; // máy tắt mạng: giữ tin tối đa 1 ngày

// Server chỉ gọi tới máy chủ thông báo của trình duyệt. Địa chỉ do client gửi lên nên phải lọc,
// nếu không kẻ xấu có thể bắt server gọi vào địa chỉ nội bộ (SSRF).
const PUSH_HOSTS = [
  /^(fcm|android)\.googleapis\.com$/, // Chrome, Edge Android, Samsung Internet
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*push\.apple\.com$/, // Safari, iPhone
  /^([a-z0-9-]+\.)*notify\.windows\.com$/, // Edge Windows
];
const BASE64URL = /^[A-Za-z0-9_-]+=*$/;

/** Kiểm tra đăng ký do trình duyệt gửi lên; trả { endpoint, p256dh, auth } hoặc null. */
const parseSubscription = (body) => {
  const { endpoint, keys } = body || {};
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return null;
  if (typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') return null;
  if (keys.p256dh.length > 200 || keys.auth.length > 100 || !BASE64URL.test(keys.p256dh) || !BASE64URL.test(keys.auth)) return null;
  if (Buffer.from(keys.p256dh, 'base64url').length !== 65 || Buffer.from(keys.auth, 'base64url').length < 16) return null;
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !PUSH_HOSTS.some((re) => re.test(url.hostname))) return null;
  return { endpoint: url.href, p256dh: keys.p256dh, auth: keys.auth };
};

// Đọc khóa ở mỗi lần dùng; chỉ kiểm tra lại (và cảnh báo) khi giá trị đổi
let checked = { id: null, details: null };
const vapid = () => {
  const publicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const id = `${publicKey}|${privateKey}`;
  if (checked.id === id) return checked.details;
  checked = { id, details: null };
  if (!publicKey && !privateKey) return null;
  const subject = String(process.env.VAPID_SUBJECT || process.env.RENDER_EXTERNAL_URL || 'https://tuna-project.onrender.com').trim();
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    checked.details = { subject, publicKey, privateKey };
  } catch (err) {
    console.warn('⚠️ [NGHI2] Thông báo đẩy bị tắt vì khóa VAPID không hợp lệ:', err.message); // câu lỗi không chứa khóa
  }
  return checked.details;
};
const publicKey = () => vapid()?.publicKey || null;

// Hàm gửi thật, tách ra để bộ kiểm thử thay bằng hàm giả
const transport = { send: (subscription, payload, options) => webpush.sendNotification(subscription, payload, options) };

/**
 * Gửi thông báo đẩy tới mọi thiết bị của các sinh viên. Không ném lỗi: đẩy hỏng không được làm hỏng thao tác chính.
 * @param {number[]} userIds
 * @param {{ title: string, body: string, tab?: string, tag?: string }} notice
 * @param {{ ttl?: number }} [opts]  số giây giữ tin khi máy đang tắt mạng
 */
const sendPush = async (userIds, notice, { ttl = TTL_SECONDS } = {}) => {
  const result = { sent: 0, removed: 0, failed: 0 };
  const details = vapid();
  if (!details || !userIds.length) return result;
  try {
    const { rows } = await pool.query('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ANY($1::int[])', [userIds]);
    const payload = JSON.stringify(notice);
    const options = { vapidDetails: details, TTL: ttl, urgency: 'high', timeout: 10000 };
    const dead = [];
    const codes = new Set();
    for (let i = 0; i < rows.length; i += BATCH) {
      await Promise.all(rows.slice(i, i + BATCH).map((r) =>
        transport.send({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload, options).then(
          () => { result.sent += 1; },
          (err) => {
            // 404/410: người dùng đã tắt thông báo hoặc gỡ app -> bỏ thiết bị này
            if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(r.id);
            else { result.failed += 1; codes.add(err?.statusCode || err?.code || 'lỗi mạng'); }
          }
        )
      ));
    }
    if (dead.length) {
      await pool.query('DELETE FROM push_subscriptions WHERE id = ANY($1::int[])', [dead]);
      result.removed = dead.length;
    }
    if (result.failed) console.warn(`⚠️ [NGHI2] ${result.failed} thông báo đẩy không gửi được (${[...codes].join(', ')})`);
  } catch (err) {
    console.error('[NGHI2] Lỗi gửi thông báo đẩy:', err.message);
  }
  return result;
};

module.exports = { MAX_DEVICES, parseSubscription, publicKey, sendPush, transport };
