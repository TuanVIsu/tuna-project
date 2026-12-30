// src/admin/ManageSchools.jsx — [PF1] Quản lý trường, đuôi email, cơ sở (chỉ quản trị hệ thống).
// Server kiểm quyền ở mọi API (/api/platform/*); trang này chỉ hiện khi /platform/me báo isPlatformAdmin.
import { useCallback, useEffect, useState } from "react";
import { useBusy } from "./useBusy";
import { SearchBox } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";
const headers = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("admin_token")}` });
const api = async (method, path, body) => {
  const res = await fetch(`${API_BASE}${path}`, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.message || "Không thực hiện được, vui lòng thử lại!");
  return data;
};

const EMPTY_NEW = { code: "", name: "", shortName: "", domain: "", includeSubdomains: true, adminEmail: "", adminName: "", primaryColor: "", logoUrl: "" };

const Modal = ({ title, onClose, children, footer, width = 520 }) => (
  <div className="modal show d-block p-2 p-sm-3" role="dialog" aria-modal="true" aria-label={title} style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1055 }}>
    <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: `${width}px` }}>
      <div className="modal-content border-0 shadow-lg rounded-4">
        <div className="modal-header border-0 px-4 pt-4 pb-2">
          <h2 className="modal-title fw-bold" style={{ fontSize: "17px" }}>{title}</h2>
          <button type="button" className="btn-close" aria-label="Đóng" onClick={onClose}></button>
        </div>
        <div className="modal-body px-4 py-2 d-flex flex-column gap-3">{children}</div>
        {footer && <div className="modal-footer border-0 px-4 pt-2 pb-4 d-flex justify-content-end gap-2">{footer}</div>}
      </div>
    </div>
  </div>
);

const Field = ({ label, hint, children }) => (
  <label className="d-block">
    <span className="form-label d-block mb-1">{label}</span>
    {children}
    {hint && <small className="text-slate-500 d-block mt-1">{hint}</small>}
  </label>
);

export const ManageSchools = () => {
  const { toast, showToast, hideToast } = useAdminToast(5000);
  const { run, isBusy } = useBusy();
  const [schools, setSchools] = useState([]);
  const [ready, setReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [creating, setCreating] = useState(false);
  const [newSchool, setNewSchool] = useState(EMPTY_NEW);
  const [issued, setIssued] = useState(null); // { email, password } chỉ hiện một lần
  const [editing, setEditing] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [domainDraft, setDomainDraft] = useState({}); // schoolId -> { domain, includeSubdomains }
  const [campusDraft, setCampusDraft] = useState(null); // { schoolId, id?, code, name, address, isActive }

  const load = useCallback(async () => {
    try {
      const d = await api("GET", "/platform/schools");
      setSchools(d.data || []);
      setReady(d.multiSchoolReady !== false);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const submitNew = (e) => {
    e.preventDefault();
    run("create", async () => {
      try {
        const d = await api("POST", "/platform/schools", {
          code: newSchool.code, name: newSchool.name, shortName: newSchool.shortName,
          domains: [{ domain: newSchool.domain, includeSubdomains: newSchool.includeSubdomains }],
          adminEmail: newSchool.adminEmail, adminName: newSchool.adminName,
          primaryColor: newSchool.primaryColor, logoUrl: newSchool.logoUrl,
        });
        setIssued({ email: newSchool.adminEmail.trim().toLowerCase(), password: d.tempPassword, code: d.data?.code });
        setCreating(false);
        setNewSchool(EMPTY_NEW);
        showToast(`Đã tạo trường ${d.data?.code}`, "success");
        load();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  };

  const submitEdit = (e) => {
    e.preventDefault();
    run("edit", async () => {
      try {
        await api("PUT", `/platform/schools/${editing.id}`, editing);
        showToast("Đã lưu thông tin trường", "success");
        setEditing(null);
        load();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  };

  const submitToggle = () =>
    run("toggle", async () => {
      try {
        const d = await api("PATCH", `/platform/schools/${toggling.id}/active`, { active: !toggling.isActive, confirmCode });
        showToast(d.message, "success");
        setToggling(null);
        setConfirmCode("");
        load();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

  const addDomain = (s) => {
    const draft = domainDraft[s.id] || { domain: "", includeSubdomains: true };
    if (!draft.domain.trim()) return showToast("Nhập đuôi email, ví dụ truong.edu.vn", "warning");
    run(`dom-add-${s.id}`, async () => {
      try {
        const d = await api("POST", `/platform/schools/${s.id}/domains`, draft);
        showToast(d.message, "success");
        setDomainDraft((p) => ({ ...p, [s.id]: { domain: "", includeSubdomains: true } }));
        load();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  };

  const removeDomain = (d) =>
    run(`dom-del-${d.id}`, async () => {
      if (!window.confirm(`Xóa đuôi @${d.domain}? Sinh viên mới dùng đuôi này sẽ không vào được trường.`)) return;
      try {
        const r = await api("DELETE", `/platform/domains/${d.id}`);
        showToast(r.message, "success");
        load();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

  const submitCampus = (e) => {
    e.preventDefault();
    run("campus", async () => {
      try {
        if (campusDraft.id) await api("PUT", `/platform/campuses/${campusDraft.id}`, campusDraft);
        else await api("POST", `/platform/schools/${campusDraft.schoolId}/campuses`, campusDraft);
        showToast(campusDraft.id ? "Đã lưu cơ sở" : "Đã thêm cơ sở", "success");
        setCampusDraft(null);
        load();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  };

  const copy = (text) => navigator.clipboard?.writeText(text).then(() => showToast("Đã sao chép", "success"), () => {});

  const kw = search.trim().toLowerCase();
  const shown = schools.filter((s) => !kw || [s.code, s.name, s.shortName, ...s.domains.map((d) => d.domain)].some((x) => String(x || "").toLowerCase().includes(kw)));

  return (
    <div className="d-flex flex-column gap-3">
      <AdminToast toast={toast} onClose={hideToast} />

      <div className="bar">
        <SearchBox value={search} onChange={setSearch} placeholder="Tìm theo mã, tên trường, đuôi email" />
        <button type="button" className="btn btn-primary fw-semibold rounded-3 px-3 d-inline-flex align-items-center gap-2" onClick={() => setCreating(true)}>
          <i className="bi bi-plus-lg" aria-hidden="true"></i> Thêm trường
        </button>
      </div>

      {!ready && (
        <div className="panel d-flex gap-2" style={{ background: "#fffbeb", borderColor: "#fde68a", color: "#92400e" }} role="status">
          <i className="bi bi-exclamation-triangle-fill mt-0.5" aria-hidden="true"></i>
          <div style={{ fontSize: "14px" }}>
            <b>CSDL chưa sẵn sàng cho trường thứ hai.</b> Sao lưu CSDL, chạy <code>tuna_server/scripts/a2_truoc_khi_them_truong.sql</code> trên Supabase (kết quả <code>con_sot = 0</code>) rồi mới thêm trường. Nếu chưa chạy, server sẽ từ chối để tránh trùng MSSV, mã ngành giữa các trường.
          </div>
        </div>
      )}

      {issued && (
        <div className="panel d-flex flex-column gap-2" style={{ background: "#f0fdf4", borderColor: "#bbf7d0" }} role="status">
          <div className="fw-bold text-slate-900"><i className="bi bi-check-circle-fill text-emerald-600 me-2" aria-hidden="true"></i>Đã tạo trường {issued.code}. Gửi thông tin này cho quản trị viên của trường (chỉ hiện một lần):</div>
          <div className="stat-row">
            <span>Email: <b>{issued.email}</b></span>
            <span>Mật khẩu tạm: <b className="font-mono">{issued.password}</b></span>
          </div>
          <small className="text-slate-600">Họ cũng có thể đăng nhập bằng Google với đúng email trên. Nên đổi mật khẩu sau lần đăng nhập đầu.</small>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-sm btn-outline-success rounded-3" onClick={() => copy(`Email: ${issued.email}\nMật khẩu tạm: ${issued.password}`)}><i className="bi bi-clipboard me-1" aria-hidden="true"></i>Sao chép</button>
            <button type="button" className="btn btn-sm btn-light border rounded-3" onClick={() => setIssued(null)}>Đã gửi, ẩn đi</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="panel text-center text-slate-500 py-5"><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Đang tải danh sách trường…</div>
      ) : shown.length === 0 ? (
        <div className="panel text-center text-slate-500 py-5">Không có trường nào khớp.</div>
      ) : (
        shown.map((s) => {
          const draft = domainDraft[s.id] || { domain: "", includeSubdomains: true };
          return (
            <section key={s.id} className="panel d-flex flex-column gap-3" aria-label={s.name}>
              <div className="d-flex flex-wrap align-items-start gap-3">
                <div className="d-flex align-items-center justify-content-center flex-shrink-0 rounded-3 fw-black text-white" style={{ width: 44, height: 44, background: s.primaryColor || "#1e40af", fontSize: 13 }} aria-hidden="true">
                  {s.logoUrl ? <img src={s.logoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", background: "#fff", borderRadius: 10 }} /> : s.code.slice(0, 4)}
                </div>
                <div className="flex-grow-1 min-vw-0">
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <h2 className="mb-0 fw-bold text-slate-900" style={{ fontSize: "16px" }}>{s.name}</h2>
                    <span className={`state ${s.isActive ? "on" : "off"}`}>{s.isActive ? "Đang hoạt động" : "Tạm ngưng"}</span>
                    {s.isMine && <span className="state warn">Trường của bạn</span>}
                  </div>
                  <div className="stat-row mt-1">
                    <span>Mã <b>{s.code}</b>{s.shortName ? ` · ${s.shortName}` : ""}</span>
                    <span><b>{s.students}</b> sinh viên</span>
                    {s.pendingStudents > 0 && <span><b>{s.pendingStudents}</b> chờ duyệt</span>}
                    <span><b>{s.admins}</b> quản trị ({s.superAdmins} chính)</span>
                    <span>Tạo {s.createdAt}</span>
                  </div>
                </div>
                <div className="d-flex gap-2 flex-shrink-0">
                  <button type="button" className="btn btn-sm btn-light border rounded-3" onClick={() => setEditing({ id: s.id, code: s.code, name: s.name, shortName: s.shortName || "", primaryColor: s.primaryColor || "", logoUrl: s.logoUrl || "" })}>
                    <i className="bi bi-pencil me-1" aria-hidden="true"></i>Sửa
                  </button>
                  {!(s.isMine && s.isActive) && (
                    <button type="button" className={`btn btn-sm rounded-3 ${s.isActive ? "btn-outline-danger" : "btn-outline-success"}`} onClick={() => { setToggling(s); setConfirmCode(""); }}>
                      {s.isActive ? "Tạm ngưng" : "Mở lại"}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="form-label mb-1.5">Đuôi email sinh viên / giảng viên</div>
                <div className="d-flex flex-wrap gap-2 mb-2">
                  {s.domains.length === 0 && <small className="text-slate-500">Chưa có đuôi email nào: sinh viên mới không vào được trường.</small>}
                  {s.domains.map((d) => (
                    <span key={d.id} className="chip">
                      @{d.domain}{d.includeSubdomains && <small className="text-slate-500">+ tên miền con</small>}
                      <button type="button" className="chip-x" aria-label={`Xóa đuôi ${d.domain}`} disabled={isBusy(`dom-del-${d.id}`)} onClick={() => removeDomain(d)}>
                        <i className="bi bi-x-lg" aria-hidden="true"></i>
                      </button>
                    </span>
                  ))}
                </div>
                <form className="bar" onSubmit={(e) => { e.preventDefault(); addDomain(s); }}>
                  <div className="input-group input-group-sm grow" style={{ maxWidth: 360 }}>
                    <span className="input-group-text bg-white">@</span>
                    <input className="form-control" placeholder="truong.edu.vn" aria-label={`Thêm đuôi email cho ${s.code}`} value={draft.domain} onChange={(e) => setDomainDraft((p) => ({ ...p, [s.id]: { ...draft, domain: e.target.value } }))} />
                  </div>
                  <label className="d-inline-flex align-items-center gap-2 small text-slate-700">
                    <input type="checkbox" className="form-check-input m-0" checked={draft.includeSubdomains} onChange={(e) => setDomainDraft((p) => ({ ...p, [s.id]: { ...draft, includeSubdomains: e.target.checked } }))} />
                    Nhận cả tên miền con
                  </label>
                  <button type="submit" className="btn btn-sm btn-outline-primary rounded-3" disabled={isBusy(`dom-add-${s.id}`)}>
                    {isBusy(`dom-add-${s.id}`) ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : "Thêm đuôi"}
                  </button>
                </form>
              </div>

              <div>
                <div className="d-flex align-items-center justify-content-between mb-1.5">
                  <span className="form-label mb-0">Cơ sở ({s.campuses.length})</span>
                  <button type="button" className="btn btn-sm btn-link text-decoration-none fw-semibold" onClick={() => setCampusDraft({ schoolId: s.id, code: "", name: "", address: "", isActive: true })}>
                    <i className="bi bi-plus-lg me-1" aria-hidden="true"></i>Thêm cơ sở
                  </button>
                </div>
                {s.campuses.length === 0 ? (
                  <small className="text-slate-500">Chưa khai báo cơ sở (không bắt buộc).</small>
                ) : (
                  <div className="d-flex flex-wrap gap-2">
                    {s.campuses.map((c) => (
                      <button key={c.id} type="button" className="chip border-0" style={{ opacity: c.isActive ? 1 : 0.6 }} onClick={() => setCampusDraft({ ...c, schoolId: s.id, address: c.address || "" })} title="Sửa cơ sở">
                        <b>{c.code}</b> {c.name}{!c.isActive && " (ẩn)"} <i className="bi bi-pencil" aria-hidden="true"></i>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })
      )}

      {creating && (
        <Modal
          title="Thêm trường mới"
          onClose={() => setCreating(false)}
          footer={
            <>
              <button type="button" className="btn btn-light border rounded-3" onClick={() => setCreating(false)}>Hủy</button>
              <button type="submit" form="new-school" className="btn btn-primary rounded-3 fw-semibold" disabled={isBusy("create")}>
                {isBusy("create") ? <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Đang tạo…</> : "Tạo trường"}
              </button>
            </>
          }
        >
          <form id="new-school" className="d-flex flex-column gap-3" onSubmit={submitNew}>
            <div className="row g-2">
              <div className="col-5"><Field label="Mã trường *" hint="Chữ in hoa, số"><input required className="form-control form-control-sm text-uppercase" maxLength={20} value={newSchool.code} onChange={(e) => setNewSchool({ ...newSchool, code: e.target.value.toUpperCase() })} placeholder="VD: DHCT" /></Field></div>
              <div className="col-7"><Field label="Tên viết tắt"><input className="form-control form-control-sm" maxLength={50} value={newSchool.shortName} onChange={(e) => setNewSchool({ ...newSchool, shortName: e.target.value })} /></Field></div>
            </div>
            <Field label="Tên trường *"><input required minLength={3} className="form-control form-control-sm" maxLength={255} value={newSchool.name} onChange={(e) => setNewSchool({ ...newSchool, name: e.target.value })} /></Field>
            <Field label="Đuôi email của trường *" hint="Sinh viên đăng nhập bằng email có đuôi này sẽ tự vào trường. Thêm đuôi khác sau khi tạo.">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-white">@</span>
                <input required className="form-control" value={newSchool.domain} onChange={(e) => setNewSchool({ ...newSchool, domain: e.target.value })} placeholder="truong.edu.vn" />
              </div>
              <label className="d-inline-flex align-items-center gap-2 small text-slate-700 mt-2">
                <input type="checkbox" className="form-check-input m-0" checked={newSchool.includeSubdomains} onChange={(e) => setNewSchool({ ...newSchool, includeSubdomains: e.target.checked })} />
                Nhận cả tên miền con (VD: @student.truong.edu.vn)
              </label>
            </Field>
            <div className="panel bg-slate-50 d-flex flex-column gap-2" style={{ padding: 12 }}>
              <div className="form-label mb-0">Quản trị viên đầu tiên của trường *</div>
              <input required className="form-control form-control-sm" value={newSchool.adminName} onChange={(e) => setNewSchool({ ...newSchool, adminName: e.target.value })} placeholder="Họ và tên" aria-label="Họ tên quản trị viên" />
              <input required type="email" className="form-control form-control-sm" value={newSchool.adminEmail} onChange={(e) => setNewSchool({ ...newSchool, adminEmail: e.target.value })} placeholder="Email (đăng nhập Google hoặc mật khẩu tạm)" aria-label="Email quản trị viên" />
            </div>
            <div className="row g-2">
              <div className="col-4"><Field label="Màu chủ đạo"><input type="color" className="form-control form-control-color w-100" value={newSchool.primaryColor || "#1e40af"} onChange={(e) => setNewSchool({ ...newSchool, primaryColor: e.target.value })} /></Field></div>
              <div className="col-8"><Field label="Logo (https://…)"><input type="url" className="form-control form-control-sm" value={newSchool.logoUrl} onChange={(e) => setNewSchool({ ...newSchool, logoUrl: e.target.value })} /></Field></div>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal
          title={`Sửa trường ${editing.code}`}
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className="btn btn-light border rounded-3" onClick={() => setEditing(null)}>Hủy</button>
              <button type="submit" form="edit-school" className="btn btn-primary rounded-3 fw-semibold" disabled={isBusy("edit")}>{isBusy("edit") ? "Đang lưu…" : "Lưu"}</button>
            </>
          }
        >
          <form id="edit-school" className="d-flex flex-column gap-3" onSubmit={submitEdit}>
            <Field label="Tên trường *"><input required minLength={3} className="form-control form-control-sm" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label="Tên viết tắt (hiện trên menu)"><input className="form-control form-control-sm" maxLength={50} value={editing.shortName} onChange={(e) => setEditing({ ...editing, shortName: e.target.value })} /></Field>
            <div className="row g-2">
              <div className="col-4"><Field label="Màu chủ đạo"><input type="color" className="form-control form-control-color w-100" value={editing.primaryColor || "#1e40af"} onChange={(e) => setEditing({ ...editing, primaryColor: e.target.value })} /></Field></div>
              <div className="col-8"><Field label="Logo (https://…)"><input type="url" className="form-control form-control-sm" value={editing.logoUrl} onChange={(e) => setEditing({ ...editing, logoUrl: e.target.value })} /></Field></div>
            </div>
            <small className="text-slate-500">Mã trường không đổi được vì đã dùng trong nhật ký và dữ liệu xuất.</small>
          </form>
        </Modal>
      )}

      {toggling && (
        <Modal
          title={toggling.isActive ? `Tạm ngưng trường ${toggling.code}?` : `Mở lại trường ${toggling.code}?`}
          onClose={() => setToggling(null)}
          width={440}
          footer={
            <>
              <button type="button" className="btn btn-light border rounded-3" onClick={() => setToggling(null)}>Hủy</button>
              <button type="button" className={`btn rounded-3 fw-semibold ${toggling.isActive ? "btn-danger" : "btn-success"}`} disabled={isBusy("toggle") || (toggling.isActive && confirmCode.trim().toUpperCase() !== toggling.code)} onClick={submitToggle}>
                {isBusy("toggle") ? "Đang xử lý…" : toggling.isActive ? "Tạm ngưng" : "Mở lại"}
              </button>
            </>
          }
        >
          {toggling.isActive ? (
            <>
              <p className="mb-0 text-slate-700" style={{ fontSize: "14px" }}>
                Toàn bộ <b>{toggling.students} sinh viên</b> và <b>{toggling.admins} quản trị viên</b> của trường sẽ không dùng được TUNA cho tới khi mở lại. Dữ liệu được giữ nguyên.
              </p>
              <Field label={`Gõ mã trường "${toggling.code}" để xác nhận`}>
                <input className="form-control form-control-sm text-uppercase" value={confirmCode} onChange={(e) => setConfirmCode(e.target.value)} autoFocus />
              </Field>
            </>
          ) : (
            <p className="mb-0 text-slate-700" style={{ fontSize: "14px" }}>Người dùng của trường sẽ đăng nhập và dùng lại được ngay.</p>
          )}
        </Modal>
      )}

      {campusDraft && (
        <Modal
          title={campusDraft.id ? `Sửa cơ sở ${campusDraft.code}` : "Thêm cơ sở"}
          onClose={() => setCampusDraft(null)}
          width={440}
          footer={
            <>
              <button type="button" className="btn btn-light border rounded-3" onClick={() => setCampusDraft(null)}>Hủy</button>
              <button type="submit" form="campus-form" className="btn btn-primary rounded-3 fw-semibold" disabled={isBusy("campus")}>{isBusy("campus") ? "Đang lưu…" : "Lưu"}</button>
            </>
          }
        >
          <form id="campus-form" className="d-flex flex-column gap-3" onSubmit={submitCampus}>
            {!campusDraft.id && <Field label="Mã cơ sở *"><input required className="form-control form-control-sm text-uppercase" maxLength={20} value={campusDraft.code} onChange={(e) => setCampusDraft({ ...campusDraft, code: e.target.value.toUpperCase() })} placeholder="VD: CS1" /></Field>}
            <Field label="Tên cơ sở *"><input required className="form-control form-control-sm" value={campusDraft.name} onChange={(e) => setCampusDraft({ ...campusDraft, name: e.target.value })} /></Field>
            <Field label="Địa chỉ"><input className="form-control form-control-sm" maxLength={500} value={campusDraft.address} onChange={(e) => setCampusDraft({ ...campusDraft, address: e.target.value })} /></Field>
            {campusDraft.id && (
              <label className="d-inline-flex align-items-center gap-2 small text-slate-700">
                <input type="checkbox" className="form-check-input m-0" checked={campusDraft.isActive} onChange={(e) => setCampusDraft({ ...campusDraft, isActive: e.target.checked })} />
                Đang sử dụng (bỏ chọn để ẩn)
              </label>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
};

export default ManageSchools;
