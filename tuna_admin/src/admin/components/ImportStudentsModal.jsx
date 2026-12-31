// src/admin/components/ImportStudentsModal.jsx
// [DS1] Nhập một lượt danh sách sinh viên: chọn lớp, dán từ Excel (hoặc chọn file), xem trước rồi lưu.
// Máy chủ phân loại từng dòng; bước xem trước chưa ghi gì vào CSDL.
import { useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";
const labelStyle = { fontSize: "13px" };

const KINDS = {
  skip: { label: "Bỏ qua", style: { background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca" } },
  keep: { label: "Giữ nguyên", style: { background: "#fffbeb", color: "#92400e", border: "1px solid #fde68a" } },
  fill: { label: "Bổ sung", style: { background: "#f5f3ff", color: "#5b21b6", border: "1px solid #ddd6fe" } },
  approve: { label: "Duyệt luôn", style: { background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0" } },
  add: { label: "Thêm mới", style: { background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe" } },
};
const ORDER = Object.keys(KINDS); // dòng cần để ý nằm trên cùng
const Tag = ({ kind, children }) => (
  <span className="badge rounded-pill px-2.5 py-1 fw-bold flex-shrink-0" style={{ ...KINDS[kind].style, fontSize: "12px" }}>{children}</span>
);

const post = async (path, body) => {
  const token = localStorage.getItem("admin_token") || localStorage.getItem("token") || "";
  const isFile = body instanceof FormData;
  try {
    const res = await fetch(`${API_BASE}/users/import${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, ...(isFile ? {} : { "Content-Type": "application/json" }) },
      body: isFile ? body : JSON.stringify(body),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Không kết nối được máy chủ, vui lòng thử lại!" };
  }
};

export const ImportStudentsModal = ({ classes = [], onClose, onSaved }) => {
  const [className, setClassName] = useState("");
  const [text, setText] = useState("");
  const [plan, setPlan] = useState(null); // kết quả xem trước; null = đang ở bước nhập
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const fileRef = useRef(null);

  const run = async (key, fn) => {
    if (busyRef.current) return; // chặn bấm trùng
    busyRef.current = true;
    setBusy(key);
    setError("");
    try {
      const d = await fn();
      if (!d.success) setError(d.message || "Có lỗi xảy ra, vui lòng thử lại!");
      return d.success ? d : null;
    } finally {
      busyRef.current = false;
      setBusy("");
    }
  };

  const readFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // chọn lại đúng file vừa sửa vẫn nhận
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    const d = await run("file", () => post("/read-file", body));
    if (d) setText(d.text);
  };

  const preview = async () => {
    if (!text.trim()) return setError("Hãy dán danh sách hoặc chọn file Excel trước.");
    const d = await run("preview", () => post("", { text, className }));
    if (d) setPlan({ ...d, rows: [...d.rows].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.line - b.line) });
  };

  const save = async () => {
    const d = await run("save", () => post("", { text, className, save: true }));
    if (d) onSaved(d.message);
  };

  const total = plan ? plan.counts.add + plan.counts.approve + plan.counts.fill : 0;
  const manyClasses = plan ? new Set(plan.rows.map((r) => r.className).filter(Boolean)).size > 1 : false;

  return (
    <div className="modal show d-block p-2 p-sm-3" role="dialog" aria-modal="true" aria-labelledby="import-title" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1065 }}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: "620px" }}>
        <form
          onSubmit={(e) => { e.preventDefault(); if (plan) save(); else preview(); }}
          className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white"
        >
          <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2 border-bottom">
            <h6 id="import-title" className="fw-bold mb-0 text-dark">{plan ? "Xem trước danh sách" : "Nhập danh sách sinh viên"}</h6>
            <button type="button" onClick={onClose} disabled={!!busy} className="btn-close" aria-label="Đóng"></button>
          </div>

          <div className="modal-body px-4 py-3 d-flex flex-column gap-3">
            {!plan ? (
              <>
                <div>
                  <label htmlFor="import-class" className="form-label text-secondary fw-bold mb-1" style={labelStyle}>Lớp</label>
                  <input
                    id="import-class"
                    type="text"
                    list="import-classes"
                    autoFocus
                    autoComplete="off"
                    maxLength={50}
                    value={className}
                    onChange={(e) => { setClassName(e.target.value.toUpperCase()); setError(""); }}
                    placeholder="VD: HTTT2311"
                    className="form-control rounded-3 fw-bold"
                  />
                  <datalist id="import-classes">{classes.map((c) => <option key={c} value={c} />)}</datalist>
                  <small className="text-secondary">Để trống nếu danh sách đã có cột Lớp.</small>
                </div>
                <div>
                  <div className="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-1">
                    <label htmlFor="import-text" className="form-label text-secondary fw-bold mb-0" style={labelStyle}>Dán từ Excel: email, MSSV, họ tên</label>
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy} className="btn btn-sm btn-light border rounded-pill px-3">
                      <i className="bi bi-file-earmark-spreadsheet me-1" aria-hidden="true"></i>
                      {busy === "file" ? "Đang đọc file..." : "Chọn file Excel"}
                    </button>
                    <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={readFile} hidden />
                  </div>
                  <textarea
                    id="import-text"
                    rows={10}
                    spellCheck={false}
                    value={text}
                    onChange={(e) => { setText(e.target.value); setError(""); }}
                    className="form-control rounded-3"
                    style={{ fontSize: "13px", whiteSpace: "pre", overflowX: "auto" }}
                    placeholder={"an.nv@sv.truong.edu.vn\t2311001\tNguyễn Văn An"}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="d-flex flex-wrap gap-2">
                  {["add", "approve", "fill", "keep", "skip"].filter((k) => plan.counts[k]).map((k) => (
                    <Tag key={k} kind={k}>{plan.counts[k]} {KINDS[k].label.toLowerCase()}</Tag>
                  ))}
                </div>
                {plan.unknownClasses.length > 0 && (
                  <div className="alert alert-warning py-2 px-3 small mb-0">
                    Lớp {plan.unknownClasses.join(", ")} chưa có lịch trong TUNA. Hãy kiểm tra lại tên lớp.
                  </div>
                )}
                <ul className="list-unstyled mb-0">
                  {plan.rows.map((r) => (
                    <li key={r.line} className="d-flex align-items-center justify-content-between gap-3 py-2 border-top">
                      <div style={{ minWidth: 0 }}>
                        <span className="d-block fw-semibold text-dark text-break" style={{ fontSize: "14px" }}>{r.name || r.email || `Dòng ${r.line}`}</span>
                        <small className="d-block text-secondary text-break">
                          {[r.studentCode, r.name ? r.email : "", manyClasses ? r.className : "", r.note].filter(Boolean).join(" · ")}
                        </small>
                      </div>
                      <Tag kind={r.kind}>{KINDS[r.kind].label}</Tag>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {error && <div role="alert" className="alert alert-danger py-2 px-3 small mb-0">{error}</div>}
          </div>

          <div className="modal-footer border-0 px-4 pt-1 pb-4 d-flex justify-content-end gap-2">
            <button type="button" onClick={plan ? () => { setPlan(null); setError(""); } : onClose} disabled={!!busy} className="btn btn-light rounded-pill px-3 small border">
              {plan ? "Sửa danh sách" : "Hủy"}
            </button>
            <button type="submit" disabled={!!busy || (!!plan && !total)} className="btn btn-primary rounded-pill px-4 small border-0 text-white">
              {busy === "preview" ? "Đang kiểm tra..." : busy === "save" ? "Đang lưu..." : plan ? `Lưu ${total} sinh viên` : "Xem trước"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ImportStudentsModal;
