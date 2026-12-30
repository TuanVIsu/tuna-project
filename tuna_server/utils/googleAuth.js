// utils/googleAuth.js — kiểm tra ID token của Google cho cả đăng nhập sinh viên lẫn admin.
// GOOGLE_CLIENT_ID nhận một hoặc nhiều Client ID cách nhau bằng dấu phẩy (web, sau này thêm Android/iOS).
const { OAuth2Client } = require('google-auth-library');

const client = new OAuth2Client();

const clientIds = () =>
  String(process.env.GOOGLE_CLIENT_ID || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

// [J1] Không có Client ID thì verifyIdToken bỏ qua kiểm tra audience (nhận token của mọi ứng dụng),
// nên nơi gọi phải từ chối đăng nhập khi isConfigured() = false.
const isConfigured = () => clientIds().length > 0;

// Trả payload (email, email_verified, name, picture, sub) hoặc ném lỗi khi token sai/hết hạn/khác ứng dụng.
// Gọi qua module.exports.verify để bộ kiểm thử thay được bằng hàm giả (không gọi Google thật).
const verify = async (idToken) => {
  const ticket = await client.verifyIdToken({ idToken, audience: clientIds() });
  return ticket.getPayload() || {};
};

module.exports = { isConfigured, verify, clientIds };
