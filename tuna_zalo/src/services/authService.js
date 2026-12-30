// src/services/authService.js — đọc người dùng đã đăng nhập (lưu ở localStorage sau đăng nhập Google)

// 1. Chỉ lấy user đã lưu, tuyệt đối không gán cứng tên "Minh"
export const getInitialUser = () => {
  try {
    // Chưa có JWT -> phải đăng nhập Google để nhận token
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

export const getCurrentUser = () => getInitialUser();