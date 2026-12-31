// src/admin/components/ClassPicker.jsx
// [LC1] Ô "Các lớp học cùng": chọn thêm lớp học chung buổi này (kể cả lớp của ngành khác).
import { useId, useState } from "react";

const key = (s) => String(s || "").trim().toUpperCase();

export const ClassPicker = ({ value = [], onChange, classes = [], exclude = "", max = 10 }) => {
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const options = [...new Map(classes.filter((c) => c.className && key(c.className) !== key(exclude) && !value.some((v) => key(v) === key(c.className))).map((c) => [key(c.className), c])).values()];

  const add = (raw) => {
    const hit = options.find((c) => key(c.className) === key(raw));
    if (!key(raw)) return;
    if (!hit) { setError(value.some((v) => key(v) === key(raw)) ? "Lớp này đã được thêm." : key(raw) === key(exclude) ? "Đây là lớp chính của buổi học." : "Không có lớp này trong Khung chương trình hay Thời khóa biểu."); return; }
    if (value.length >= max) { setError(`Tối đa ${max} lớp học cùng.`); return; }
    onChange([...value, hit.className]);
    setText(""); setError("");
  };

  return (
    <div>
      <label htmlFor={id} className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Các lớp học cùng</label>
      {value.length > 0 && (
        <div className="d-flex flex-wrap gap-2 mb-2">
          {value.map((c) => (
            <span key={c} className="badge rounded-pill bg-primary-subtle text-primary-emphasis d-inline-flex align-items-center gap-1 ps-3 pe-1 py-1" style={{ fontSize: "13px" }}>
              {c}
              <button type="button" className="btn btn-sm p-0 border-0 text-primary-emphasis d-inline-flex align-items-center justify-content-center" style={{ width: "26px", height: "26px" }} aria-label={`Bỏ lớp ${c}`} onClick={() => onChange(value.filter((v) => v !== c))}>
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="input-group input-group-sm">
        <input
          id={id} type="text" list={`${id}-list`} value={text} placeholder="Gõ hoặc chọn tên lớp" autoComplete="off" className="form-control"
          onChange={(e) => {
            const v = e.target.value;
            setText(v); setError("");
            if (options.some((c) => c.className === v)) add(v); // chọn từ danh sách gợi ý -> thêm luôn
          }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(text); } }}
        />
        <button type="button" className="btn btn-outline-primary" disabled={!text.trim()} onClick={() => add(text)}>Thêm lớp</button>
      </div>
      <datalist id={`${id}-list`}>{options.map((c) => <option key={c.className} value={c.className} label={c.major || undefined} />)}</datalist>
      {error ? <span className="d-block text-danger fw-semibold mt-1" style={{ fontSize: "13px" }} role="alert">{error}</span>
        : <span className="cell-sub mt-1">Chỉ dùng khi nhiều lớp học chung một phòng, một giảng viên. Các lớp này cũng thấy buổi học trong lịch của mình.</span>}
    </div>
  );
};

export default ClassPicker;
