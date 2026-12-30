// src/admin/ManageReports.jsx — [RP1] Báo cáo học tập: tổng quan, theo môn, theo lớp, SV ít hoạt động; xuất Excel.
import { useCallback, useEffect, useState } from "react";
import { useBusy } from "./useBusy";
import { FilterSelect } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem("admin_token")}` });
const PERIODS = [7, 14, 30, 60, 90, 180];
const pct = (v) => (v == null ? "—" : `${v}%`);
const rateColor = (v) => (v == null ? undefined : v < 50 ? "#b91c1c" : v < 70 ? "#b45309" : "#047857");

const Stat = ({ label, value, sub }) => (
  <div className="panel h-100" style={{ padding: 14 }}>
    <div className="text-slate-500" style={{ fontSize: 13 }}>{label}</div>
    <div className="fw-black text-slate-900" style={{ fontSize: 24 }}>{value}</div>
    {sub && <small className="text-slate-500">{sub}</small>}
  </div>
);

export const ManageReports = () => {
  const { toast, showToast, hideToast } = useAdminToast();
  const { run, isBusy } = useBusy();
  const [filters, setFilters] = useState({ days: 30, faculty: "", cohort: "", className: "" });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("class");

  const qs = useCallback(() => {
    const p = new URLSearchParams({ days: String(filters.days) });
    for (const k of ["faculty", "cohort", "className"]) if (filters[k]) p.set(k, filters[k]);
    return p.toString();
  }, [filters]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/admin/reports?${qs()}`, { headers: auth() });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw new Error(d.message || "Không tải được báo cáo");
      setData(d);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [qs, showToast]);

  useEffect(() => { load(); }, [load]);

  const exportExcel = () =>
    run("export", async () => {
      try {
        const res = await fetch(`${API_BASE}/admin/reports/export?${qs()}`, { headers: auth() });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.message || "Không xuất được file");
        }
        const blob = await res.blob();
        const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || "bao-cao-hoc-tap.xlsx";
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e) {
        showToast(e.message, "error");
      }
    });

  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: k === "days" ? Number(v) : v }));
  const s = data?.summary;
  const opts = data?.options || { faculties: [], cohorts: [], classes: [] };

  return (
    <div className="d-flex flex-column gap-3">
      <AdminToast toast={toast} onClose={hideToast} />

      <div className="panel">
        <div className="row g-2 align-items-end">
          <div className="col-6 col-md-2"><FilterSelect label="Khoảng thời gian" value={filters.days} onChange={set("days")}>{PERIODS.map((d) => <option key={d} value={d}>{d} ngày</option>)}</FilterSelect></div>
          <div className="col-6 col-md-3"><FilterSelect label="Ngành" value={filters.faculty} onChange={set("faculty")}><option value="">Tất cả ngành</option>{opts.faculties.map((x) => <option key={x} value={x}>{x}</option>)}</FilterSelect></div>
          <div className="col-6 col-md-2"><FilterSelect label="Khóa" value={filters.cohort} onChange={set("cohort")}><option value="">Tất cả khóa</option>{opts.cohorts.map((x) => <option key={x} value={x}>{x}</option>)}</FilterSelect></div>
          <div className="col-6 col-md-2"><FilterSelect label="Lớp" value={filters.className} onChange={set("className")}><option value="">Tất cả lớp</option>{opts.classes.map((x) => <option key={x} value={x}>{x}</option>)}</FilterSelect></div>
          <div className="col-12 col-md-3 d-flex gap-2 justify-content-md-end">
            <button type="button" className="btn btn-light border rounded-3" onClick={load} disabled={loading} aria-label="Tải lại"><i className="bi bi-arrow-clockwise" aria-hidden="true"></i></button>
            <button type="button" className="btn btn-success rounded-3 fw-semibold d-inline-flex align-items-center gap-2" onClick={exportExcel} disabled={isBusy("export") || !data}>
              {isBusy("export") ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : <i className="bi bi-file-earmark-excel" aria-hidden="true"></i>}
              Xuất Excel
            </button>
          </div>
        </div>
      </div>

      {!data ? (
        <div className="panel text-center text-slate-500 py-5"><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Đang tải báo cáo…</div>
      ) : (
        <>
          <div className="row g-2" style={{ opacity: loading ? 0.6 : 1 }}>
            <div className="col-6 col-lg-3"><Stat label="Sinh viên đã duyệt" value={s.students} /></div>
            <div className="col-6 col-lg-3"><Stat label={`Hoạt động ${filters.days} ngày`} value={s.active} sub={s.students ? `${Math.round((s.active / s.students) * 100)}% sinh viên` : null} /></div>
            <div className="col-6 col-lg-3"><Stat label="Lượt làm bài" value={s.attempts.toLocaleString("vi-VN")} /></div>
            <div className="col-6 col-lg-3"><Stat label="Tỉ lệ đúng" value={<span style={{ color: rateColor(s.correctRate) }}>{pct(s.correctRate)}</span>} sub={`Chuỗi ngày học TB: ${s.avgStreak}`} /></div>
          </div>

          <div className="panel d-flex flex-column gap-3" style={{ opacity: loading ? 0.6 : 1 }}>
            <div className="pills" role="group" aria-label="Xem theo">
              {[["class", "Theo lớp", data.byClass.length], ["subject", "Theo môn", data.bySubject.length], ["inactive", "SV ít hoạt động", data.inactive.length]].map(([k, label, n]) => (
                <button key={k} type="button" className="pill" aria-pressed={tab === k} onClick={() => setTab(k)}>
                  {label}<span className="count" style={{ background: k === "inactive" && n ? "#dc2626" : "#64748b" }}>{n}</span>
                </button>
              ))}
            </div>

            <div className="table-responsive">
              {tab === "class" && (
                <table className="table table-hover align-middle mb-0 table-cards">
                  <thead><tr><th>Lớp</th><th>Ngành / Khóa</th><th>Số SV</th><th>Hoạt động</th><th>Lượt làm</th><th>Tỉ lệ đúng</th><th>Chuỗi TB</th></tr></thead>
                  <tbody>
                    {data.byClass.length === 0 ? <tr><td colSpan={7} className="text-center text-slate-500 py-4">Không có dữ liệu.</td></tr> : data.byClass.map((r) => (
                      <tr key={r.class_name}>
                        <td className="td-main"><span className="cell-title">{r.class_name}</span></td>
                        <td data-label="Ngành">{r.faculty || "—"}{r.cohort ? ` · ${r.cohort}` : ""}</td>
                        <td data-label="SV">{r.students}</td>
                        <td data-label="Hoạt động">{r.active} <small className="text-slate-500">({r.students ? Math.round((r.active / r.students) * 100) : 0}%)</small></td>
                        <td data-label="Lượt">{r.attempts}</td>
                        <td data-label="Đúng" style={{ color: rateColor(r.correctRate), fontWeight: 700 }}>{pct(r.correctRate)}</td>
                        <td data-label="Chuỗi">{r.avg_streak ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {tab === "subject" && (
                <table className="table table-hover align-middle mb-0 table-cards">
                  <thead><tr><th>Môn</th><th>Lượt làm</th><th>Số SV làm</th><th>Tỉ lệ đúng</th></tr></thead>
                  <tbody>
                    {data.bySubject.length === 0 ? <tr><td colSpan={4} className="text-center text-slate-500 py-4">Chưa có lượt làm bài trong khoảng này.</td></tr> : data.bySubject.map((r) => (
                      <tr key={r.subject}>
                        <td className="td-main"><span className="cell-title">{r.subject}</span></td>
                        <td data-label="Lượt">{r.attempts}</td>
                        <td data-label="SV">{r.students}</td>
                        <td data-label="Đúng" style={{ color: rateColor(r.correctRate), fontWeight: 700 }}>{pct(r.correctRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {tab === "inactive" && (
                <>
                  <small className="text-slate-500 d-block mb-2">Sinh viên không làm bài, không điểm danh và không dùng AI trong {filters.days} ngày qua{data.inactive.length >= data.inactiveLimit ? ` (hiện ${data.inactiveLimit} người đầu, xuất Excel để xem đủ)` : ""}.</small>
                  <table className="table table-hover align-middle mb-0 table-cards">
                    <thead><tr><th>Sinh viên</th><th>Lớp</th><th>Hoạt động gần nhất</th><th>Chuỗi hiện tại</th></tr></thead>
                    <tbody>
                      {data.inactive.length === 0 ? <tr><td colSpan={4} className="text-center text-slate-500 py-4">Mọi sinh viên đều có hoạt động.</td></tr> : data.inactive.map((r) => (
                        <tr key={r.id}>
                          <td className="td-main"><span className="cell-title">{r.name}</span><span className="cell-sub">{r.student_code || "Chưa có MSSV"}</span></td>
                          <td data-label="Lớp">{r.class_name || "—"}</td>
                          <td data-label="Gần nhất">{r.last_active ? <>{r.last_active} <small className="text-slate-500">({r.idle_days} ngày trước)</small></> : <span className="text-slate-500">Chưa từng</span>}</td>
                          <td data-label="Chuỗi">{r.streak}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ManageReports;
