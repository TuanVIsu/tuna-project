// src/components/AppToast.jsx
// Toast thông báo trong app (thay cho window.alert: alert trong Zalo hiện hộp thoại kèm tên miền và chặn màn hình).
// Màu nền đậm để chữ trắng đạt tương phản ≥ 4.5:1 (WCAG AA).
import React, { useCallback, useEffect, useRef, useState } from "react";

const TONES = {
  success: { bg: "rgba(4, 120, 87, 0.97)", icon: "bi-check2-circle" },
  error: { bg: "rgba(185, 28, 28, 0.97)", icon: "bi-exclamation-triangle-fill" },
  warning: { bg: "rgba(180, 83, 9, 0.97)", icon: "bi-exclamation-circle-fill" },
  info: { bg: "rgba(29, 78, 216, 0.97)", icon: "bi-info-circle-fill" },
};

export const useToast = (duration = 3200) => {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);

  const showToast = useCallback(
    (message, type = "success") => {
      clearTimeout(timer.current);
      setToast({ message, type });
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

export const AppToast = ({ toast, onClose }) => {
  if (!toast) return null;
  const tone = TONES[toast.type] || TONES.info;

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      aria-live="polite"
      className="fixed left-3 right-3 z-[1200] mx-auto max-w-md flex items-center gap-2.5 px-3.5 py-3 rounded-2xl shadow-xl text-white"
      style={{ top: "calc(var(--top-inset) + 12px)", backgroundColor: tone.bg }}
    >
      <i className={`bi ${tone.icon} text-base shrink-0`} aria-hidden="true"></i>
      <span className="text-xs font-bold leading-snug flex-1 min-w-0">{toast.message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng thông báo"
        className="tap-target w-6 h-6 rounded-full bg-white/20 text-white flex items-center justify-center border-0 cursor-pointer shrink-0"
      >
        <i className="bi bi-x text-sm" aria-hidden="true"></i>
      </button>
    </div>
  );
};
