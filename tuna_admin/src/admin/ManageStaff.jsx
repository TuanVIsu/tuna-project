// src/admin/ManageStaff.jsx
import { useState, useEffect, useRef } from "react";
import { useBusy } from "./useBusy";
import { SearchBox } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

export const ManageStaff = () => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [subTab, setSubTab] = useState("staff_list");
  const [loading, setLoading] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [accessRequests, setAccessRequests] = useState([]);
  const [passwordResets, setPasswordResets] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  const [activeMenuId, setActiveMenuId] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);

  const [selectedAccessReq, setSelectedAccessReq] = useState(null);
  const [selectedResetReq, setSelectedResetReq] = useState(null);
  const [customPasswordInput, setCustomPasswordInput] = useState("");
  // [G1] Mật khẩu tạm do server sinh ra — chỉ hiển thị 1 lần để Super Admin gửi cho giảng viên
  const [issuedPassword, setIssuedPassword] = useState(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const menuRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Mặc định role là teacher
  const [newStaff, setNewStaff] = useState({
    email: "",
    fullName: "",
    role: "teacher",
    password: "",
  });

  const [editFormData, setEditFormData] = useState({
    fullName: "",
    email: "",
    role: "teacher",
    password: "",
  });

  const getHeaders = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("admin_token")}`,
  });

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const fetchAllStaffData = async () => {
    setLoading(true);
    try {
      const headers = getHeaders();
      const [resStaff, resAccess, resReset] = await Promise.all([
        fetch(`${API_BASE}/admin/staff`, { headers }),
        fetch(`${API_BASE}/admin/staff/access-requests`, { headers }),
        fetch(`${API_BASE}/admin/staff/password-resets`, { headers }),
      ]);

      const [dStaff, dAccess, dReset] = await Promise.all([
        resStaff.json(),
        resAccess.json(),
        resReset.json(),
      ]);

      if (dStaff.success) setStaffList(dStaff.data || []);
      if (dAccess.success) setAccessRequests(dAccess.data || []);
      if (dReset.success) setPasswordResets(dReset.data || []);
    } catch (err) {
      console.error("Lỗi đồng bộ dữ liệu quản trị:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllStaffData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
    setActiveMenuId(null);
  }, [subTab]);

  const handleCreateStaff = (e, ...rest) => {
    e?.preventDefault?.(); // luôn chặn reload trang, kể cả khi lần submit này bị bỏ qua vì đang xử lý
    return runBusy("handleCreateStaff", () => handleCreateStaffImpl(e, ...rest));
  };


  const handleCreateStaffImpl = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/admin/staff`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(newStaff),
      });
      const data = await res.json();
      if (data.success) {
        showToast("✅ Tạo tài khoản giảng viên thành công!");
        setShowCreateModal(false);
        setNewStaff({ email: "", fullName: "", role: "teacher", password: "" });
        if (data.tempPassword) setIssuedPassword({ email: newStaff.email, password: data.tempPassword });
        fetchAllStaffData();
      } else {
        showToast(data.message || "Lỗi tạo tài khoản");
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  const handleOpenEdit = (st) => {
    setEditingStaff(st);
    setEditFormData({
      fullName: st.fullName,
      email: st.email,
      role: st.role === "super_admin" ? "super_admin" : "teacher",
      password: "",
    });
    setActiveMenuId(null);
  };

  const handleSaveEdit = (e, ...rest) => {
    e?.preventDefault?.(); // luôn chặn reload trang, kể cả khi lần submit này bị bỏ qua vì đang xử lý
    return runBusy("handleSaveEdit", () => handleSaveEditImpl(e, ...rest));
  };


  const handleSaveEditImpl = async (e) => {
    e.preventDefault();
    if (!editingStaff) return;

    const payload = {
      fullName: editFormData.fullName.trim(),
      email: editFormData.email.trim(),
      role: editFormData.role,
    };
    if (editFormData.password && editFormData.password.trim() !== "") {
      payload.password = editFormData.password.trim();
    }

    try {
      const res = await fetch(`${API_BASE}/admin/staff/${editingStaff.id}`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setEditingStaff(null);
        fetchAllStaffData();
      } else {
        showToast(data.message || "Lỗi cập nhật");
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  const handleToggleStaff = (...args) => runBusy("handleToggleStaff", () => handleToggleStaffImpl(...args));


  const handleToggleStaffImpl = async (st) => {
    setActiveMenuId(null);
    if (!window.confirm(`Đổi trạng thái hoạt động của "${st.fullName}"?`)) return;
    try {
      const res = await fetch(`${API_BASE}/admin/staff/${st.id}/toggle`, {
        method: "PATCH",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (data.success) fetchAllStaffData();
      else showToast(data.message);
    } catch (err) {
      showToast("Lỗi máy chủ");
    }
  };

  const handleDeleteStaff = (...args) => runBusy("handleDeleteStaff", () => handleDeleteStaffImpl(...args));


  const handleDeleteStaffImpl = async (st) => {
    setActiveMenuId(null);
    if (!window.confirm(`Xóa vĩnh viễn tài khoản "${st.fullName}"?`)) return;
    try {
      const res = await fetch(`${API_BASE}/admin/staff/${st.id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (data.success) fetchAllStaffData();
      else showToast(data.message);
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  const executeApproveAccess = async (action) => {
    if (!selectedAccessReq) return;
    setSubmittingAction(true);
    try {
      const res = await fetch(`${API_BASE}/admin/staff/approve-access`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          requestId: selectedAccessReq.id,
          email: selectedAccessReq.email,
          fullName: selectedAccessReq.fullName,
          role: selectedAccessReq.requestedRole === "super_admin" ? "super_admin" : "teacher",
          action,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedAccessReq(null);
        fetchAllStaffData();
      } else {
        showToast(data.message || "Lỗi xử lý yêu cầu");
      }
    } catch (e) {
      showToast("Lỗi kết nối");
    } finally {
      setSubmittingAction(false);
    }
  };

  const executeApproveReset = async () => {
    if (!selectedResetReq) return;
    setSubmittingAction(true);
    try {
      const res = await fetch(`${API_BASE}/admin/staff/approve-reset-password`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          requestId: selectedResetReq.id,
          email: selectedResetReq.email,
          // Để trống -> server tự sinh mật khẩu tạm ngẫu nhiên
          ...(customPasswordInput.trim() ? { newPassword: customPasswordInput.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.tempPassword) setIssuedPassword({ email: selectedResetReq.email, password: data.tempPassword });
        setSelectedResetReq(null);
        fetchAllStaffData();
      } else {
        showToast(data.message || "Lỗi xử lý");
      }
    } catch (e) {
      showToast("Lỗi kết nối");
    } finally {
      setSubmittingAction(false);
    }
  };

  const getBadgeStyle = (status) => {
    if (status === "approved") {
      return { background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0", text: "Đã duyệt" };
    }
    if (status === "rejected") {
      return { background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", text: "Từ chối" };
    }
    return { background: "#fffbeb", color: "#d97706", border: "1px solid #fde68a", text: "Chờ duyệt" };
  };

  const roleOrder = { super_admin: 1, teacher: 2, instructor: 2 };

  const getSortedAndFilteredDataset = () => {
    let list = [];
    if (subTab === "staff_list") {
      list = [...staffList].sort((a, b) => {
        const orderA = roleOrder[a.role] || 99;
        const orderB = roleOrder[b.role] || 99;
        if (orderA !== orderB) return orderA - orderB;
        return a.fullName.localeCompare(b.fullName, "vi");
      });
    } else if (subTab === "access_requests") {
      list = [...accessRequests].sort((a, b) => {
        if (a.status === "pending" && b.status !== "pending") return -1;
        if (a.status !== "pending" && b.status === "pending") return 1;
        return 0;
      });
    } else if (subTab === "password_resets") {
      list = [...passwordResets].sort((a, b) => {
        if (a.status === "pending" && b.status !== "pending") return -1;
        if (a.status !== "pending" && b.status === "pending") return 1;
        return 0;
      });
    }

    if (!searchTerm.trim()) return list;
    const term = searchTerm.toLowerCase();
    return list.filter(
      (item) =>
        item.fullName?.toLowerCase().includes(term) ||
        item.email?.toLowerCase().includes(term) ||
        item.username?.toLowerCase().includes(term)
    );
  };

  const pendingAccessCount = accessRequests.filter((r) => r.status === "pending").length;
  const pendingResetCount = passwordResets.filter((p) => p.status === "pending").length;

  const dataset = getSortedAndFilteredDataset();
  const totalPages = Math.ceil(dataset.length / itemsPerPage) || 1;
  const paginatedData = dataset.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
    <div className="d-flex flex-column gap-3 w-100">
      {issuedPassword && (
        <div className="rounded-4 border p-3 d-flex flex-wrap align-items-center gap-2" role="status" style={{ backgroundColor: "#ecfdf5", borderColor: "#a7f3d0", color: "#065f46", fontSize: "13px" }}>
          <i className="bi bi-key-fill" aria-hidden="true"></i>
          <span className="flex-grow-1">
            Mật khẩu tạm cho <b>{issuedPassword.email}</b>: <code className="px-2 py-1 rounded bg-white text-dark fw-bold user-select-all">{issuedPassword.password}</code>
            <span className="d-block small mt-1">Chỉ hiển thị một lần. Hãy gửi cho giảng viên qua kênh riêng và nhắc đổi mật khẩu sau khi đăng nhập.</span>
          </span>
          <button type="button" className="btn btn-sm btn-success rounded-pill px-3" onClick={() => navigator.clipboard?.writeText(issuedPassword.password)}>
            <i className="bi bi-clipboard me-1" aria-hidden="true"></i>Sao chép
          </button>
          <button type="button" className="btn btn-sm btn-light rounded-pill px-3 border" onClick={() => setIssuedPassword(null)}>Đã gửi, ẩn đi</button>
        </div>
      )}
      <div className="panel">
        <div className="bar mb-3">
          <div className="pills" role="group" aria-label="Nhóm tài khoản">
            {[
              ["staff_list", "Tài khoản", 0],
              ["access_requests", "Xin cấp quyền", pendingAccessCount],
              ["password_resets", "Quên mật khẩu", pendingResetCount],
            ].map(([id, label, count]) => (
              <button key={id} type="button" className="pill" aria-pressed={subTab === id} onClick={() => setSubTab(id)}>
                {label}
                {count > 0 && <span className="count">{count}</span>}
              </button>
            ))}
          </div>
          <SearchBox value={searchTerm} onChange={(v) => { setSearchTerm(v); setCurrentPage(1); }} placeholder="Tìm tên hoặc email" />
          {subTab === "staff_list" && (
            <button type="button" onClick={() => setShowCreateModal(true)} className="btn btn-primary rounded-pill px-3 fw-bold d-inline-flex align-items-center gap-1.5 border-0" style={{ background: "#185bf0" }}>
              <i className="bi bi-plus-lg" aria-hidden="true"></i>
              <span>Thêm tài khoản</span>
            </button>
          )}
        </div>

        {/* BẢNG 1: TÀI KHOẢN */}
        {subTab === "staff_list" && (
          <div className="table-responsive" style={{ minHeight: "260px" }}>
            <table className="table table-hover table-cards align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Tài khoản</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
                </tr>
              </thead>
              <tbody style={{ fontSize: "13px" }}>
                {loading ? (
                  <tr><td colSpan={4} className="text-center py-5 text-muted" role="status"><span className="spinner-border spinner-border-sm text-primary me-2" aria-hidden="true"></span>Đang nạp danh sách...</td></tr>
                ) : paginatedData.length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-5 text-muted"><i className="bi bi-person-badge fs-2 d-block text-secondary opacity-50 mb-1" aria-hidden="true"></i>Chưa có tài khoản giảng viên nào.<br /><span className="small">Bấm tạo tài khoản để thêm giảng viên đầu tiên.</span></td></tr>
                ) : (
                  paginatedData.map((st, index) => {
                    const isNearBottom = index >= Math.max(0, paginatedData.length - 2);
                    const isSuper = st.role === "super_admin";

                    return (
                      <tr key={st.id}>
                        <td className="td-main">
                          <span className="cell-title">{st.fullName}</span>
                          <span className="cell-sub">{[st.email, st.username !== st.email && st.username].filter(Boolean).join(", ")}</span>
                        </td>
                        <td>
                          <span
                            className="badge rounded-pill px-2.5 py-1 fw-bold"
                            style={{
                              background: isSuper ? "#fef2f2" : "#eff6ff",
                              color: isSuper ? "#dc2626" : "#185bf0",
                              border: `1px solid ${isSuper ? "#fecaca" : "#bfdbfe"}`,
                              fontSize: "12px",
                            }}
                          >
                            {isSuper ? "Quản trị viên" : "Giảng viên"}
                          </span>
                        </td>
                        <td>
                          <span
                            className="badge rounded-pill px-2.5 py-1 fw-semibold"
                            style={{
                              background: st.isActive ? "#ecfdf5" : "#fef2f2",
                              color: st.isActive ? "#059669" : "#dc2626",
                              border: `1px solid ${st.isActive ? "#a7f3d0" : "#fecaca"}`,
                              fontSize: "12px",
                            }}
                          >
                            {st.isActive ? "Hoạt động" : "Đang khóa"}
                          </span>
                        </td>
                        <td className="td-act">
                          {!isSuper ? (
                            <div className="d-inline-block position-relative" ref={activeMenuId === st.id ? menuRef : null}>
                              <button
                                type="button"
                                aria-label={`Thao tác với ${st.fullName}`}
                                onClick={() => setActiveMenuId(activeMenuId === st.id ? null : st.id)}
                                className="btn btn-sm btn-light rounded-circle d-flex align-items-center justify-content-center p-0 border"
                                style={{ width: "32px", height: "32px" }}
                              >
                                <i className="bi bi-three-dots-vertical fs-6"></i>
                              </button>

                              {activeMenuId === st.id && (
                                <div
                                  className="position-absolute end-0 card border-0 shadow-lg rounded-3 py-1 text-start"
                                  style={{
                                    width: "155px",
                                    backgroundColor: "#ffffff",
                                    border: "1px solid #e2e8f0",
                                    fontSize: "12px",
                                    zIndex: 1060,
                                    ...(isNearBottom ? { bottom: "34px" } : { top: "34px" }),
                                  }}
                                >
                                  <button onClick={() => handleOpenEdit(st)} className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 text-dark border-0 bg-transparent">
                                    <i className="bi bi-pencil text-primary"></i> <span>Chỉnh sửa</span>
                                  </button>
                                  <button onClick={() => handleToggleStaff(st)} disabled={isBusy("handleToggleStaff")} className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 border-0 bg-transparent" style={{ color: st.isActive ? "#d97706" : "#059669" }}>
                                    <i className={`bi ${st.isActive ? "bi-lock" : "bi-unlock"}`}></i> <span>{st.isActive ? "Khóa" : "Kích hoạt"}</span>
                                  </button>
                                  <div className="dropdown-divider my-1 border-top"></div>
                                  <button onClick={() => handleDeleteStaff(st)} disabled={isBusy("handleDeleteStaff")} className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 text-danger border-0 bg-transparent">
                                    <i className="bi bi-trash3"></i> <span>Xóa</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="visually-hidden">Không đổi được tài khoản này</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* BẢNG 2: CẤP QUYỀN */}
        {subTab === "access_requests" && (
          <div className="table-responsive" style={{ minHeight: "260px" }}>
            <table className="table table-hover table-cards align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Người gửi</th>
                  <th>Lý do</th>
                  <th>Gửi lúc</th>
                  <th>Trạng thái</th>
                  <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
                </tr>
              </thead>
              <tbody style={{ fontSize: "13px" }}>
                {loading ? (
                  <tr><td colSpan={5} className="text-center py-5 text-muted" role="status"><span className="spinner-border spinner-border-sm text-primary me-2" aria-hidden="true"></span>Đang tải...</td></tr>
                ) : paginatedData.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-5 text-muted"><i className="bi bi-check2-all fs-2 d-block text-secondary opacity-50 mb-1" aria-hidden="true"></i>Chưa có yêu cầu nào cần xử lý.</td></tr>
                ) : (
                  paginatedData.map((r) => {
                    const badge = getBadgeStyle(r.status);
                    return (
                      <tr key={r.id}>
                        <td className="td-main">
                          <span className="cell-title">{r.fullName}</span>
                          <span className="cell-sub">{r.email}</span>
                        </td>
                        <td className={r.reason ? "td-full" : "td-empty"}>{r.reason}</td>
                        <td className="text-secondary">{r.createdAt}</td>
                        <td>
                          <span
                            className="badge rounded-pill px-2.5 py-1 fw-semibold"
                            style={{
                              background: badge.background,
                              color: badge.color,
                              border: badge.border,
                              fontSize: "12px",
                            }}
                          >
                            {badge.text}
                          </span>
                        </td>
                        <td className="td-act td-act-row">
                          <button
                            type="button"
                            onClick={() => setSelectedAccessReq(r)}
                            className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold ${
                              r.status === "pending" ? "btn-primary text-white border-0 shadow-sm" : "btn-light border text-secondary"
                            }`}
                            style={{ fontSize: "12px", background: r.status === "pending" ? "#185bf0" : "" }}
                          >
                            {r.status === "pending" ? "Xét duyệt" : "Chi tiết"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* BẢNG 3: ĐỔI MẬT KHẨU */}
        {subTab === "password_resets" && (
          <div className="table-responsive" style={{ minHeight: "260px" }}>
            <table className="table table-hover table-cards align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Người gửi</th>
                  <th>Ghi chú</th>
                  <th>Gửi lúc</th>
                  <th>Trạng thái</th>
                  <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
                </tr>
              </thead>
              <tbody style={{ fontSize: "13px" }}>
                {loading ? (
                  <tr><td colSpan={5} className="text-center py-5 text-muted" role="status"><span className="spinner-border spinner-border-sm text-primary me-2" aria-hidden="true"></span>Đang nạp yêu cầu...</td></tr>
                ) : paginatedData.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-5 text-muted"><i className="bi bi-check2-all fs-2 d-block text-secondary opacity-50 mb-1" aria-hidden="true"></i>Không có yêu cầu nào cần xử lý.</td></tr>
                ) : (
                  paginatedData.map((p) => {
                    const isApproved = p.status === "approved";
                    return (
                      <tr key={p.id}>
                        <td className="td-main">
                          <span className="cell-title">{p.fullName || "Quản trị viên"}</span>
                          <span className="cell-sub">{p.email}</span>
                        </td>
                        <td className={p.note ? "td-full" : "td-empty"}>{p.note}</td>
                        <td className="text-secondary">{p.createdAt}</td>
                        <td>
                          <span
                            className="badge rounded-pill px-2.5 py-1 fw-semibold"
                            style={{
                              background: isApproved ? "#ecfdf5" : "#fffbeb",
                              color: isApproved ? "#059669" : "#d97706",
                              border: isApproved ? "1px solid #a7f3d0" : "1px solid #fde68a",
                              fontSize: "12px",
                            }}
                          >
                            {isApproved ? "Đã đặt lại" : "Chờ xử lý"}
                          </span>
                        </td>
                        <td className="td-act td-act-row">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResetReq(p);
                              setCustomPasswordInput("");
                            }}
                            className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold ${
                              p.status === "pending" ? "btn-danger text-white border-0 shadow-sm" : "btn-light border text-secondary"
                            }`}
                            style={{ fontSize: "12px", background: p.status === "pending" ? "#EF4444" : "" }}
                          >
                            {p.status === "pending" ? "Đặt lại mật khẩu" : "Cấp lại"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Phân trang */}
        {!loading && dataset.length > itemsPerPage && (
          <div className="d-flex flex-wrap justify-content-between align-items-center pt-3 mt-2 border-top gap-2">
            <small className="text-muted" style={{ fontSize: "12px" }}>
              Hiển thị <b>{(currentPage - 1) * itemsPerPage + 1}</b> - <b>{Math.min(currentPage * itemsPerPage, dataset.length)}</b> trên <b>{dataset.length}</b> bản ghi
            </small>

            <div className="d-flex align-items-center gap-1">
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2" disabled={currentPage === 1} onClick={() => setCurrentPage(1)}>
                <i className="bi bi-chevron-double-left small"></i>
              </button>
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2" disabled={currentPage === 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>
                <i className="bi bi-chevron-left small"></i>
              </button>
              <span className="small fw-bold px-2 text-secondary" style={{ fontSize: "12px" }}>
                {currentPage} / {totalPages}
              </span>
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2" disabled={currentPage === totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>
                <i className="bi bi-chevron-right small"></i>
              </button>
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2" disabled={currentPage === totalPages} onClick={() => setCurrentPage(totalPages)}>
                <i className="bi bi-chevron-double-right small"></i>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: THÊM TÀI KHOẢN MỚI */}
      {showCreateModal && (
        <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1055 }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "420px" }}>
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2">
                <h6 className="fw-bold mb-0 text-dark">Thêm tài khoản</h6>
                <button type="button" onClick={() => setShowCreateModal(false)} className="btn btn-sm btn-light rounded-circle p-0" style={{ width: "28px", height: "28px" }}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>

              <form onSubmit={handleCreateStaff}>
                <div className="modal-body px-4 py-3 d-flex flex-column gap-2.5">
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Họ và tên *</label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Nguyễn Văn A"
                      value={newStaff.fullName}
                      onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                      className="form-control form-control-sm rounded-3 shadow-none"
                    />
                  </div>
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Email đăng nhập *</label>
                    <input
                      type="email"
                      required
                      placeholder="VD: giangvien@ctuet.edu.vn"
                      value={newStaff.email}
                      onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                      className="form-control form-control-sm rounded-3 shadow-none"
                    />
                  </div>
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Vai trò</label>
                    <select
                      value={newStaff.role}
                      onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                      className="form-select form-select-sm rounded-3 shadow-none"
                    >
                      <option value="teacher">Giảng viên / Trợ giảng</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Mật khẩu ban đầu</label>
                    <input
                      type="text"
                      value={newStaff.password}
                      onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                      minLength={8}
                      autoComplete="new-password"
                      placeholder="Để trống để hệ thống tự tạo"
                      className="form-control form-control-sm rounded-3 shadow-none font-monospace"
                    />
                    <div className="form-text" style={{ fontSize: "12px" }}>Tối thiểu 8 ký tự. Để trống, hệ thống sẽ tạo mật khẩu tạm và hiển thị một lần.</div>
                  </div>
                </div>

                <div className="modal-footer border-0 px-4 pt-2 pb-4 d-flex justify-content-end gap-2">
                  <button type="button" onClick={() => setShowCreateModal(false)} className="btn btn-light rounded-pill px-3 py-1.5 small border">
                    Hủy
                  </button>
                  <button type="submit" disabled={isBusy("handleCreateStaff")} className="btn btn-primary rounded-pill px-3.5 py-1.5 small border-0 text-white" style={{ background: "#185bf0" }}>
                    {isBusy("handleCreateStaff") ? <><span className="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đang tạo…</> : "Lưu tài khoản"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CHỈNH SỬA TÀI KHOẢN */}
      {editingStaff && (
        <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1055 }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "420px" }}>
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2">
                <h6 className="fw-bold mb-0 text-dark">Sửa tài khoản</h6>
                <button type="button" onClick={() => setEditingStaff(null)} className="btn btn-sm btn-light rounded-circle p-0" style={{ width: "28px", height: "28px" }}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>

              <form onSubmit={handleSaveEdit}>
                <div className="modal-body px-4 py-3 d-flex flex-column gap-2.5">
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Họ và tên *</label>
                    <input
                      type="text"
                      required
                      value={editFormData.fullName}
                      onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                      className="form-control form-control-sm rounded-3 shadow-none"
                    />
                  </div>
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Email đăng nhập *</label>
                    <input
                      type="email"
                      required
                      value={editFormData.email}
                      onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                      className="form-control form-control-sm rounded-3 shadow-none"
                    />
                  </div>
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Vai trò</label>
                    <select
                      value={editFormData.role}
                      onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value })}
                      className="form-select form-select-sm rounded-3 shadow-none"
                    >
                      <option value="teacher">Giảng viên / Trợ giảng</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Mật khẩu mới (không bắt buộc)</label>
                    <input
                      type="password"
                      placeholder="Để trống nếu không đổi"
                      value={editFormData.password}
                      onChange={(e) => setEditFormData({ ...editFormData, password: e.target.value })}
                      className="form-control form-control-sm rounded-3 shadow-none"
                    />
                  </div>
                </div>

                <div className="modal-footer border-0 px-4 pt-2 pb-4 d-flex justify-content-end gap-2">
                  <button type="button" onClick={() => setEditingStaff(null)} className="btn btn-light rounded-pill px-3 py-1.5 small border">
                    Hủy
                  </button>
                  <button type="submit" disabled={isBusy("handleSaveEdit")} className="btn btn-primary rounded-pill px-3.5 py-1.5 small border-0 text-white" style={{ background: "#185bf0" }}>
                    {isBusy("handleSaveEdit") ? <><span className="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đang lưu…</> : "Lưu thay đổi"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: XÉT DUYỆT CẤP QUYỀN */}
      {selectedAccessReq && (
        <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1065 }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "440px" }}>
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2">
                <h6 className="fw-bold mb-0 text-dark">Duyệt cấp quyền</h6>
                <button type="button" onClick={() => setSelectedAccessReq(null)} className="btn btn-sm btn-light rounded-circle p-0" style={{ width: "28px", height: "28px" }}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>

              <div className="modal-body px-4 py-3 d-flex flex-column gap-2.5">
                <div className="p-3 rounded-3 bg-light border">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <span className="fw-bold text-dark">{selectedAccessReq.fullName}</span>
                    <span className="badge rounded-pill bg-primary-subtle text-primary">
                      Giảng viên
                    </span>
                  </div>
                  <div className="text-secondary small mb-2">{selectedAccessReq.email}</div>
                  <div className="small p-2.5 bg-white rounded-2 border">
                    <span className="text-muted d-block">{selectedAccessReq.reason || "Không có nội dung ghi chú."}</span>
                  </div>
                </div>

                {selectedAccessReq.status === "pending" && (
                  <small className="text-muted">
                    * Khi duyệt, giảng viên đăng nhập bằng tài khoản Google của email đã đăng ký.
                  </small>
                )}
              </div>

              <div className="modal-footer border-0 px-4 pt-1 pb-4 d-flex justify-content-end gap-2">
                <button type="button" onClick={() => setSelectedAccessReq(null)} className="btn btn-light rounded-pill px-3 py-1.5 small border">
                  Đóng
                </button>
                {selectedAccessReq.status === "pending" && (
                  <>
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={() => executeApproveAccess("reject")}
                      className="btn btn-light text-danger rounded-pill px-3 py-1.5 small border"
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={() => executeApproveAccess("approve")}
                      className="btn btn-primary rounded-pill px-3.5 py-1.5 small border-0 text-white"
                      style={{ background: "#185bf0" }}
                    >
                      {submittingAction ? "Đang xử lý..." : "Duyệt"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CẤP LẠI MẬT KHẨU */}
      {selectedResetReq && (
        <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1065 }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "420px" }}>
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2">
                <h6 className="fw-bold mb-0 text-dark">Đặt lại mật khẩu</h6>
                <button type="button" onClick={() => setSelectedResetReq(null)} className="btn btn-sm btn-light rounded-circle p-0" style={{ width: "28px", height: "28px" }}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>

              <div className="modal-body px-4 py-3 d-flex flex-column gap-2.5">
                <div className="p-3 rounded-3 bg-light border">
                  <span className="fw-bold text-dark d-block">{selectedResetReq.fullName || "Quản trị viên"}</span>
                  <span className="text-danger small d-block">{selectedResetReq.email}</span>
                  {selectedResetReq.note && (
                    <small className="text-muted d-block mt-1">Ghi chú: "{selectedResetReq.note}"</small>
                  )}
                </div>

                <div>
                  <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>
                    Mật khẩu mới cấp lại
                  </label>
                  <input
                    type="text"
                    value={customPasswordInput}
                    onChange={(e) => setCustomPasswordInput(e.target.value)}
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Để trống để hệ thống tự tạo"
                    className="form-control form-control-sm rounded-3 shadow-none font-monospace"
                  />
                  <div className="form-text" style={{ fontSize: "12px" }}>Tối thiểu 8 ký tự. Để trống, hệ thống sẽ tạo mật khẩu tạm ngẫu nhiên.</div>
                </div>
              </div>

              <div className="modal-footer border-0 px-4 pt-1 pb-4 d-flex justify-content-end gap-2">
                <button type="button" onClick={() => setSelectedResetReq(null)} className="btn btn-light rounded-pill px-3 py-1.5 small border">
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={submittingAction || (customPasswordInput.trim() !== "" && customPasswordInput.trim().length < 8)}
                  onClick={executeApproveReset}
                  className="btn btn-danger rounded-pill px-3.5 py-1.5 small border-0 text-white"
                  style={{ background: "#EF4444" }}
                >
                  {submittingAction ? "Đang xử lý..." : "Cập nhật mật khẩu"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default ManageStaff;