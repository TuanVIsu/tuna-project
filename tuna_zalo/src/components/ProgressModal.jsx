// src/components/ProgressModal.jsx
// [TD1] "Tiến độ của tôi": một màn, không bộ lọc. Môn cần ôn nằm trên cùng, một nút làm bài.
import { useCallback, useEffect, useState } from "react";
import { ScreenBar } from "./ScreenBar";
import { API_BASE } from "../config";
import { useBackLayer } from "../services/backStack";
import { friendlyError } from "../services/friendlyError";

export const ProgressModal = ({ isOpen, onClose, onPractice }) => {
  useBackLayer(isOpen, onClose);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    setData(null);
    try {
      const res = await fetch(`${API_BASE}/student/progress`);
      const d = await res.json();
      if (!d.success) throw Object.assign(new Error(d.message || ""), { status: res.status });
      setData(d);
    } catch (err) {
      setError(friendlyError(err));
    }
  }, []);
  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  if (!isOpen) return null;
  const weak = data?.subjects.filter((s) => s.weak).length || 0;

  return (
    <div className="fixed inset-0 w-full h-full bg-[#F8FAFC] flex flex-col z-[1050] animate-in slide-in-from-bottom" role="dialog" aria-modal="true" aria-label="Tiến độ của tôi">
      <ScreenBar title="Tiến độ của tôi" subtitle="30 ngày gần đây" onBack={onClose} />

      <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
        {error ? (
          <div className="card-soft p-[20px] text-center" role="alert">
            <p className="m-0 text-[15px] text-slate-800">{error}</p>
            <button type="button" onClick={load} className="press mt-3 h-11 px-5 rounded-2xl border-0 bg-[#0045ce] text-white text-[14px] font-bold">
              Thử lại
            </button>
          </div>
        ) : !data ? (
          <div className="py-16 flex justify-center">
            <div className="spinner-border spinner-border-sm text-primary" role="status" aria-label="Đang tải"></div>
          </div>
        ) : data.total === 0 ? (
          <div className="card-soft p-[20px] text-center">
            <p className="m-0 text-[16px] font-bold text-slate-900">Chưa có bài làm nào</p>
            <p className="m-0 mt-1 text-[14px] text-slate-600">Làm một bài trắc nghiệm, kết quả từng môn sẽ hiện ở đây.</p>
          </div>
        ) : (
          <>
            <div className="card-soft p-4">
              <p className="m-0 text-[24px] font-bold text-slate-900 leading-tight">Đúng {data.rate}%</p>
              <p className="m-0 mt-1 text-[14px] text-slate-600">
                {data.total} câu đã làm, tuần này {data.week} câu
              </p>
              {weak > 0 && <p className="m-0 mt-2 text-[14px] font-bold text-rose-700">{weak} môn cần ôn thêm</p>}
            </div>

            <div className="card-soft px-4 py-1">
              {data.subjects.map((s, i) => (
                <div key={s.name} className={`py-3 ${i ? "border-t border-slate-100" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 text-[15px] font-bold text-slate-900 leading-snug wrap-name">{s.name}</span>
                    <span className={`shrink-0 text-[15px] font-bold ${s.weak ? "text-rose-700" : "text-slate-900"}`}>{s.rate}%</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-slate-200 overflow-hidden" aria-hidden="true">
                    <div className={`h-full rounded-full ${s.weak ? "bg-rose-600" : "bg-[#0045ce]"}`} style={{ width: `${s.rate}%` }} />
                  </div>
                  <p className="m-0 mt-1 text-[13px] text-slate-600">
                    Đúng {s.correct}/{s.total} câu{s.weak && <b className="text-rose-700">, cần ôn</b>}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {data && (
        <div className="shrink-0 bg-white border-t border-slate-200 px-3.5 pt-3" style={{ paddingBottom: "max(var(--sab, 0px), 12px)" }}>
          <button type="button" onClick={onPractice} className="press w-full h-12 rounded-2xl border-0 bg-[#0045ce] text-white text-[15px] font-bold">
            Làm bài hôm nay
          </button>
        </div>
      )}
    </div>
  );
};

export default ProgressModal;
