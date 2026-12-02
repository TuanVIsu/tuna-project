// src/components/Header.jsx
// [N1] Header TUNA: avatar có vòng tiến độ màu cam (số nhiệm vụ đã xong hôm nay), lời chào, tên, chuông tròn.
// Nền nối liền với dải PageHero của từng trang. Giữ --top-inset và chỗ cho cụm nút "… ✕" của Zalo.
import React from "react";

const DEFAULT_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80";

const RING = 2 * Math.PI * 23; // chu vi vòng tiến độ (r = 23)

export const Header = ({
  userName = "Sinh viên",
  greeting = "Chào buổi tối",
  avatarUrl = "",
  notificationCount = 1,
  onNotificationClick,
  onSearchClick,
  progress = null, // { done, total } nhiệm vụ hôm nay
}) => {
  const ratio = progress && progress.total > 0 ? Math.min(1, progress.done / progress.total) : 0;

  return (
    <header className="hero-surface sticky top-0 z-50 w-full select-none text-white">
      <div className="safe-top-spacer" style={{ height: "var(--top-inset)" }} />

      <div className="relative flex items-center gap-3 pl-3 pr-2 h-[60px]">
        <div
          className="relative w-[52px] h-[52px] shrink-0"
          role={progress ? "img" : undefined}
          aria-label={progress ? `Đã xong ${progress.done}/${progress.total} nhiệm vụ hôm nay` : undefined}
        >
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="23" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="3" />
            <circle
              cx="26"
              cy="26"
              r="23"
              fill="none"
              stroke="url(#tunaRing)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - ratio)}
              style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22,1,0.36,1)" }}
            />
            <defs>
              <linearGradient id="tunaRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#f97316" />
              </linearGradient>
            </defs>
          </svg>
          <img
            src={avatarUrl || DEFAULT_AVATAR}
            alt=""
            className="absolute inset-[6px] w-10 h-10 rounded-full object-cover"
            onError={(e) => {
              e.target.src = DEFAULT_AVATAR;
            }}
          />
          {progress && progress.total > 0 && (
            <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 px-1.5 rounded-full bg-amber-400 text-[10px] font-bold text-slate-900 leading-[15px] border-2 border-[#0a2a7a] whitespace-nowrap">
              {progress.done}/{progress.total}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs text-blue-100/80 truncate">{greeting}</span>
          <b className="block text-[17px] font-bold text-white truncate tracking-tight">{userName}</b>
        </div>

        {onSearchClick && (
          <button
            type="button"
            onClick={onSearchClick}
            aria-label="Tìm kiếm"
            className="press w-11 h-11 shrink-0 rounded-full flex items-center justify-center border-0 bg-white/10 text-white"
          >
            <i className="bi bi-search text-[17px]" aria-hidden="true"></i>
          </button>
        )}

        <button
          type="button"
          onClick={onNotificationClick}
          aria-label={notificationCount > 0 ? `Thông báo, ${notificationCount} chưa đọc` : "Thông báo"}
          className="press relative w-11 h-11 shrink-0 rounded-full flex items-center justify-center border-0 text-white"
          style={{ backgroundColor: "rgba(255,255,255,0.12)" }}
        >
          <i className="bi bi-bell text-[18px]" aria-hidden="true"></i>
          {notificationCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-[#0a2a7a]" aria-hidden="true" />
          )}
        </button>

        {/* Chừa chỗ cho cụm nút "… ✕" của Zalo */}
        <div className="w-[96px] shrink-0 pointer-events-none" aria-hidden="true" />
      </div>
    </header>
  );
};

export default Header;
