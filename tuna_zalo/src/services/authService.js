// tuna_zalo/src/services/authService.js

// 1. Chỉ lấy user đã lưu, tuyệt đối không gán cứng tên "Minh"
export const getInitialUser = () => {
  try {
    // Phiên đăng nhập cũ chưa có JWT -> yêu cầu xác thực OTP lại để nhận token
    const token = localStorage.getItem("token") || localStorage.getItem("user_token");
    if (!token || token === "null" || token === "undefined") return null;

    const saved = localStorage.getItem("tuna_current_user") || localStorage.getItem("user");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && (parsed.id || parsed.zalo_id || parsed.student_code)) return parsed;
    }
  } catch (e) {}
  return null;
};

export const autoZaloLogin = async () => {
  return getInitialUser();
};

export const getCurrentUser = () => getInitialUser();