// src/admin/components/StudentCourses.jsx
// [GHEP1] Môn học ghép (học vượt, học lại, cải thiện, đã học): hộp thoại của một sinh viên và danh sách yêu cầu chờ duyệt.
import { useCallback, useEffect, useState } from "react";
import { useBusy } from "../useBusy";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";
const REASONS = { hoc_vuot: "Học vượt", hoc_lai: "Học lại", cai_thien: "Cải thiện", da_hoc: "Đã học hoặc được miễn" };
const STATUS = { pending: ["Chờ duyệt", "bg-warning-subtle text-warning-emphasis"], approved: ["Đã duyệt", "bg-success-subtle text-success-emphasis"], rejected: ["Từ chối", "bg-danger-subtle text-danger-emphasis"] };

export const callCourses = async (path, options = {}) => {
  const token = localStorage.getItem("admin_token") || localStorage.getItem("token") || "";
  try {
    const res = await fetch(`${API_BASE}/courses${path}`, { ...options, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });
    return await res.json();
  } catch {
    return { success: false, message: "Lỗi kết nối máy chủ" };
  }
};

const CourseText = ({ c }) => (
  <>
    <span className="cell-title">{c.subjectName}{c.subjectCode ? ` (${c.subjectCode})` : ""}</span>
    <span className="cell-sub">{REASONS[c.reason] || c.reason}{c.className ? `, học cùng lớp ${c.className}` : ", ẩn khỏi lịch lớp gốc"}</span>
    {c.note && <span className="cell-sub">Ghi chú: {c.note}</span>}
    {c.clashes > 0 && <span className="d-block fw-semibold text-danger" style={{ fontSize: "13px" }}><i className="bi bi-exclamation-triangle-fill me-1" aria-hidden="true"></i>{c.clashes} buổi trùng giờ với lịch hiện tại</span>}
  </>
);

// Danh sách yêu cầu chờ duyệt của mọi sinh viên
export const CourseRequests = ({ items, onChanged, showToast }) => {
  const { run, isBusy } = useBusy();
  const decide = (id, action) => run("decide", async () => {
    const d = await callCourses(`/admin/${id}`, { method: "PATCH", body: JSON.stringify({ action }) });
    showToast(d.message || "Không thực hiện được, thử lại sau.");
    await onChanged();
  });
  if (!items.length) return <div className="text-center py-5 text-muted">Không có yêu cầu nào đang chờ. Môn không trùng giờ được tự duyệt.</div>;
  return (
    <div className="d-flex flex-column">
      {items.map((c) => (
        <div key={c.id} className="d-flex flex-wrap align-items-center gap-3 py-3 border-bottom">
          <div style={{ flex: "1 1 200px", minWidth: 0 }}>
            <span className="cell-title">{c.studentName}</span>
            <span className="cell-sub">{[c.studentCode, c.studentClass].filter(Boolean).join(", ")}</span>
          </div>
          <div style={{ flex: "2 1 280px", minWidth: 0 }}><CourseText c={c} /></div>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-sm btn-success rounded-pill px-3 fw-bold" disabled={isBusy("decide")} onClick={() => decide(c.id, "approve")}>Duyệt</button>
            <button type="button" className="btn btn-sm btn-light border rounded-pill px-3 text-danger fw-semibold" disabled={isBusy("decide")} onClick={() => decide(c.id, "reject")}>Từ chối</button>
          </div>
        </div>
      ))}
    </div>
  );
};

// Hộp thoại môn học ghép của một sinh viên
export const StudentCoursesModal = ({ user, onClose, onChanged, showToast }) => {
  const { run, isBusy } = useBusy();
  const [items, setItems] = useState(null);
  const [reason, setReason] = useState("hoc_vuot");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState(null);

  const load = useCallback(async () => {
    const d = await callCourses(`/admin?userId=${user.id}`);
    setItems(d.success ? d.data : []);
    if (!d.success) showToast(d.message);
  }, [user.id, showToast]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [user.id]);

  const own = String(user.className || "").trim().toUpperCase();
  useEffect(() => {
    if (picked || query.trim().length < 2) { setResults([]); setSearching(false); return undefined; }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const d = await callCourses(`/search?${new URLSearchParams({ q: query.trim(), ...(reason === "da_hoc" ? { className: own } : {}) })}`);
      if (cancelled) return;
      setResults((d.data || []).filter((r) => (r.className.toUpperCase() === own) === (reason === "da_hoc")));
      setSearching(false);
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, reason, picked, own]);

  const add = (e) => {
    e.preventDefault();
    if (!picked) return;
    run("save", async () => {
      const d = await callCourses("/admin", { method: "POST", body: JSON.stringify({ userId: user.id, subjectCode: picked.subjectCode, subjectName: picked.subjectName, className: picked.className, reason }) });
      showToast(d.message || "Không thêm được, thử lại sau.");
      if (d.success) { setPicked(null); setQuery(""); await load(); onChanged(); }
    });
  };
  const act = (c, options, path = `/admin/${c.id}`) => run("save", async () => {
    const d = await callCourses(path, options);
    showToast(d.message || "Không thực hiện được, thử lại sau.");
    await load(); onChanged();
  });
  const remove = (c) => {
    if (!window.confirm(`Gỡ môn "${c.subjectName}" khỏi danh sách học ghép của ${user.name}?`)) return;
    act(c, { method: "DELETE" });
  };

  return (
    <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1055 }} role="dialog" aria-modal="true" aria-labelledby="sc-title">
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: "560px" }}>
        <div className="modal-content border-0 shadow-lg rounded-4 bg-white">
          <div className="modal-header px-4 py-3">
            <div>
              <h6 className="fw-bold mb-0 text-dark" id="sc-title">Môn học ghép</h6>
              <span className="cell-sub">{user.name}, lớp {user.className || "chưa có"}</span>
            </div>
            <button type="button" className="btn-close" aria-label="Đóng" onClick={onClose}></button>
          </div>
          <div className="modal-body px-4 py-3 d-flex flex-column gap-3">
            <form onSubmit={add} className="d-flex flex-column gap-2">
              <label className="d-block">
                <span className="form-label d-block mb-1">Lý do</span>
                <select className="form-select form-select-sm" value={reason} onChange={(e) => { setReason(e.target.value); setPicked(null); }}>
                  {Object.entries(REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label className="d-block">
                <span className="form-label d-block mb-1">{reason === "da_hoc" ? "Môn trong khung của lớp" : "Môn và lớp học cùng"}</span>
                <input type="search" className="form-control form-control-sm" placeholder="Gõ tên môn, mã môn hoặc tên lớp" autoComplete="off" value={picked ? `${picked.subjectName}, lớp ${picked.className}` : query} onChange={(e) => { setPicked(null); setQuery(picked ? "" : e.target.value); }} />
              </label>
              {!picked && query.trim().length >= 2 && (
                <div className="border rounded-3 overflow-auto" style={{ maxHeight: "220px" }}>
                  {searching ? <div className="cell-sub p-3" role="status">Đang tìm...</div>
                    : results.length === 0 ? <div className="cell-sub p-3">Không tìm thấy môn nào.</div>
                    : results.map((r) => (
                      <button key={`${r.className}|${r.subjectCode}|${r.subjectName}`} type="button" className="btn btn-light w-100 text-start rounded-0 border-0 border-bottom bg-white" onClick={() => setPicked(r)}>
                        <span className="cell-title">{r.subjectName}{r.subjectCode ? ` (${r.subjectCode})` : ""}</span>
                        <span className="cell-sub">Lớp {r.className}{r.major ? `, ${r.major}` : ""}. {r.upcoming ? `${r.upcoming} buổi sắp tới` : "Chưa có lịch sắp tới"}</span>
                      </button>
                    ))}
                </div>
              )}
              <span className="cell-sub">{reason === "da_hoc" ? "Các buổi của môn này sẽ ẩn khỏi lịch của sinh viên." : "Lịch của sinh viên sẽ có buổi học của lớp đã chọn; buổi cùng môn ở lớp gốc được ẩn."}</span>
              <button type="submit" className="btn btn-sm btn-primary rounded-pill px-4 align-self-start" disabled={!picked || isBusy("save")}>{isBusy("save") ? "Đang lưu..." : "Thêm môn"}</button>
            </form>

            <div className="border-top pt-2">
              {items === null ? <div className="cell-sub py-3" role="status">Đang tải...</div>
                : items.length === 0 ? <div className="cell-sub py-3">Sinh viên chưa có môn học ghép nào.</div>
                : items.map((c) => (
                  <div key={c.id} className="d-flex flex-wrap align-items-center gap-2 py-2 border-bottom">
                    <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                      <CourseText c={c} />
                      <span className={`badge rounded-pill mt-1 ${STATUS[c.status]?.[1] || ""}`}>{c.auto ? "Hệ thống tự duyệt" : STATUS[c.status]?.[0] || c.status}</span>
                    </div>
                    {c.status === "pending" && (
                      <button type="button" className="btn btn-sm btn-success rounded-pill px-3 fw-bold" disabled={isBusy("save")} onClick={() => act(c, { method: "PATCH", body: JSON.stringify({ action: "approve" }) })}>Duyệt</button>
                    )}
                    <button type="button" className="btn btn-sm btn-light border rounded-pill px-3 text-danger" disabled={isBusy("save")} onClick={() => remove(c)}>Gỡ</button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
