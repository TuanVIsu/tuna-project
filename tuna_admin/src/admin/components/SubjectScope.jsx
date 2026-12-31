// src/admin/components/SubjectScope.jsx
// [ST1] Ô "Áp dụng cho" của form Đăng học liệu, Tạo đề, Sửa học liệu: môn này có ở những ngành/lớp nào.
// Tự tick các ngành có môn TRÙNG TÊN; ngành chỉ trùng mã thì để admin tự chọn. Lớp chỉ để xem, không lưu.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cohortLabel } from "../cohort";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";
const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const codeOf = (c) => String(c || "").trim().toUpperCase();

/**
 * value: { majors: [tên ngành], codes: [mã môn tương ứng] }; onChange nhận giá trị mới.
 * autoPick: true = tự tick khi chọn môn (đăng mới); false = giữ lựa chọn đã lưu (sửa).
 */
export const SubjectScope = ({ name, code, value, onChange, allMajors = [], curriculumSubjects = [], autoPick = true }) => {
  const titleId = useId();
  const [scopes, setScopes] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [adding, setAdding] = useState(false);
  const [addMajor, setAddMajor] = useState("");
  const [addCode, setAddCode] = useState("");
  const latest = useRef({ value, onChange, autoPick });
  useEffect(() => { latest.current = { value, onChange, autoPick }; });

  useEffect(() => {
    const subject = String(name || "").trim();
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!subject) { setScopes([]); setStatus("idle"); return; }
      setStatus("loading");
      try {
        const token = localStorage.getItem("admin_token") || localStorage.getItem("token") || "";
        const res = await fetch(`${API_BASE}/library/subject-scopes?${new URLSearchParams({ name: subject, code: code || "" })}`, { headers: { Authorization: `Bearer ${token}` } });
        const d = await res.json();
        if (cancelled) return;
        if (!d.success) throw new Error("scopes");
        const list = d.data || [];
        setScopes(list);
        setStatus("done");
        const cur = latest.current;
        if (cur.autoPick && list.length) {
          const hits = list.filter((s) => s.sameName);
          const picked = hits.length ? hits : list.filter((s) => codeOf(s.code) === codeOf(code));
          cur.onChange({ majors: [...new Set(picked.map((s) => s.major))], codes: [...new Set(picked.map((s) => codeOf(s.code)))].filter((c) => c && c !== codeOf(code)) });
        }
      } catch {
        if (!cancelled) { setScopes([]); setStatus("error"); }
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [name, code]);

  // Mỗi dòng một ngành (một ngành có thể có vài mã cho cùng môn)
  const rows = useMemo(() => {
    const map = new Map();
    scopes.forEach((s) => {
      if (!map.has(s.major)) map.set(s.major, { major: s.major, items: [] });
      map.get(s.major).items.push(s);
    });
    value.majors.forEach((m) => { if (!map.has(m)) map.set(m, { major: m, items: [] }); });
    return [...map.values()];
  }, [scopes, value.majors]);

  const toggle = (row) => {
    const on = value.majors.includes(row.major);
    const rowCodes = row.items.map((i) => codeOf(i.code));
    const extra = curriculumSubjects.filter((s) => same(s.majorName, row.major)).map((s) => codeOf(s.subjectCode));
    if (on) {
      const majors = value.majors.filter((m) => m !== row.major);
      const stillUsed = new Set(rows.filter((r) => majors.includes(r.major)).flatMap((r) => r.items.map((i) => codeOf(i.code))));
      onChange({ majors, codes: value.codes.filter((c) => stillUsed.has(c) || !(rowCodes.includes(c) || extra.includes(c))) });
    } else {
      onChange({ majors: [...value.majors, row.major], codes: [...new Set([...value.codes, ...rowCodes])].filter((c) => c && c !== codeOf(code)) });
    }
  };

  const majorSubjects = curriculumSubjects.filter((s) => same(s.majorName, addMajor));
  const confirmAdd = () => {
    const c = codeOf(addCode);
    onChange({
      majors: value.majors.includes(addMajor) ? value.majors : [...value.majors, addMajor],
      codes: c && c !== codeOf(code) && !value.codes.includes(c) ? [...value.codes, c] : value.codes,
    });
    setAdding(false); setAddMajor(""); setAddCode("");
  };

  const subjectName = (row) => {
    const hit = curriculumSubjects.find((s) => same(s.majorName, row.major) && value.codes.includes(codeOf(s.subjectCode)));
    return hit ? `${hit.subjectCode}, ${hit.subjectName}` : "";
  };

  return (
    <div role="group" aria-labelledby={titleId} className="p-3 bg-white rounded-3 border">
      <span id={titleId} className="form-label small fw-bold text-secondary mb-2 d-block" style={{ fontSize: "12px" }}>Áp dụng cho *</span>
      {!String(name || "").trim() ? (
        <span className="cell-sub">Chọn môn học để xem các ngành, lớp có môn này.</span>
      ) : (
        <>
          <div className="d-flex flex-column gap-2" aria-busy={status === "loading"}>
            {rows.map((row) => (
              <label key={row.major} className="d-flex align-items-start gap-2" style={{ cursor: "pointer" }}>
                <input type="checkbox" className="form-check-input mt-1 flex-shrink-0" checked={value.majors.includes(row.major)} onChange={() => toggle(row)} />
                <span style={{ minWidth: 0 }}>
                  <span className="fw-semibold text-dark d-block" style={{ fontSize: "13px" }}>{row.major}</span>
                  {row.items.length === 0 && <span className="cell-sub">{subjectName(row) || "Ngành này chưa có môn trùng tên trong Khung chương trình"}</span>}
                  {row.items.map((i) => (
                    <span key={`${i.code}|${i.name}`} className="cell-sub">
                      {i.code}{i.sameName ? "" : ` (${i.name})`}: {i.cohorts.map((c) => `${cohortLabel(c.cohort)}${c.classes.length ? ` (${c.classes.join(", ")})` : ""}`).join("; ")}
                    </span>
                  ))}
                </span>
              </label>
            ))}
          </div>
          {status === "loading" && <span className="cell-sub" role="status">Đang tìm ngành có môn này...</span>}
          {status === "error" && <span className="d-block text-danger fw-semibold" style={{ fontSize: "13px" }}>Không tải được danh sách ngành. Bạn vẫn có thể thêm ngành bên dưới.</span>}
          {status === "done" && scopes.length === 0 && <span className="cell-sub">Môn này chưa có trong Khung chương trình của ngành nào. Hãy thêm ngành áp dụng.</span>}

          {adding ? (
            <div className="row g-2 mt-1 align-items-end">
              <label className="col-12 col-md-5">
                <span className="form-label d-block mb-1" style={{ fontSize: "12px" }}>Ngành</span>
                <select value={addMajor} onChange={(e) => { setAddMajor(e.target.value); setAddCode(""); }} className="form-select form-select-sm">
                  <option value="">Chọn ngành</option>
                  {allMajors.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label className="col-12 col-md-7">
                <span className="form-label d-block mb-1" style={{ fontSize: "12px" }}>Môn tương ứng ở ngành này</span>
                <select value={addCode} onChange={(e) => setAddCode(e.target.value)} disabled={!addMajor} className="form-select form-select-sm">
                  <option value="">Không có, chỉ thêm ngành</option>
                  {majorSubjects.map((s) => <option key={s.subjectCode} value={s.subjectCode}>{s.subjectCode}, {s.subjectName}</option>)}
                </select>
              </label>
              <div className="col-12 d-flex gap-2">
                <button type="button" className="btn btn-sm btn-primary rounded-pill px-3" disabled={!addMajor} onClick={confirmAdd}>Thêm ngành</button>
                <button type="button" className="btn btn-sm btn-light border rounded-pill px-3" onClick={() => setAdding(false)}>Hủy</button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn btn-sm btn-link text-decoration-none px-0 mt-1" onClick={() => setAdding(true)}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true"></i>Thêm ngành đặt tên môn khác
            </button>
          )}
          {value.majors.length === 0 && status !== "loading" && <span className="d-block text-danger fw-semibold" style={{ fontSize: "13px" }}>Hãy chọn ít nhất một ngành.</span>}
        </>
      )}
    </div>
  );
};

export default SubjectScope;
