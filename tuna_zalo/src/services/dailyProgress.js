// src/services/dailyProgress.js
// [H4] Trạng thái "đã hoàn thành nhiệm vụ hôm nay" lưu RIÊNG theo từng tài khoản.
// Trước đây key dùng chung cho cả máy: tài khoản thứ 2 đăng nhập trên cùng điện thoại thấy
// nhiệm vụ "đã xong" nên không nộp được -> không được cộng XP / không lên bảng xếp hạng.

const getOwnerId = () => {
  try {
    const raw = localStorage.getItem("tuna_current_user") || localStorage.getItem("user");
    const u = raw && raw !== "undefined" ? JSON.parse(raw) : null;
    return String(u?.id || u?.student_code || "guest");
  } catch {
    return "guest";
  }
};

const scoped = (key) => `${key}__u${getOwnerId()}`;

export const getDaily = (key) => localStorage.getItem(scoped(key));

export const setDaily = (key, value) => localStorage.setItem(scoped(key), value);

// [SC3] Bỏ "môn trọng tâm hôm nay" đã khóa (Trang chủ lưu cả ngày) khi hồ sơ đổi lớp/ngành hoặc đổi trạng thái duyệt,
// để hệ luật chọn lại theo lịch đúng của lớp mới thay vì giữ môn của lớp cũ tới hết ngày.
export const resetTodayFocus = () => {
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  localStorage.removeItem(scoped(`tuna_today_focus_${day}`));
};
