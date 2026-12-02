// src/components/ScreenBar.jsx
// [N7] Thanh trên dùng chung cho các màn toàn màn hình (Lịch học, Thư viện, Khảo sát, đọc tài liệu, làm bài):
// nút quay lại bên trái, tiêu đề, phụ đề, vùng nút bên phải. Chừa khoảng trên và chỗ cho cụm "… ✕" của Zalo.
import React from "react";

export const ScreenBar = ({ title, subtitle, onBack, right, backLabel = "Quay lại" }) => (
  <div className="hero-surface sticky top-0 z-20 w-full text-white shrink-0 rounded-b-[24px] shadow-[0_10px_24px_-14px_rgba(11,36,102,0.7)]">
    <div style={{ height: "var(--top-inset)" }} />
    <div className="flex items-center gap-2 pl-2 pr-2 h-[56px]">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="press w-11 h-11 shrink-0 rounded-full border-0 bg-transparent text-white flex items-center justify-center"
        >
          <i className="bi bi-arrow-left text-[20px]" aria-hidden="true"></i>
        </button>
      )}
      <div className={`min-w-0 flex-1 leading-tight ${onBack ? "" : "pl-2"}`}>
        <h2 className="m-0 text-[17px] font-bold truncate">{title}</h2>
        {subtitle && <p className="m-0 text-xs text-blue-100/85 truncate">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0 flex items-center gap-1.5">{right}</div>}
      <div className="w-[96px] shrink-0 pointer-events-none" aria-hidden="true" />
    </div>
  </div>
);

export default ScreenBar;
