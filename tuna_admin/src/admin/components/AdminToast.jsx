// src/admin/components/AdminToast.jsx
// Thông báo dạng toast cho trang quản trị (thay cho window.alert chặn màn hình).
// Màu nền đậm để chữ trắng đạt tương phản ≥ 4.5:1.
import React, { useCallback, useEffect, useRef, useState } from "react";

const TONES = {
  success: { bg: "#047857", icon: "bi-check-circle-fill" },
  error: { bg: "#b91c1c", icon: "bi-exclamation-triangle-fill" },
  warning: { bg: "#b45309", icon: "bi-exclamation-circle-fill" },
  info: { bg: "#1d4ed8", icon: "bi-info-circle-fill" },
};

// Đoán mức độ từ nội dung cũ của alert (giữ nguyên câu chữ đã có)
export const guessToastType = (message) => {
  const text = String(message ?? "");
  if (/^\s*(✅|🎉|👍)|thành công|đã (lưu|xóa|cập nhật|tạo|duyệt|gửi|khóa|mở|bật|tắt|nhập|phát hành|ẩn|hiện|dọn|xếp)/i.test(text)) return "success";
  if (/^\s*(⚠️|⚠)|vui lòng|hãy chọn|chưa chọn|cần chọn|không được để trống|tối đa|tối thiểu/i.test(text)) return "warning";
  if (/^\s*(❌|⛔|🚫)|lỗi|thất bại|không thể|không (tìm thấy|hợp lệ|có quyền|kết nối)|từ chối/i.test(text)) return "error";
  return "info";
};

export const useAdminToast = (duration = 4000) => {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);

  const showToast = useCallback(
    (message, type) => {
      clearTimeout(timer.current);
      setToast({ message: String(message ?? ""), type: type || guessToastType(message), key: Date.now() });
      timer.current = setTimeout(() => setToast(null), duration);
    },
    [duration]
  );

  const hideToast = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { toast, showToast, hideToast };
};

export const AdminToast = ({ toast, onClose }) => {
  if (!toast) return null;
  const tone = TONES[toast.type] || TONES.info;

  return (
    <div
      key={toast.key}
      role={toast.type === "error" ? "alert" : "status"}
      aria-live="polite"
      className="position-fixed d-flex align-items-start gap-2 px-3 py-2.5 rounded-4 shadow-lg text-white"
      style={{
        top: "16px",
        right: "16px",
        left: "auto",
        zIndex: 200000,
        maxWidth: "min(420px, calc(100vw - 32px))",
        backgroundColor: tone.bg,
        fontSize: "13px",
        whiteSpace: "pre-line",
      }}
    >
      <i className={`bi ${tone.icon} mt-1`} aria-hidden="true"></i>
      <span className="fw-semibold flex-grow-1" style={{ lineHeight: 1.45 }}>{toast.message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng thông báo"
        className="btn btn-sm p-0 border-0 text-white"
        style={{ lineHeight: 1 }}
      >
        <i className="bi bi-x-lg" aria-hidden="true"></i>
      </button>
    </div>
  );
};
