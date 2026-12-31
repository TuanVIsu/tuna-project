// src/admin/ManageAuditLogs.jsx — [AUD1] Nhật ký quản trị của trường (chỉ super admin).
// Ai làm gì, với ai/cái gì, lúc nào: duyệt/xóa SV, nhân sự, khóa chat, duyệt câu hỏi, cài đặt AI, thao tác trường.
import { useCallback, useEffect, useState } from "react";
import { SearchBox, MoreFilters, FilterSelect } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

const tone = (action) => {
  if (/XÓA|KHÓA|TỪ CHỐI|TẠM NGƯNG|ẨN|CẢNH BÁO|BÁO NGHỈ/i.test(action) && !/MỞ KHÓA/i.test(action)) return { bg: "#fee2e2", fg: "#991b1b" };
  if (/DUYỆT|TẠO|THÊM|MỞ/i.test(action)) return { bg: "#dcfce7", fg: "#166534" };
  return { bg: "#e0e7ff", fg: "#3730a3" };
};

export const ManageAuditLogs = () => {
  const { toast, showToast, hideToast } = useAdminToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(30);
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Gõ xong 400ms mới tìm, tránh gọi API mỗi phím
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page) });
      if (query) qs.set("q", query);
      if (action) qs.set("action", action);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await fetch(`${API_BASE}/admin/audit-logs?${qs}`, { headers: { Authorization: `Bearer ${localStorage.getItem("admin_token")}` } });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw new Error(d.message || "Không tải được nhật ký");
      setRows(d.data || []);
      setTotal(d.total || 0);
      setPageSize(d.pageSize || 30);
      setActions(d.actions || []);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [page, query, action, from, to, showToast]);

  useEffect(() => { load(); }, [load]);

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const filterCount = [action, from, to].filter(Boolean).length;

  return (
    <div className="d-flex flex-column gap-3">
      <AdminToast toast={toast} onClose={hideToast} />
      <div className="panel d-flex flex-column gap-3">
        <div className="bar">
          <SearchBox value={search} onChange={setSearch} placeholder="Tìm người thực hiện, đối tượng, nội dung" />
          <MoreFilters count={filterCount} onReset={() => { setAction(""); setFrom(""); setTo(""); setPage(1); }}>
            <FilterSelect label="Loại thao tác" value={action} onChange={(v) => { setAction(v); setPage(1); }}>
              <option value="">Tất cả</option>
              {actions.map((a) => <option key={a.action} value={a.action}>{a.action} ({a.n})</option>)}
            </FilterSelect>
            <label className="d-block"><span className="form-label d-block mb-1">Từ ngày</span><input type="date" className="form-control form-control-sm" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
            <label className="d-block"><span className="form-label d-block mb-1">Đến ngày</span><input type="date" className="form-control form-control-sm" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
          </MoreFilters>
          <button type="button" className="btn btn-sm btn-light border rounded-3" onClick={load} disabled={loading} aria-label="Tải lại">
            <i className={`bi bi-arrow-clockwise${loading ? " spinner-border spinner-border-sm border-0" : ""}`} aria-hidden="true"></i>
          </button>
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 table-cards">
            <thead>
              <tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng</th><th>Chi tiết</th></tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr><td colSpan={5} className="text-center text-slate-500 py-5"><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Đang tải…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} className="text-center text-slate-500 py-5">Chưa có thao tác nào khớp bộ lọc.</td></tr>
              ) : (
                rows.map((r) => {
                  const t = tone(r.action);
                  return (
                    <tr key={r.id}>
                      <td className="text-nowrap text-slate-600" data-label="Lúc" style={{ fontSize: 13 }}>{r.createdAt}</td>
                      <td className="td-main">
                        <span className="cell-title">{r.actorName}</span>
                        <span className="cell-sub">{r.actorRole === "super_admin" ? "Quản trị viên" : r.actorRole === "teacher" ? "Giảng viên" : r.actorRole}</span>
                      </td>
                      <td><span className="state" style={{ background: t.bg, color: t.fg }}>{r.action}</span></td>
                      <td className="td-full">{r.target || "—"}</td>
                      <td className="td-full text-slate-600" style={{ fontSize: 13 }}>{r.details || ""}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <small className="text-slate-500">{total} thao tác</small>
          <div className="d-flex align-items-center gap-2">
            <button type="button" className="btn btn-sm btn-light border rounded-3" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label="Trang trước"><i className="bi bi-chevron-left" aria-hidden="true"></i></button>
            <small className="text-slate-700 fw-semibold">Trang {page}/{pages}</small>
            <button type="button" className="btn btn-sm btn-light border rounded-3" disabled={page >= pages || loading} onClick={() => setPage(page + 1)} aria-label="Trang sau"><i className="bi bi-chevron-right" aria-hidden="true"></i></button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManageAuditLogs;
