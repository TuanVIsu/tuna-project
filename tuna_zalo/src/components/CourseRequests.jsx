// src/components/CourseRequests.jsx
// [GHEP1] Môn học ghép của sinh viên: xin học vượt, học lại, cải thiện cùng lớp khác, hoặc báo môn đã học để ẩn khỏi lịch.
import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, getAuthToken } from "../config";
import { confirmAction } from "./ConfirmSheet";

const REASONS = [
  ["hoc_vuot", "Học vượt"],
  ["hoc_lai", "Học lại"],
  ["cai_thien", "Cải thiện"],
  ["da_hoc", "Đã học hoặc được miễn"],
];
const reasonLabel = (r) => REASONS.find(([k]) => k === r)?.[1] || r;
const STATUS = {
  pending: ["Chờ duyệt", "bg-amber-50 text-amber-800 border-amber-200"],
  approved: ["Đã duyệt", "bg-emerald-50 text-emerald-800 border-emerald-200"],
  rejected: ["Bị từ chối", "bg-rose-50 text-rose-700 border-rose-200"],
};

const call = async (path, options = {}) => {
  try {
    const res = await fetch(`${API_BASE}/courses${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAuthToken() || ""}` },
    });
    return await res.json();
  } catch {
    return { success: false, message: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại." };
  }
};

export const CourseRequests = ({ showToast, onChanged }) => {
  const [items, setItems] = useState(null);
  const [reason, setReason] = useState("hoc_vuot");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(null); // "add" | id đang bỏ
  const sending = useRef(false); // chặn ngay lần bấm thứ hai, không đợi nút kịp mờ

  const load = useCallback(async () => {
    const d = await call("");
    setItems(d.success ? d.data : []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const done = reason === "da_hoc";
  useEffect(() => {
    if (picked || query.trim().length < 2) { setResults([]); setSearching(false); return undefined; }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const d = await call(`/search?${new URLSearchParams({ q: query.trim(), scope: done ? "own" : "other" })}`);
      if (cancelled) return;
      setResults(d.data || []);
      setSearching(false);
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, picked, done]);

  const submit = async (e) => {
    e.preventDefault();
    if (!picked || busy || sending.current) return;
    sending.current = true;
    setBusy("add");
    const d = await call("", { method: "POST", body: JSON.stringify({ subjectCode: picked.subjectCode, subjectName: picked.subjectName, className: picked.className, reason }) });
    showToast(d.message || "Chưa gửi được yêu cầu. Vui lòng thử lại.", d.success ? "success" : "error");
    if (d.success) { setPicked(null); setQuery(""); await load(); if (d.status === "approved") onChanged?.(); }
    sending.current = false;
    setBusy(null);
  };

  const remove = async (c) => {
    if (busy) return;
    const approved = c.status === "approved";
    if (!(await confirmAction({ title: approved ? "Bỏ môn học ghép?" : "Hủy yêu cầu?", message: approved ? `Lịch môn ${c.subjectName} sẽ trở lại như lớp của bạn. Muốn học ghép lại, bạn phải gửi yêu cầu mới.` : `Yêu cầu cho môn ${c.subjectName} sẽ bị xóa.`, confirmText: approved ? "Bỏ môn" : "Hủy yêu cầu", cancelText: "Giữ lại", danger: true }))) return;
    setBusy(c.id);
    const d = await call(`/${c.id}`, { method: "DELETE" });
    showToast(d.message || "Chưa bỏ được môn này. Vui lòng thử lại.", d.success ? "success" : "error");
    await load();
    setBusy(null);
    if (d.success && approved) onChanged?.();
  };

  const field = "w-full p-2.5 bg-slate-50 rounded-xl border border-slate-300 text-[14px] text-slate-900";
  return (
    <div className="p-3.5 bg-white border-b border-slate-200">
      <h3 className="font-bold text-slate-900 text-[15px] m-0 mb-1">Môn học ghép</h3>
      <p className="text-[13px] text-slate-600 m-0 mb-3">Dành cho bạn học vượt, học lại hoặc cải thiện cùng lớp khác. Không trùng giờ thì được thêm vào lịch ngay, trùng giờ thì chờ nhà trường duyệt.</p>
      <form onSubmit={submit} className="space-y-2.5">
        <label className="block">
          <span className="block font-semibold text-slate-700 text-[13px] mb-1">Lý do</span>
          <select value={reason} onChange={(e) => { setReason(e.target.value); setPicked(null); }} className={field}>
            {REASONS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block font-semibold text-slate-700 text-[13px] mb-1">{done ? "Môn đã học" : "Môn và lớp học cùng"}</span>
          <input
            type="search"
            autoComplete="off"
            placeholder="Gõ tên môn, mã môn hoặc tên lớp"
            value={picked ? `${picked.subjectName}, lớp ${picked.className}` : query}
            onChange={(e) => { setQuery(picked ? "" : e.target.value); setPicked(null); }}
            className={field}
          />
        </label>
        {!picked && query.trim().length >= 2 && (
          <div className="rounded-xl border border-slate-200 overflow-y-auto" style={{ maxHeight: "240px" }}>
            {searching ? (
              <p className="m-0 p-3 text-[13px] text-slate-600" role="status">Đang tìm…</p>
            ) : results.length === 0 ? (
              <p className="m-0 p-3 text-[13px] text-slate-600">Không tìm thấy môn nào. Thử gõ tên khác.</p>
            ) : (
              results.map((r) => (
                <button key={`${r.className}|${r.subjectCode}|${r.subjectName}`} type="button" onClick={() => setPicked(r)} className="block w-full text-left p-3 bg-white border-0 border-b border-slate-100 cursor-pointer">
                  <span className="block font-semibold text-slate-900 text-[14px] wrap-name">{r.subjectName}</span>
                  <span className="block text-[13px] text-slate-600">
                    Lớp {r.className}{r.subjectCode ? ` · ${r.subjectCode}` : ""} · {r.upcoming ? `${r.upcoming} buổi sắp tới` : "chưa có lịch sắp tới"}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
        <button type="submit" disabled={!picked || busy === "add"} className={`w-full py-2.5 rounded-xl text-[14px] font-bold border-0 ${picked && busy !== "add" ? "bg-blue-600 text-white cursor-pointer" : "bg-slate-200 text-slate-600"}`}>
          {busy === "add" ? "Đang gửi…" : done ? "Ẩn môn khỏi lịch" : "Thêm môn học ghép"}
        </button>
      </form>

      {items === null ? (
        <p className="m-0 mt-3 text-[13px] text-slate-600" role="status">Đang tải…</p>
      ) : items.length > 0 && (
        <ul className="list-none p-0 m-0 mt-3">
          {items.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 border-t border-slate-100">
              <div className="min-w-0">
                <span className="block font-semibold text-slate-900 text-[14px] wrap-name">{c.subjectName}</span>
                <span className="block text-[13px] text-slate-600">{reasonLabel(c.reason)}{c.className ? ` · lớp ${c.className}` : ""}</span>
                <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[12px] font-semibold border ${STATUS[c.status]?.[1] || ""}`}>{STATUS[c.status]?.[0] || c.status}</span>
              </div>
              <button type="button" disabled={busy !== null} onClick={() => remove(c)} aria-label={`Bỏ môn ${c.subjectName}`} className="tap-target shrink-0 px-3 h-10 rounded-full bg-slate-100 text-slate-700 text-[13px] font-semibold border-0 cursor-pointer">
                {busy === c.id ? "Đang bỏ…" : c.status === "pending" ? "Hủy" : "Bỏ"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CourseRequests;
