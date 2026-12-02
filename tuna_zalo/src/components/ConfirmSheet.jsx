// src/components/ConfirmSheet.jsx
// [IOS-1] Hộp xác nhận / thông báo theo phong cách app, thay cho window.confirm / alert.
// Trong Zalo trên iOS, hộp mặc định của trình duyệt hiện tên miền làm tiêu đề (trông như lỗi)
// và không theo giao diện app.
//
// Cách dùng:  if (!(await confirmAction({ title, message, confirmText, danger: true }))) return;
//             await noticeAction({ title, message });
// <ConfirmHost /> được gắn 1 lần trong Layout; z-index 1250 để nằm trên mọi modal (cao nhất 1200).
import React, { useEffect, useRef, useState } from "react";
import { useBackLayer } from "../services/backStack";

let showRequest = null; // hàm do ConfirmHost đăng ký
const pending = []; // yêu cầu đến trước khi Host gắn xong

const request = (opts) =>
  new Promise((resolve) => {
    const item = { ...opts, resolve };
    if (showRequest) showRequest(item);
    else pending.push(item);
  });

export const confirmAction = ({ title = "Xác nhận", message = "", confirmText = "Đồng ý", cancelText = "Hủy", danger = false } = {}) =>
  request({ title, message, confirmText, cancelText, danger, single: false });

export const noticeAction = ({ title = "Thông báo", message = "", confirmText = "Đã hiểu" } = {}) =>
  request({ title, message, confirmText, single: true });

export const ConfirmHost = () => {
  const [queue, setQueue] = useState([]);
  const current = queue[0] || null;
  const confirmRef = useRef(null);

  useEffect(() => {
    showRequest = (item) => setQueue((q) => [...q, item]);
    if (pending.length) setQueue((q) => [...q, ...pending.splice(0)]);
    return () => {
      showRequest = null;
    };
  }, []);

  const finish = (value) => {
    if (!current) return;
    current.resolve(value);
    setQueue((q) => q.slice(1));
  };

  // Nút Back / Esc = Hủy (hoặc "Đã hiểu" với hộp thông báo)
  useBackLayer(!!current, () => finish(!!current?.single));

  useEffect(() => {
    if (current && confirmRef.current) confirmRef.current.focus();
  }, [current]);

  if (!current) return null;

  return (
    <div
      className="backdrop-enter fixed inset-0 z-[1250] bg-slate-900/50 flex items-end"
      onClick={() => finish(!!current.single)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="tuna-confirm-title"
        aria-describedby="tuna-confirm-msg"
        className="sheet-enter w-full bg-white rounded-t-[28px] px-[20px] pt-2 shadow-2xl"
        style={{ paddingBottom: "calc(var(--sab, 0px) + 16px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto mb-4" aria-hidden="true"></div>
        <h3 id="tuna-confirm-title" className="text-[17px] font-bold text-slate-900 m-0 mb-1.5">
          {current.title}
        </h3>
        {current.message && (
          <p id="tuna-confirm-msg" className="text-[14px] leading-relaxed text-slate-600 m-0 mb-[20px]">
            {current.message}
          </p>
        )}
        <div className="flex gap-2.5">
          {!current.single && (
            <button
              type="button"
              onClick={() => finish(false)}
              className="press flex-1 h-12 rounded-2xl border border-slate-200 bg-white text-slate-700 text-[15px] font-bold"
            >
              {current.cancelText}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            onClick={() => finish(true)}
            className={`press flex-1 h-12 rounded-2xl border-0 text-white text-[15px] font-bold ${
              current.danger ? "bg-rose-600" : "bg-[#0045ce]"
            }`}
          >
            {current.confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmHost;
