// utils/validate.js
// [P2][P7] Kiểm tra & làm sạch dữ liệu đầu vào dùng chung.

// Bỏ thẻ HTML, ký tự điều khiển, gộp khoảng trắng và cắt độ dài tối đa
const cleanText = (value, max = 100) =>
  String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

// Ngày dạng YYYY-MM-DD và phải là ngày có thật (chặn 2026-13-45, 2026-02-30)
const isValidDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

module.exports = { cleanText, isValidDate };
