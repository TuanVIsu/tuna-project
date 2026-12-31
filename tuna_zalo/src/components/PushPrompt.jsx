// src/components/PushPrompt.jsx — [NGHI2] Dòng bật/tắt thông báo đẩy ở đầu ngăn Thông báo.
import { useEffect, useState } from "react";

import { disablePush, enablePush, getPushState } from "../services/push";

const HELP = {
  denied: "Thông báo đang bị chặn. Mở cài đặt trang web của trình duyệt, cho phép Thông báo cho TUNA rồi mở lại.",
  "ios-install": "Trên iPhone: bấm nút Chia sẻ, chọn Thêm vào MH chính, rồi mở TUNA từ biểu tượng mới để bật thông báo.",
};

export const PushPrompt = () => {
  const [state, setState] = useState("none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getPushState().then((s) => {
      if (!cancelled) setState(s);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "none") return null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (state === "on") {
        await disablePush();
        setState("off");
      } else {
        setState(await enablePush());
      }
    } catch {
      setError("Chưa bật được thông báo trên máy này. Kiểm tra mạng rồi thử lại.");
    } finally {
      setBusy(false);
    }
  };

  const on = state === "on";
  return (
    <div className="mx-2 mt-1 mb-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center gap-3">
      <i className={`bi ${on ? "bi-bell-fill" : "bi-phone-vibrate"} text-[18px] text-[#0045ce] shrink-0`} aria-hidden="true"></i>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[13px] font-bold text-slate-900">{on ? "Thông báo đang bật trên máy này" : "Nhận tin báo nghỉ trên điện thoại"}</p>
        <p className={`m-0 mt-0.5 text-[12px] leading-snug ${error ? "text-rose-700" : "text-slate-600"}`} role={error ? "alert" : undefined}>
          {error || HELP[state] || (on ? "Có buổi nghỉ hay học bù, máy sẽ báo cả khi bạn đã đóng TUNA." : "Biết ngay khi buổi học nghỉ, cả khi đã đóng TUNA.")}
        </p>
      </div>
      {!HELP[state] && (
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          className={`press h-10 px-4 rounded-full border-0 text-[13px] font-bold whitespace-nowrap shrink-0 ${on ? "bg-slate-200 text-slate-800" : "bg-[#0045ce] text-white"}`}
        >
          {busy ? "Đang lưu…" : on ? "Tắt" : "Bật"}
        </button>
      )}
    </div>
  );
};

export default PushPrompt;
