// src/services/friendlyError.js
// [L4] Đổi lỗi kỹ thuật (Failed to fetch, HTTP 502, Unexpected token <…) thành câu hướng dẫn
// người dùng hiểu được và biết phải làm gì tiếp.

const MESSAGES = {
  offline: "Không có kết nối mạng. Kiểm tra Wi-Fi/4G rồi thử lại.",
  network: "Không kết nối được máy chủ. Thử lại sau ít phút.",
  waking: "Máy chủ đang khởi động, thử lại sau khoảng 30 giây.",
  timeout: "Máy chủ phản hồi quá lâu. Thử lại sau ít phút.",
  auth: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.",
  tooLarge: "Tệp quá lớn. Hãy chọn tệp nhỏ hơn.",
  notFound: "Không tìm thấy dữ liệu yêu cầu.",
};

/**
 * @param {unknown} err       Error / chuỗi / response status
 * @param {string} [fallback] câu dùng khi không nhận ra loại lỗi
 */
export const friendlyError = (err, fallback = "Có lỗi xảy ra. Thử lại sau ít phút.") => {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return MESSAGES.offline;

  const status = Number(err?.status || err?.response?.status) || 0;
  const raw = String(err?.message ?? err ?? "");

  if (status === 401 || status === 403 || /\b(401|403)\b|jwt|token/i.test(raw)) return MESSAGES.auth;
  if (status === 413 || /\b413\b|too large|quá lớn/i.test(raw)) return MESSAGES.tooLarge;
  if (status === 404 || /\b404\b/.test(raw)) return MESSAGES.notFound;
  // [AI-ERR1] 503 kèm câu tiếng Việt đọc được từ JSON = server nói rõ lý do (hết lượt AI, AI tạm dừng…) -> giữ nguyên.
  // Chỉ trang HTML lúc Render đang khởi động (không đọc được JSON) mới báo "đang khởi động".
  if ([502, 503, 504].includes(status) && isServerVietnamese(raw)) return raw;
  if ([502, 503, 504].includes(status) || /\b50[234]\b|bad gateway|service unavailable|unexpected token\s*</i.test(raw))
    return MESSAGES.waking;
  if (err?.name === "AbortError" || /timeout|timed out|aborted/i.test(raw)) return MESSAGES.timeout;
  if (/failed to fetch|networkerror|network request failed|load failed|err_connection/i.test(raw)) return MESSAGES.network;

  // Câu tiếng Việt do server trả về (đã thân thiện) thì giữ nguyên
  if (isServerVietnamese(raw)) return raw;

  return fallback;
};

// Câu tiếng Việt ngắn do server gửi; loại câu kỹ thuật "Server không trả về JSON hợp lệ (503)…" của client
function isServerVietnamese(raw) {
  return (
    !!raw &&
    raw.length <= 160 &&
    !/JSON hợp lệ/i.test(raw) &&
    /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(raw)
  );
}

export default friendlyError;
