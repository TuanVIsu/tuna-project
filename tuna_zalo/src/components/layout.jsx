// src/components/layout.jsx
import { useState, useEffect } from "react";
import { Header } from "./Header";
import { BottomBar } from "./BottomBar";
import { avatarUrlOf } from "../services/avatar";
import { NotificationModal } from "./NotificationModal";
import { ConfirmHost } from "./ConfirmSheet";
import { StudentAlerts } from "./StudentAlerts"; // [NGHI1]
import { greetingFor } from "../services/greeting";

// Avatar mặc định học sinh 3D
const DEFAULT_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80";

export const Layout = ({ children, activeTab, setActiveTab, currentUser, onNavigate }) => {
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0); // [R4] số thật do NotificationModal báo lên
  // [N1] Tiến độ nhiệm vụ hôm nay cho vòng quanh avatar (Trang chủ phát sự kiện "tuna_daily_progress")
  const [dailyProgress, setDailyProgress] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("tuna_daily_progress") || "null");
    } catch {
      return null;
    }
  });
  useEffect(() => {
    const onProgress = (e) => {
      setDailyProgress(e.detail);
      try {
        sessionStorage.setItem("tuna_daily_progress", JSON.stringify(e.detail));
      } catch {}
    };
    window.addEventListener("tuna_daily_progress", onProgress);
    return () => window.removeEventListener("tuna_daily_progress", onProgress);
  }, []);

  // [GR1] Lời chào theo khung giờ; kiểm tra mỗi phút, chỉ vẽ lại khi sang khung mới (để app mở qua 18h vẫn đổi đúng)
  const [greeting, setGreeting] = useState(() => greetingFor(new Date().getHours()));
  useEffect(() => {
    const timer = setInterval(() => setGreeting(greetingFor(new Date().getHours())), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // Lấy họ tên đầy đủ từ props hoặc localStorage
  const getRawName = () => {
    if (currentUser?.name) return currentUser.name;
    try {
      const stored = localStorage.getItem("user") || localStorage.getItem("user_info");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.name) return parsed.name;
      }
    } catch (e) {}
    return localStorage.getItem("tuna_user_name") || "Sinh viên";
  };

  // Logic lấy 2 từ cuối của tên (Ví dụ: "Nguyễn Văn A" -> "Văn A")
  const formatDisplayName = (fullName) => {
    if (!fullName) return "Sinh viên";
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 2) return fullName.trim();
    return parts.slice(-2).join(" ");
  };

  const rawName = getRawName();
  const shortName = formatDisplayName(rawName);

  // [A2] Ảnh tự tải lên (avatarVersion) ưu tiên trước, rồi tới avatar cũ, cuối cùng là ảnh mặc định
  const userAvatar = avatarUrlOf(currentUser) || (() => {
    try {
      const stored = localStorage.getItem("user");
      if (stored) return avatarUrlOf(JSON.parse(stored));
    } catch (e) {}
    return null;
  })() || DEFAULT_AVATAR;

  return (
    <div className="app-frame flex flex-col w-full min-w-0 bg-[var(--tuna-surface)] text-slate-800 font-sans select-none overflow-hidden relative">
      <Header
        userName={shortName}
        avatarUrl={userAvatar}
        greeting={greeting}
        progress={dailyProgress}
        notificationCount={unreadCount}
        onNotificationClick={() => {
          setShowNotificationModal(true);
        }}
      />

      <main className="flex-1 overflow-y-auto px-4 pt-3 w-full" style={{ paddingBottom: "calc(var(--bottom-bar-height, 68px) + var(--sab, 0px) + 32px)" }}>
        {children}
      </main>

      <BottomBar activeTab={activeTab} setActiveTab={setActiveTab} />

      <NotificationModal
        isOpen={showNotificationModal}
        onClose={() => setShowNotificationModal(false)}
        onUnreadChange={setUnreadCount}
        onNavigate={(tab) => {
          // [B1] Dùng bộ điều hướng chung của trang chính: "library" mở kho học liệu,
          // trước đây bị đặt thẳng làm tab nên rơi về Trang chủ.
          if (onNavigate) onNavigate(tab);
          else if (setActiveTab) setActiveTab(tab);
        }}
      />

      <StudentAlerts onNavigate={onNavigate} />
      <ConfirmHost />
    </div>
  );
};

export default Layout;