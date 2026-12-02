// src/components/Header.jsx
// [M1] Vùng đầu trang xanh đậm có quầng sáng: avatar lớn, tên nổi bật, chuông bo vuông mờ.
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
  joinHero = false, // Trang chủ: vùng xanh nối liền xuống phần hero-band nên không bo góc
}) => {
  return (
    <header
      className={`hero-surface sticky top-0 z-50 w-full select-none text-white ${
        joinHero ? "" : "rounded-b-[24px] shadow-[0_8px_24px_-12px_rgba(0,40,140,0.5)]"
      }`}
    >
      <div className="safe-top-spacer" style={{ height: "var(--top-inset)" }} />

      <div className="relative flex items-center gap-3 pl-4 pr-2 h-[60px]">
        <img
          src={avatarUrl || DEFAULT_AVATAR}
          alt=""
          className="w-11 h-11 rounded-full object-cover shrink-0 ring-2 ring-white/50 shadow-[0_0_0_4px_rgba(255,255,255,0.08)]"
          onError={(e) => {
            e.target.src = DEFAULT_AVATAR;
          }}
        />

        <div className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs text-blue-100/80 truncate">{greeting}</span>
          <b className="block text-[17px] font-bold text-white truncate tracking-tight">{userName}</b>
        </div>

        {onSearchClick && (
          <button
            type="button"
            onClick={onSearchClick}
            aria-label="Tìm kiếm"
            className="press w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center border border-white/15 bg-white/10 text-white"
          >
            <i className="bi bi-search text-[17px]" aria-hidden="true"></i>
          </button>
        )}

        <button
          type="button"
          onClick={onNotificationClick}
          aria-label={notificationCount > 0 ? `Thông báo, ${notificationCount} chưa đọc` : "Thông báo"}
          className="press relative w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center border border-white/15 bg-white/10 text-white"
        >
          <i className="bi bi-bell-fill text-[17px]" aria-hidden="true"></i>
          {notificationCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#ef4444] text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-[#0a2a7a]">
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
