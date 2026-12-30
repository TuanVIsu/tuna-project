// src/admin/components/MoreFilters.jsx
// [UX-ADM1] Gom bộ lọc phụ sau nút "Lọc"; số trên nút là số bộ lọc đang bật để không bị quên.
import { useId, useState } from "react";

export const MoreFilters = ({ count = 0, onReset, children }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button type="button" className="btn btn-sm btn-light border fw-semibold d-inline-flex align-items-center gap-1.5 rounded-3 px-3" style={{ minHeight: "38px" }} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <i className="bi bi-sliders" aria-hidden="true"></i>
        <span>Lọc</span>
        {count > 0 && <span className="badge rounded-pill bg-primary">{count}</span>}
      </button>
      {count > 0 && (
        <button type="button" className="btn btn-sm btn-link text-decoration-none px-1" onClick={onReset}>Xóa lọc</button>
      )}
      {open && <div id={id} className="filter-panel order-last">{children}</div>}
    </>
  );
};

export const FilterSelect = ({ label, value, onChange, children }) => (
  <label className="d-block">
    <span className="form-label d-block mb-1">{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} className="form-select form-select-sm">{children}</select>
  </label>
);

export const SearchBox = ({ value, onChange, placeholder, label }) => (
  <div className="input-group input-group-sm grow">
    <span className="input-group-text bg-white text-secondary"><i className="bi bi-search" aria-hidden="true"></i></span>
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label || placeholder} className="form-control border-start-0 shadow-none" />
  </div>
);
