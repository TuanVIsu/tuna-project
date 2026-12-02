// utils/publicError.js
// [P8] Không trả nguyên văn câu lỗi kỹ thuật (PostgreSQL, thư viện, stack) về client.
// Chỉ giữ lại câu tiếng Việt do chính code của mình ném ra (đã thân thiện), còn lại dùng câu chung.
// Chi tiết lỗi vẫn được console.error ở từng route để tra log.

const VI_CHARS = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const isDbError = (err) =>
  !!err && (typeof err.code === 'string' && /^[0-9A-Z]{5}$/.test(err.code) || 'severity' in err || 'routine' in err);

const publicError = (err, fallback = 'Lỗi hệ thống, vui lòng thử lại sau!') => {
  if (!err || isDbError(err)) return fallback;
  const msg = String(err.message || '');
  return msg && msg.length <= 200 && VI_CHARS.test(msg) ? msg : fallback;
};

// Lỗi do dữ liệu đầu vào sai kiểu (id không phải số, ngày sai, chuỗi quá dài...) → 400 thay vì 500
const BAD_INPUT_CODES = new Set(['22P02', '22007', '22008', '22001', '22003']);
const errorStatus = (err) => (err && BAD_INPUT_CODES.has(err.code) ? 400 : 500);

module.exports = { publicError, errorStatus, isDbError };
