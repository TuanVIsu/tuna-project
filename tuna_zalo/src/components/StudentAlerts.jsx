// src/components/StudentAlerts.jsx
// [NGHI1] Chạy nền khi đã đăng nhập: giữ thời khóa biểu trong máy luôn mới và báo ngay khi có buổi học nghỉ / học bù.
//  - đang mở web: nhận tin qua socket, hiện thanh báo, chuông và Trang chủ cập nhật liền;
//  - mở lại web sau một lúc: tải lại lịch (trước đây chỉ tải khi mở Thời khóa biểu nên Trang chủ hiện lịch cũ);
//  - bấm vào thông báo đẩy trên điện thoại: mở Thời khóa biểu.
import { useEffect, useRef } from "react";

import { SERVER_URL, getAuthToken } from "../config";
import { refreshPush } from "../services/push";
import { AppToast, useToast } from "./AppToast";
import { syncStudentSchedules } from "./ScheduleModal";

const REFRESH_AFTER_MS = 60 * 1000;
const PUSH_TABS = ["schedule", "tasks"]; // nơi thông báo đẩy được phép mở

export const StudentAlerts = ({ onNavigate }) => {
  const { toast, showToast, hideToast } = useToast(8000);
  const navigateRef = useRef(onNavigate);
  useEffect(() => {
    navigateRef.current = onNavigate;
  });

  useEffect(() => {
    let lastSync = 0;
    let socket = null;
    let closed = false;
    const sync = () => {
      if (!getAuthToken()) return;
      lastSync = Date.now();
      syncStudentSchedules().catch(() => {}); // mất mạng: giữ lịch đang lưu
    };
    sync();
    refreshPush().catch(() => {});

    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastSync > REFRESH_AFTER_MS) sync();
    };
    document.addEventListener("visibilitychange", onVisible);

    // Thư viện socket tải ngầm sau khi trang đã hiện để không làm chậm lần mở đầu
    const timer = setTimeout(async () => {
      try {
        const { io } = await import("socket.io-client");
        if (closed) return;
        socket = io(SERVER_URL, { auth: (cb) => cb({ token: getAuthToken() }) });
        socket.on("student_notice", (notice) => {
          sync();
          window.dispatchEvent(new Event("tuna_student_notice"));
          showToast(`${notice?.title || "Có thay đổi lịch học"}. ${notice?.body || ""}`.trim(), ["cancelled", "moved"].includes(notice?.type) ? "warning" : "info");
        });
        // [LCN1] Vừa được duyệt (hoặc hồ sơ đổi trạng thái): lịch trong máy và Thời khóa biểu đang mở đổi theo ngay,
        // không cần mở lại app. Server chỉ gửi tin này tới đúng người; trang Hồ sơ tự hiện thanh báo.
        socket.onAny((event) => {
          if (!event.startsWith("user_verify_status_")) return;
          sync();
          window.dispatchEvent(new Event("tuna_student_notice"));
        });
      } catch {
        // không tải được thư viện: vẫn còn chuông và lần tải lại khi quay về app
      }
    }, 1500);

    // Bấm thông báo đẩy khi web đang mở (service worker gửi tin) hoặc đã đóng (mở bằng /?mo=schedule)
    const onMessage = (e) => {
      if (e.data?.type !== "tuna_open") return;
      sync();
      if (PUSH_TABS.includes(e.data.tab)) navigateRef.current?.(e.data.tab);
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    const params = new URLSearchParams(window.location.search);
    if (params.has("mo")) {
      const tab = params.get("mo");
      params.delete("mo");
      const rest = params.toString();
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
      if (PUSH_TABS.includes(tab)) navigateRef.current?.(tab);
    }

    return () => {
      closed = true;
      clearTimeout(timer);
      if (socket) socket.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [showToast]);

  return <AppToast toast={toast} onClose={hideToast} />;
};

export default StudentAlerts;
