// src/components/NotificationModal.jsx
// [NT-2] Thông báo dạng ngăn trượt từ dưới lên (cùng kiểu với bảng đổi ảnh đại diện).
// [R4] Danh sách đã đọc / đã xóa lưu RIÊNG theo tài khoản.
import { useState, useEffect, useCallback, useRef } from "react";

import { API_BASE, getAuthToken } from "../config";
import { useBackLayer } from "../services/backStack";
import { getDaily, setDaily } from "../services/dailyProgress";
import { confirmAction } from "./ConfirmSheet";
import { EmptyPath } from "./PageHero";
import { PushPrompt } from "./PushPrompt"; // [NGHI2]

const READ_KEY = "tuna_noti_read";
const DELETED_KEY = "tuna_noti_deleted";
const MAX_IDS = 200;
const REFRESH_AFTER_MS = 60 * 1000; // quay lại app sau >= 1 phút thì tải lại

const loadIds = (key) => {
  try {
    const v = JSON.parse(getDaily(key) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const saveIds = (key, ids) => setDaily(key, JSON.stringify(Array.from(new Set(ids)).slice(-MAX_IDS)));

// [NT-1] Server gửi tên icon (vd "bi-fire ..."); màu lấy theo bảng cố định ở app
// (class màu viết ở server không được Tailwind quét nên có thể không tồn tại trong CSS).
const TONES = {
  "bi-fire": { fg: "#d97706", bg: "#fffbeb" },
  "bi-trophy-fill": { fg: "#059669", bg: "#ecfdf5" },
  "bi-journal-bookmark-fill": { fg: "#0045ce", bg: "#eff4ff" },
  "bi-calendar-x-fill": { fg: "#be123c", bg: "#fff1f2" }, // [NGHI1] báo nghỉ
  "bi-calendar-check-fill": { fg: "#059669", bg: "#ecfdf5" },
  "bi-calendar-plus-fill": { fg: "#7c3aed", bg: "#f5f3ff" },
};
const iconOf = (item) => {
  const name = String(item.icon || "")
    .split(/\s+/)
    .find((c) => /^bi-[a-z0-9-]+$/.test(c));
  return name || "bi-bell";
};

export const NotificationModal = ({ isOpen, onClose, onNavigate, onUnreadChange }) => {
  useBackLayer(isOpen, onClose);
  const [notifications, setNotifications] = useState([]);
  const [loaded, setLoaded] = useState(false); // đã tải xong ít nhất 1 lần
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const lastFetchRef = useRef(0);

  const fetchNotifications = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setNotifications([]);
      setLoaded(true);
      return;
    }
    setLoading(true);
    lastFetchRef.current = Date.now();
    try {
      const res = await fetch(`${API_BASE}/student/notifications`, { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) throw new Error("bad response");

      const readIds = loadIds(READ_KEY);
      const deletedIds = loadIds(DELETED_KEY);
      setNotifications(
        json.data
          .filter((item) => !deletedIds.includes(item.id))
          .map((item) => ({ ...item, isRead: item.isRead || readIds.includes(item.id) }))
      );
      setFailed(false);
    } catch (err) {
      // [NT-3] Lỗi mạng: giữ danh sách đang có, chỉ báo lỗi khi chưa có gì để hiện
      setFailed(true);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  // Tải khi vào app (để chuông đúng số), mỗi lần mở, sau khi làm xong nhiệm vụ (streak đổi),
  // và khi quay lại app sau một lúc.
  useEffect(() => {
    fetchNotifications();
    const onTaskDone = () => fetchNotifications();
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetchRef.current > REFRESH_AFTER_MS) {
        fetchNotifications();
      }
    };
    window.addEventListener("tuna_study_task_completed", onTaskDone);
    window.addEventListener("tuna_student_notice", onTaskDone); // [NGHI1] vừa có tin báo nghỉ / học bù
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("tuna_study_task_completed", onTaskDone);
      window.removeEventListener("tuna_student_notice", onTaskDone);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (isOpen) fetchNotifications();
  }, [isOpen, fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  useEffect(() => {
    if (onUnreadChange) onUnreadChange(unreadCount);
  }, [unreadCount, onUnreadChange]);

  const handleItemClick = (noti) => {
    saveIds(READ_KEY, [...loadIds(READ_KEY), noti.id]);
    setNotifications((prev) => prev.map((item) => (item.id === noti.id ? { ...item, isRead: true } : item)));
    onClose();
    if (onNavigate && noti.targetTab) onNavigate(noti.targetTab);
  };

  const handleMarkAllRead = () => {
    saveIds(READ_KEY, [...loadIds(READ_KEY), ...notifications.map((n) => n.id)]);
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
  };

  const handleDeleteItem = (e, notiId) => {
    e.stopPropagation();
    saveIds(DELETED_KEY, [...loadIds(DELETED_KEY), notiId]);
    setNotifications((prev) => prev.filter((item) => item.id !== notiId));
  };

  const handleClearAll = async () => {
    if (notifications.length === 0) return;
    const ok = await confirmAction({
      title: "Xóa tất cả thông báo?",
      message: "Các thông báo hiện có sẽ bị ẩn khỏi danh sách của bạn.",
      confirmText: "Xóa tất cả",
      danger: true,
    });
    if (!ok) return;
    saveIds(DELETED_KEY, [...loadIds(DELETED_KEY), ...notifications.map((n) => n.id)]);
    setNotifications([]);
  };

  if (!isOpen) return null;

  const showSkeleton = !loaded && loading;
  const showError = loaded && failed && notifications.length === 0;

  return (
    <div className="backdrop-enter fixed inset-0 z-[60] bg-slate-900/50 flex items-end" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tuna-noti-title"
        className="sheet-enter w-full bg-white rounded-t-[28px] shadow-2xl flex flex-col"
        style={{ maxHeight: "calc(100% - var(--top-inset, 38px) - 16px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Đầu ngăn */}
        <div className="px-[20px] pt-2 pb-3 border-b border-slate-100 shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto mb-3" aria-hidden="true"></div>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h3 id="tuna-noti-title" className="text-[18px] font-bold text-slate-900 m-0 leading-tight">
                Thông báo
              </h3>
              <p className="text-[13px] text-slate-500 m-0 mt-0.5" aria-live="polite">
                {loading && loaded
                  ? "Đang cập nhật…"
                  : showError
                  ? "Chưa có kết nối"
                  : unreadCount > 0
                  ? `${unreadCount} tin chưa đọc`
                  : "Bạn đã đọc hết"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="press h-10 px-3 rounded-full border-0 bg-[#eff4ff] text-[#0045ce] text-[13px] font-bold whitespace-nowrap shrink-0"
              >
                Đã đọc hết
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="press tap-target w-9 h-9 rounded-full border-0 bg-slate-100 text-slate-600 flex items-center justify-center"
            >
              <i className="bi bi-x-lg text-[14px]" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        {/* Danh sách */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2" style={{ WebkitOverflowScrolling: "touch" }}>
          <PushPrompt />
          {showSkeleton ? (
            <div aria-label="Đang tải thông báo">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3 items-start px-2 py-3">
                  <div className="w-10 h-10 rounded-2xl bg-slate-100 shrink-0" />
                  <div className="flex-1 pt-1">
                    <div className="h-3 rounded bg-slate-100 w-3/5 mb-2" />
                    <div className="h-3 rounded bg-slate-100 w-11/12" />
                  </div>
                </div>
              ))}
            </div>
          ) : showError ? (
            <div className="text-center py-10 px-6">
              <i className="bi bi-wifi-off text-[28px] text-slate-400" aria-hidden="true"></i>
              <p className="text-[15px] font-bold text-slate-800 m-0 mt-2">Chưa tải được thông báo</p>
              <p className="text-[13px] text-slate-500 m-0 mt-1">Kiểm tra kết nối mạng rồi thử lại.</p>
              <button
                type="button"
                onClick={fetchNotifications}
                className="press mt-4 h-11 px-5 rounded-2xl border-0 bg-[#0045ce] text-white text-[14px] font-bold"
              >
                Thử lại
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="text-center py-10 px-6">
              <EmptyPath className="mx-auto" />
              <p className="text-[15px] font-bold text-slate-800 m-0 mt-3">Không có thông báo mới</p>
              <p className="text-[13px] text-slate-500 m-0 mt-1">Báo nghỉ, nhắc giữ chuỗi và học liệu mới sẽ hiện ở đây.</p>
            </div>
          ) : (
            <ul className="list-none m-0 p-0 space-y-1">
              {notifications.map((item) => {
                const icon = iconOf(item);
                const tone = TONES[icon] || TONES["bi-journal-bookmark-fill"];
                return (
                  <li key={item.id} className="relative">
                    <button
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className={`press w-full text-left flex gap-3 items-start rounded-2xl border-0 pl-2 pr-11 py-3 ${
                        item.isRead ? "bg-transparent" : "bg-[#f5f8ff]"
                      }`}
                    >
                      <span
                        className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 text-[18px]"
                        style={{ color: tone.fg, backgroundColor: tone.bg }}
                        aria-hidden="true"
                      >
                        <i className={`bi ${icon}`}></i>
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-start gap-2">
                          {!item.isRead && (
                            <span className="w-2 h-2 mt-1.5 rounded-full bg-amber-500 shrink-0" aria-label="Chưa đọc"></span>
                          )}
                          <span
                            className={`text-[14px] leading-snug wrap-name ${
                              item.isRead ? "font-semibold text-slate-700" : "font-bold text-slate-900"
                            }`}
                          >
                            {item.title}
                          </span>
                        </span>
                        <span className="block text-[13px] leading-relaxed text-slate-500 mt-0.5 wrap-name">{item.desc}</span>
                        <span className="block text-[12px] text-slate-500 mt-1">{item.time}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteItem(e, item.id)}
                      aria-label={`Xóa thông báo: ${item.title}`}
                      className="tap-target absolute top-3 right-2 w-8 h-8 rounded-full border-0 bg-transparent text-slate-400 flex items-center justify-center"
                    >
                      <i className="bi bi-x-lg text-[13px]" aria-hidden="true"></i>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Chân ngăn */}
        {notifications.length > 0 && (
          <div
            className="px-[20px] pt-2 border-t border-slate-100 shrink-0 flex justify-center"
            style={{ paddingBottom: "calc(var(--sab, 0px) + 10px)" }}
          >
            <button
              type="button"
              onClick={handleClearAll}
              className="press h-11 px-4 rounded-full border-0 bg-transparent text-rose-600 text-[14px] font-bold flex items-center gap-1.5"
            >
              <i className="bi bi-trash3" aria-hidden="true"></i> Xóa tất cả
            </button>
          </div>
        )}
        {notifications.length === 0 && <div style={{ height: "calc(var(--sab, 0px) + 12px)" }} />}
      </div>
    </div>
  );
};

export default NotificationModal;
