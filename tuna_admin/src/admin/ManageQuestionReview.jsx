// src/admin/ManageQuestionReview.jsx — [QR1] Duyệt câu hỏi AI bị nghi sai (nhiều lượt làm mà rất ít người đúng).
// Câu bị nghi sai đã ngừng phát cho sinh viên. Admin xem đáp án sinh viên hay chọn, rồi: sửa & phát lại / giữ nguyên / ẩn hẳn.
import { useCallback, useEffect, useState } from "react";
import { useBusy } from "./useBusy";
import { AdminToast, useAdminToast } from "./components/AdminToast";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";
const LETTERS = ["A", "B", "C", "D"];
const api = async (method, path, body) => {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("admin_token")}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.message || "Không thực hiện được, vui lòng thử lại!");
  return data;
};
const optText = (o) => String(o || "").replace(/^[A-D][.:]\s*/, "");

export const ManageQuestionReview = ({ onCountChange }) => {
  const { toast, showToast, hideToast } = useAdminToast();
  const { run, isBusy } = useBusy();
  const [status, setStatus] = useState("suspect");
  const [subject, setSubject] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ data: [], total: 0, pageSize: 20, subjects: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status, page: String(page) });
      if (subject) qs.set("subject", subject);
      const d = await api("GET", `/admin/questions?${qs}`);
      setData(d);
      onCountChange?.(d.counts?.suspect || 0);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [status, subject, page, onCountChange, showToast]);

  useEffect(() => { load(); }, [load]);

  const setQStatus = (q, next) =>
    run(`st-${q.id}`, async () => {
      try {
        const d = await api("PATCH", `/admin/questions/${q.id}/status`, { status: next });
        showToast(d.message, "success");
        load();
      } catch (e) {
        showToast(e.message, "error");
      }
    });

  const saveEdit = (e) => {
    e.preventDefault();
    run("save", async () => {
      try {
        const d = await api("PUT", `/admin/questions/${editing.id}`, {
          question: editing.question,
          options: editing.options.map((o, i) => `${LETTERS[i]}. ${o}`),
          answer: editing.answer,
          explain: editing.explain,
        });
        showToast(d.message, "success");
        setEditing(null);
        load();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  };

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="d-flex flex-column gap-3">
      <AdminToast toast={toast} onClose={hideToast} />

      {/* [UI-QR2] Một hàng: nhóm trạng thái + ô môn cùng cao 44px, căn giữa theo chiều dọc; nhãn "Môn" nằm trong ô */}
      <div className="panel d-flex flex-column gap-3">
        <div className="qr-bar">
          <div className="pills" role="group" aria-label="Trạng thái">
            {[["suspect", "Bị nghi sai", "bi-exclamation-triangle"], ["hidden", "Đã ẩn", "bi-eye-slash"]].map(([k, label, icon]) => (
              <button key={k} type="button" className="pill" aria-pressed={status === k} onClick={() => { setStatus(k); setSubject(""); setPage(1); }}>
                <i className={`bi ${icon}`} aria-hidden="true"></i>{label}
                {data.counts?.[k] > 0 && <span className="count" style={k === "hidden" ? { background: "#64748b" } : undefined}>{data.counts[k]}</span>}
              </button>
            ))}
          </div>
          <label className="qr-select">
            <span>Môn</span>
            <select value={subject} onChange={(e) => { setSubject(e.target.value); setPage(1); }} className="form-select">
              <option value="">Tất cả môn</option>
              {data.subjects.map((x) => <option key={x.subject} value={x.subject}>{x.subject} ({x.n})</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-light border rounded-3 ms-md-auto qr-refresh" onClick={load} disabled={loading} aria-label="Tải lại">
            <i className={`bi bi-arrow-clockwise${loading ? " qr-spin" : ""}`} aria-hidden="true"></i>
          </button>
        </div>
        <div className="qr-note">
          <i className="bi bi-info-circle" aria-hidden="true"></i>
          <span>
            {status === "suspect"
              ? "Câu do AI tạo, có từ 20 lượt làm mà dưới 10% làm đúng, đã tự ngừng phát. Thường do AI ghi sai đáp án. Câu bạn đã sửa hoặc giữ nguyên sẽ không bị đánh dấu lại."
              : "Câu đã ẩn không được phát cho sinh viên. Có thể phát lại bất cứ lúc nào."}
          </span>
        </div>
      </div>

      {loading && data.data.length === 0 ? (
        <div className="panel text-center text-slate-500 py-5"><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Đang tải…</div>
      ) : data.data.length === 0 ? (
        <div className="panel text-center text-slate-500 py-5">
          <i className="bi bi-check2-circle fs-2 text-success d-block mb-2" aria-hidden="true"></i>
          {status === "suspect" ? "Không có câu nào cần duyệt." : "Chưa ẩn câu nào."}
        </div>
      ) : (
        data.data.map((q) => {
          const totalPicks = Object.values(q.picks || {}).reduce((a, b) => a + b, 0);
          const busy = isBusy(`st-${q.id}`);
          return (
            <article key={q.id} className={`panel qr-card${status === "hidden" ? " is-hidden" : ""} d-flex flex-column gap-2`}>
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="chip chip-subject"><i className="bi bi-book" aria-hidden="true"></i>{q.subject}</span>
                {q.difficulty && <span className="chip">{q.difficulty}</span>}
                <span className="qr-stats ms-auto">
                  {q.attempts > 0 ? (
                    <>
                      <span><i className="bi bi-people" aria-hidden="true"></i><b>{q.attempts}</b> lượt</span>
                      <span className={q.correctRate < 10 ? "is-bad" : ""}><i className="bi bi-check2-circle" aria-hidden="true"></i>Đúng <b>{q.correctRate}%</b></span>
                    </>
                  ) : (
                    <span className="text-slate-500">Chưa có lượt làm</span>
                  )}
                  <span className="qr-id">#{q.id}</span>
                </span>
              </div>
              <p className="mb-1 fw-semibold text-slate-900" style={{ fontSize: 15.5, whiteSpace: "pre-wrap", lineHeight: 1.45 }}>{q.question}</p>
              <div className="d-flex flex-column gap-1">
                {q.options.map((o, i) => {
                  const L = LETTERS[i];
                  const n = q.picks?.[L] || 0;
                  const pct = totalPicks ? Math.round((n / totalPicks) * 100) : 0;
                  return (
                    <div key={L} className={`opt-line${q.answer === L ? " is-key" : ""}`}>
                      <span className="opt-letter">{L}</span>
                      <span className="flex-grow-1">{optText(o)}{q.answer === L && <span className="opt-tag">Đáp án hiện tại</span>}</span>
                      {totalPicks > 0 && (
                        <span className="d-flex align-items-center gap-2 flex-shrink-0" style={{ width: 130 }} title={`${n} lượt chọn`}>
                          <span className="opt-bar flex-grow-1"><span style={{ width: `${pct}%` }}></span></span>
                          <small style={{ width: 34, textAlign: "right" }}>{pct}%</small>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              {q.explain && <div className="qr-explain"><b>Giải thích:</b> {q.explain}</div>}
              <div className="d-flex flex-wrap gap-2 pt-2 border-top mt-1">
                <button type="button" className="btn btn-sm btn-primary rounded-3" disabled={busy} onClick={() => setEditing({ id: q.id, question: q.question, options: q.options.map(optText), answer: q.answer, explain: q.explain || "" })}>
                  <i className="bi bi-pencil me-1" aria-hidden="true"></i>Sửa & phát lại
                </button>
                <button type="button" className="btn btn-sm btn-outline-success rounded-3" disabled={busy} onClick={() => setQStatus(q, "active")}>
                  {status === "hidden" ? "Phát lại" : "Đáp án đúng, giữ nguyên"}
                </button>
                {status === "suspect" && (
                  <button type="button" className="btn btn-sm btn-outline-secondary rounded-3" disabled={busy} onClick={() => setQStatus(q, "hidden")}>Ẩn câu này</button>
                )}
              </div>
            </article>
          );
        })
      )}

      {pages > 1 && (
        <div className="d-flex align-items-center justify-content-end gap-2">
          <button type="button" className="btn btn-sm btn-light border rounded-3" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label="Trang trước"><i className="bi bi-chevron-left" aria-hidden="true"></i></button>
          <small className="fw-semibold text-slate-700">Trang {page}/{pages}</small>
          <button type="button" className="btn btn-sm btn-light border rounded-3" disabled={page >= pages || loading} onClick={() => setPage(page + 1)} aria-label="Trang sau"><i className="bi bi-chevron-right" aria-hidden="true"></i></button>
        </div>
      )}

      {editing && (
        <div className="modal show d-block p-2 p-sm-3" role="dialog" aria-modal="true" aria-label="Sửa câu hỏi" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1055 }}>
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: 600 }}>
            <form className="modal-content border-0 shadow-lg rounded-4" onSubmit={saveEdit}>
              <div className="modal-header border-0 px-4 pt-4 pb-2">
                <h2 className="modal-title fw-bold" style={{ fontSize: 17 }}>Sửa câu #{editing.id}</h2>
                <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setEditing(null)}></button>
              </div>
              <div className="modal-body px-4 py-2 d-flex flex-column gap-3">
                <label className="d-block">
                  <span className="form-label d-block mb-1">Câu hỏi</span>
                  <textarea required minLength={8} maxLength={1000} rows={3} className="form-control" value={editing.question} onChange={(e) => setEditing({ ...editing, question: e.target.value })} />
                </label>
                <fieldset>
                  <legend className="form-label mb-1">Phương án (chọn đáp án đúng)</legend>
                  <div className="d-flex flex-column gap-2">
                    {editing.options.map((o, i) => (
                      <div key={LETTERS[i]} className="input-group input-group-sm">
                        <label className="input-group-text bg-white gap-2">
                          <input type="radio" name="answer" className="form-check-input m-0" checked={editing.answer === LETTERS[i]} onChange={() => setEditing({ ...editing, answer: LETTERS[i] })} aria-label={`Đáp án ${LETTERS[i]} đúng`} />
                          <b>{LETTERS[i]}</b>
                        </label>
                        <input required maxLength={497} className="form-control" value={o} onChange={(e) => setEditing({ ...editing, options: editing.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                      </div>
                    ))}
                  </div>
                </fieldset>
                <label className="d-block">
                  <span className="form-label d-block mb-1">Giải thích</span>
                  <textarea rows={2} maxLength={2000} className="form-control" value={editing.explain} onChange={(e) => setEditing({ ...editing, explain: e.target.value })} />
                </label>
              </div>
              <div className="modal-footer border-0 px-4 pt-2 pb-4 d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-light border rounded-3" onClick={() => setEditing(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary rounded-3 fw-semibold" disabled={isBusy("save")}>{isBusy("save") ? "Đang lưu…" : "Lưu & phát lại"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageQuestionReview;
