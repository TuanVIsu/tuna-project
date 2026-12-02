// src/components/Header.jsx
// [K1] Gộp 2 tầng thành 1 thanh xanh duy nhất: avatar + lời chào ngắn + chuông.
// Giữ khoảng đệm trên (--top-inset) và chừa chỗ cho cụm nút "… ✕" của Zalo ở góc phải.
import React from "react";

const DEFAULT_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80";

export const Header = ({
  userName = "Sinh viên",
  greeting = "Chào buổi tối",
  avatarUrl = "",
  notificationCount = 1,
  onNotificationClick,
  onSearchClick,
}) => {
  return (
    <header className="sticky top-0 z-50 w-full select-none bg-[#0045ce] text-white shadow-[0_2px_10px_rgba(0,40,120,0.18)]">
      <div className="safe-top-spacer" style={{ height: "var(--top-inset)" }} />

      <div className="flex items-center gap-2.5 pl-4 pr-2 h-[52px]">
        <img
          src={avatarUrl || DEFAULT_AVATAR}
          alt=""
          className="w-9 h-9 rounded-full object-cover shrink-0 ring-2 ring-white/40"
          onError={(e) => {
            e.target.src = DEFAULT_AVATAR;
          }}
        />

        <div className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs text-white/80 truncate">{greeting}</span>
          <b className="block text-[15px] font-bold text-white truncate">{userName}</b>
        </div>

        {onSearchClick && (
          <button
            type="button"
            onClick={onSearchClick}
            aria-label="Tìm kiếm"
            className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center border-0 bg-transparent text-white press"
          >
            <i className="bi bi-search text-[17px]" aria-hidden="true"></i>
          </button>
        )}

        <button
          type="button"
          onClick={onNotificationClick}
          aria-label={notificationCount > 0 ? `Thông báo, ${notificationCount} chưa đọc` : "Thông báo"}
          className="relative w-11 h-11 shrink-0 rounded-full flex items-center justify-center border-0 bg-white/15 text-white press"
        >
          <i className="bi bi-bell text-[18px]" aria-hidden="true"></i>
          {notificationCount > 0 && (
            <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-[#ef4444] text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-[#0045ce]">
              {notificationCount > 9 ? "9+" : notificationCount}
            </span>
          )}
        </button>

        {/* Chừa chỗ cho cụm nút "… ✕" của Zalo */}
        <div className="w-[96px] shrink-0 pointer-events-none" aria-hidden="true" />
      </div>
    </header>
  );
};

export default Header;
