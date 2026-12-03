// src/services/session.js
// [S-2] Dọn dữ liệu phiên đăng nhập dùng chung cho "Đăng xuất" và "Phiên hết hạn".
export const SESSION_EXPIRED_EVENT = "tuna_session_expired";
// Lời nhắc hiển thị ở màn đăng nhập sau khi trang tải lại vì phiên hết hạn
export const SESSION_NOTICE_KEY = "tuna_session_notice";

const SESSION_KEYS = ["user_token", "token", "user_role", "user_info", "user", "tuna_current_user", "tuna_user_id"];
// [J3] Số liệu tạm của tài khoản cũ (để người đăng nhập sau không thấy XP/chuỗi ngày của người trước)
// [SC1] + lịch lớp lưu trong máy (người đăng nhập sau không thấy thời khóa biểu của người trước)
const CACHED_STATS_KEYS = ["user_study_xp", "user_current_streak", "tuna_user_name", "user_academic_profile", "user_custom_schedules"];
const LOGIN_PREFILL_KEY = "tuna_login_prefill";

/** forgetLogin: chủ động đăng xuất thì quên luôn email/MSSV đã ghi nhớ; hết phiên thì giữ lại để điền sẵn */
export const clearSession = ({ forgetLogin = false } = {}) => {
  [...SESSION_KEYS, ...CACHED_STATS_KEYS].forEach((k) => localStorage.removeItem(k));
  if (forgetLogin) localStorage.removeItem(LOGIN_PREFILL_KEY);
};
