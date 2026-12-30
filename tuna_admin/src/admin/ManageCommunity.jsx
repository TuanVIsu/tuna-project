// src/admin/ManageCommunity.jsx
import { useState, useEffect, useCallback } from "react";
import { useBusy } from "./useBusy";
import { MoreFilters, FilterSelect, SearchBox } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

const REASON_TEMPLATES = [
  "Nhắn liên tục gây loãng nhóm",
  "Lời lẽ thiếu văn hóa, xúc phạm",
  "Gửi link lạ hoặc quảng cáo",
  "Phát tán đáp án bài tập, bài thi",
  "Mạo danh cán bộ, ban cán sự",
];

export const ManageCommunity = () => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [categories, setCategories] = useState([
    { id: "all", label: "Tất cả chuyên mục", color: "bg-secondary-subtle text-secondary" }
  ]);

  const [messages, setMessages] = useState([]);
  const [stats, setStats] = useState({ total: 0, with_image: 0, ai_replies: 0, total_locked: 0, total_warned: 0 });
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Bộ lọc
  const [filterCat, setFilterCat] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterPenalty, setFilterPenalty] = useState("all");

  // Phân trang
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Bulk actions
  const [selectedIds, setSelectedIds] = useState([]);
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);

  // Modals
  const [previewImg, setPreviewImg] = useState(null);
  const [viewingMsgDetail, setViewingMsgDetail] = useState(null);
  const [penaltyModal, setPenaltyModal] = useState({
    isOpen: false,
    targetMessage: null,
    actionType: "lock_1h",
    reason: REASON_TEMPLATES[0],
    customReason: "",
    alsoDeleteMessage: true,
    isSubmitting: false,
  });

  const getHeaders = useCallback(() => {
    const token = localStorage.getItem("admin_token") || localStorage.getItem("token") || "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  }, []);

  // Helper tự động fallback nếu route được mount ở /community thay vì /admin/community
  const safeFetchCommunity = useCallback(async (endpoint, options = {}) => {
    let res = await fetch(`${API_BASE}/admin/community${endpoint}`, {
      ...options,
      headers: getHeaders(),
    });
    if (res.status === 404) {
      res = await fetch(`${API_BASE}/community${endpoint}`, {
        ...options,
        headers: getHeaders(),
      });
    }
    return await res.json();
  }, [getHeaders]);

  const fetchCategories = useCallback(async () => {
    try {
      const json = await safeFetchCommunity(`/categories`);
      if (json.success && Array.isArray(json.categories)) {
        setCategories(json.categories);
      }
    } catch (e) {
      console.error("Lỗi nạp categories:", e);
    }
  }, [safeFetchCommunity]);

  const fetchMessages = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams({
        category: filterCat,
        search: searchTerm,
      });

      if (filterType === "image_only") params.append("hasImage", "true");
      if (filterType === "ai_only") params.append("isAi", "true");
      if (filterType === "user_only") params.append("isAi", "false");
      if (filterPenalty !== "all") params.append("penaltyStatus", filterPenalty);

      const data = await safeFetchCommunity(`/messages?${params.toString()}`);
      if (data.success) {
        setMessages(data.messages || []);
        if (data.stats) setStats(data.stats);
      }
    } catch (e) {
      console.error("Lỗi tải tin nhắn:", e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [filterCat, searchTerm, filterType, filterPenalty, safeFetchCommunity]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchMessages();
      setSelectedIds([]);
      setCurrentPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [filterCat, filterType, filterPenalty, searchTerm, fetchMessages]);

  // Tự động đồng bộ mỗi 10 giây khi bật Live Sync
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchMessages(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchMessages]);

  const handleDelete = (...args) => runBusy("handleDelete", () => handleDeleteImpl(...args));


  const handleDeleteImpl = async (msgId) => {
    if (!window.confirm("Xác nhận xóa vĩnh viễn tin nhắn này khỏi phòng thảo luận?")) return;
    try {
      const data = await safeFetchCommunity(`/messages/${msgId}`, { method: "DELETE" });
      if (data.success) {
        setMessages((prev) => prev.filter((m) => m.id !== msgId));
        setSelectedIds((prev) => prev.filter((id) => id !== msgId));
        setStats((prev) => ({ ...prev, total: Math.max(0, (prev.total || 1) - 1) }));
      } else {
        showToast(data.message);
      }
    } catch (e) {
      showToast("Lỗi khi xóa tin nhắn");
    }
  };

  const handleOpenPenalty = (msg) => {
    const defaultAction = msg.is_currently_locked ? "unlock" : "lock_1h";
    setPenaltyModal({
      isOpen: true,
      targetMessage: msg,
      actionType: defaultAction,
      reason: REASON_TEMPLATES[0],
      customReason: "",
      alsoDeleteMessage: !msg.is_currently_locked,
      isSubmitting: false,
    });
  };

  const handleQuickUnlock = (...args) => runBusy("handleQuickUnlock", () => handleQuickUnlockImpl(...args));


  const handleQuickUnlockImpl = async (userId, userName) => {
    if (!window.confirm(`MỞ KHÓA & GỠ CẢNH BÁO cho sinh viên: ${userName}?`)) return;
    try {
      const data = await safeFetchCommunity(`/user/unlock`, {
        method: "POST",
        body: JSON.stringify({ userId, userName, reason: "Admin gỡ phạt mở khóa nhanh" }),
      });
      if (data.success) {
        fetchMessages(true);
      } else {
        showToast("Lỗi: " + data.message);
      }
    } catch (e) {
      showToast("Lỗi mở khóa: " + e.message);
    }
  };

  const handleConfirmPenalty = (e, ...rest) => {
    e?.preventDefault?.(); // luôn chặn reload trang, kể cả khi lần submit này bị bỏ qua vì đang xử lý
    return runBusy("handleConfirmPenalty", () => handleConfirmPenaltyImpl(e, ...rest));
  };


  const handleConfirmPenaltyImpl = async (e) => {
    e.preventDefault();
    const { targetMessage, actionType, reason, customReason, alsoDeleteMessage } = penaltyModal;
    if (!targetMessage) return;

    const finalReason = customReason.trim() ? customReason.trim() : reason;
    const userId = targetMessage.user_id;
    const userName = targetMessage.user_name;
    const deleteMessageId = alsoDeleteMessage && actionType !== "unlock" ? targetMessage.id : null;

    setPenaltyModal((prev) => ({ ...prev, isSubmitting: true }));

    try {
      if (actionType === "unlock") {
        const data = await safeFetchCommunity(`/user/unlock`, {
          method: "POST",
          body: JSON.stringify({ userId, userName, reason: finalReason || "Admin gỡ phạt" }),
        });
        if (data.success) {
          setPenaltyModal((prev) => ({ ...prev, isOpen: false }));
          fetchMessages(true);
        } else {
          showToast("Lỗi: " + data.message);
        }
      } else if (actionType === "warn") {
        const data = await safeFetchCommunity(`/user/warn`, {
          method: "POST",
          body: JSON.stringify({ userId, userName, reason: finalReason, deleteMessageId }),
        });
        if (data.success) {
          setPenaltyModal((prev) => ({ ...prev, isOpen: false }));
          fetchMessages(true);
        } else {
          showToast("Lỗi: " + data.message);
        }
      } else {
        const durationMap = {
          lock_1h: "1h",
          lock_24h: "24h",
          lock_permanent: "permanent",
        };
        const duration = durationMap[actionType];

        const data = await safeFetchCommunity(`/user/lock`, {
          method: "POST",
          body: JSON.stringify({ userId, userName, duration, reason: finalReason, deleteMessageId }),
        });
        if (data.success) {
          setPenaltyModal((prev) => ({ ...prev, isOpen: false }));
          fetchMessages(true);
        } else {
          showToast("Lỗi: " + data.message);
        }
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ: " + err.message);
    } finally {
      setPenaltyModal((prev) => ({ ...prev, isSubmitting: false }));
    }
  };

  const totalPages = Math.ceil(messages.length / itemsPerPage) || 1;
  const currentItems = messages.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const toggleSelectAllCurrentPage = () => {
    const currentItemIds = currentItems.map((m) => m.id);
    const allSelected = currentItemIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds(selectedIds.filter((id) => !currentItemIds.includes(id)));
    } else {
      setSelectedIds([...new Set([...selectedIds, ...currentItemIds])]);
    }
  };

  const toggleSelectOne = (id) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Xác nhận xóa vĩnh viễn ${selectedIds.length} tin nhắn đã chọn?`)) return;

    setIsDeletingBulk(true);
    try {
      const data = await safeFetchCommunity(`/messages/bulk-delete`, {
        method: "POST",
        body: JSON.stringify({ ids: selectedIds }),
      });
      if (data.success) {
        setSelectedIds([]);
        fetchMessages();
      }
    } catch (err) {
      showToast("Lỗi máy chủ khi xóa hàng loạt");
    } finally {
      setIsDeletingBulk(false);
    }
  };

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
    <div className="d-flex flex-column gap-3 w-100 pb-5" style={{ color: "#1e293b" }}>
      <div className="panel">
        <div className="bar mb-3">
          <div className="pills" role="group" aria-label="Lọc theo tình trạng tài khoản">
            {[
              ["all", `Tất cả (${stats.total || 0})`],
              ["warned", `Bị cảnh báo (${stats.total_warned || 0})`],
              ["locked", `Đang khóa (${stats.total_locked || 0})`],
            ].map(([value, label]) => (
              <button key={value} type="button" className="pill" aria-pressed={filterPenalty === value} onClick={() => setFilterPenalty(value)}>{label}</button>
            ))}
          </div>
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Tìm tin nhắn, tên, MSSV" />
          <MoreFilters
            count={(filterCat !== "all") + (filterType !== "all")}
            onReset={() => { setFilterCat("all"); setFilterType("all"); }}
          >
            <FilterSelect label="Phòng thảo luận" value={filterCat} onChange={setFilterCat}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </FilterSelect>
            <FilterSelect label="Loại tin" value={filterType} onChange={setFilterType}>
              <option value="all">Tất cả</option>
              <option value="image_only">Có ảnh ({stats.with_image || 0})</option>
              <option value="user_only">Của sinh viên</option>
              <option value="ai_only">Của AI</option>
            </FilterSelect>
          </MoreFilters>
        </div>

        <div className="bar mb-2">
          <span className="cell-sub grow">{messages.length} tin nhắn</span>
          {selectedIds.length > 0 && (
            <button type="button" disabled={isDeletingBulk} onClick={handleBulkDelete} className="btn btn-sm btn-danger rounded-pill px-3 fw-bold d-inline-flex align-items-center gap-1.5">
              <i className="bi bi-trash3" aria-hidden="true"></i>
              {isDeletingBulk ? "Đang xóa..." : `Xóa ${selectedIds.length} tin đã chọn`}
            </button>
          )}
          <div className="form-check form-switch mb-0">
            <input id="community-auto" className="form-check-input cursor-pointer" type="checkbox" role="switch" checked={autoRefresh} onChange={() => setAutoRefresh(!autoRefresh)} />
            <label htmlFor="community-auto" className="form-check-label" style={{ fontSize: "13px" }}>Tự cập nhật</label>
          </div>
          <button type="button" onClick={() => fetchMessages()} disabled={loading} className="btn btn-sm btn-light border rounded-pill px-3 d-inline-flex align-items-center gap-1.5">
            <i className="bi bi-arrow-clockwise" aria-hidden="true"></i>Làm mới
          </button>
        </div>

        <div className="table-responsive">
          <table className="table table-hover table-cards align-middle mb-0">
            <thead className="table-light text-secondary border-bottom">
              <tr>
                <th style={{ width: "36px" }}>
                  <input
                    type="checkbox"
                    className="form-check-input cursor-pointer shadow-none m-0"
                    aria-label="Chọn mọi tin ở trang này"
                    checked={currentItems.length > 0 && currentItems.every((m) => selectedIds.includes(m.id))}
                    onChange={toggleSelectAllCurrentPage}
                  />
                </th>
                <th>Tin nhắn</th>
                <th>Người gửi</th>
                <th>Tình trạng</th>
                <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" className="text-center py-5 text-muted">
                    <span className="spinner-border spinner-border-sm me-2 text-primary"></span>
                    Đang tải dữ liệu thảo luận...
                  </td>
                </tr>
              ) : messages.length === 0 ? (
                <tr>
                  <td colSpan="5" className="text-center py-5 text-muted">
                    <i className="bi bi-chat-square-dots fs-2 d-block text-secondary opacity-50 mb-1"></i>
                    Không có tin nhắn nào khớp với tiêu chí lọc hiện tại.
                  </td>
                </tr>
              ) : (
                currentItems.map((m) => {
                  const isChecked = selectedIds.includes(m.id);
                  const catInfo = categories.find((c) => c.id === m.category || c.id === (m.category || "").toLowerCase()) || {
                    label: m.category ? m.category.toUpperCase() : "Chung",
                  };

                  const warningCount = Number(m.warning_count || 0);
                  const isLocked = Boolean(m.is_currently_locked);

                  return (
                    <tr
                      key={m.id}
                      className={isChecked ? "table-active" : ""}
                    >
                      <td className="td-check">
                        <input
                          type="checkbox"
                          aria-label={`Chọn tin của ${m.user_name}`}
                          className="form-check-input cursor-pointer shadow-none m-0"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(m.id)}
                        />
                      </td>

                      <td className="td-main">
                        {m.is_recalled ? (
                          <span className="fst-italic text-secondary">{m.content}</span>
                        ) : (
                          <span style={{ whiteSpace: "pre-line" }}>
                            {(m.content || "").length > 160 ? `${m.content.slice(0, 160).trimEnd()}… ` : m.content || <i className="text-secondary">Chỉ có ảnh</i>}
                          </span>
                        )}
                        {((m.content || "").length > 160 || m.image_url) && (
                          <div className="d-flex align-items-center gap-2 mt-1">
                            {m.image_url && (
                              <button type="button" className="btn p-0 border-0" onClick={() => setPreviewImg(m.image_url)} aria-label="Phóng to ảnh">
                                <img src={m.image_url} alt="Ảnh đính kèm" className="rounded-2 border" style={{ width: "48px", height: "48px", objectFit: "cover" }} />
                              </button>
                            )}
                            {(m.content || "").length > 160 && (
                              <button type="button" className="btn btn-sm btn-link p-0 text-decoration-none" onClick={() => setViewingMsgDetail(m)}>Xem hết</button>
                            )}
                          </div>
                        )}
                        <span className="cell-sub">{catInfo.id === "all" ? "Phòng chung" : catInfo.label}, {m.createdAt || m.time || "vừa gửi"}</span>
                      </td>

                      <td className="td-full">
                        <span className="fw-semibold">{m.user_name}</span>
                        {m.is_ai && <span className="badge bg-primary-subtle text-primary-emphasis ms-2">AI</span>}
                        {!m.is_ai && (
                          <span className="cell-sub">{[m.student_code || `Tài khoản ${m.user_id || ""}`, m.class_name].filter(Boolean).join(", ")}</span>
                        )}
                      </td>

                      <td className={isLocked || warningCount > 0 ? "" : "td-empty"}>
                        {isLocked ? (
                          <>
                            <span className="badge rounded-pill bg-danger">Đang khóa</span>
                            <span className="cell-sub">{m.lock_until_formatted ? `Đến ${m.lock_until_formatted}` : "Vĩnh viễn"}</span>
                          </>
                        ) : warningCount > 0 ? (
                          <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis">Cảnh báo {warningCount} lần</span>
                        ) : (
                          <span className="text-secondary">Bình thường</span>
                        )}
                      </td>

                      {/* Thao tác */}
                      <td className="td-act">
                        <div className="d-inline-flex align-items-center gap-1">
                          {!m.is_ai && (
                            <>
                              {isLocked ? (
                                <button
                                  type="button"
                                  onClick={() => handleQuickUnlock(m.user_id, m.user_name)} disabled={isBusy("handleQuickUnlock")}
                                  className="btn btn-sm btn-success rounded-circle p-0 d-inline-flex align-items-center justify-content-center shadow-none"
                                  style={{ width: "28px", height: "28px" }}
                                  title="Mở khóa tài khoản"
                                  aria-label={`Mở khóa tài khoản ${m.user_name}`}
                                >
                                  <i className="bi bi-unlock-fill" style={{ fontSize: "12px" }}></i>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPenalty(m)}
                                  className="btn btn-sm btn-light border rounded-circle p-0 d-inline-flex align-items-center justify-content-center shadow-none"
                                  style={{ width: "28px", height: "28px", borderColor: "#fde68a", backgroundColor: "#fffbeb" }}
                                  title="Cảnh báo hoặc khóa tài khoản"
                                  aria-label={`Cảnh báo hoặc khóa ${m.user_name}`}
                                >
                                  <i className="bi bi-shield-exclamation" style={{ fontSize: "12px", color: "#d97706" }}></i>
                                </button>
                              )}
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDelete(m.id)} disabled={isBusy("handleDelete")}
                            className="btn btn-sm btn-light border rounded-circle p-0 d-inline-flex align-items-center justify-content-center shadow-none"
                            style={{ width: "28px", height: "28px", borderColor: "#fecaca", backgroundColor: "#fef2f2" }}
                            title="Xóa tin nhắn"
                            aria-label={`Xóa tin nhắn của ${m.user_name}`}
                          >
                            <i className="bi bi-trash3-fill" style={{ fontSize: "12px", color: "#dc2626" }}></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 4. PHÂN TRANG */}
        {!loading && messages.length > 0 && (
          <div className="d-flex flex-wrap justify-content-between align-items-center px-3.5 py-2.5 border-top bg-white gap-2">
            <div className="d-flex align-items-center gap-2 small text-muted" style={{ fontSize: "12px" }}>
              <span>Hiển thị</span>
              <select
                className="form-select form-select-sm py-0.5 rounded-2 fw-semibold text-center shadow-none"
                style={{ width: "62px", fontSize: "12px" }}
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
              </select>
              <span>trên tổng số <b>{messages.length}</b> tin nhắn</span>
            </div>

            <div className="d-flex align-items-center gap-1 ms-auto">
              <button
                className="btn btn-sm btn-light border px-2 py-0.5 rounded-2 shadow-none"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(1)}
              >
                <i className="bi bi-chevron-double-left" style={{ fontSize: "12px" }}></i>
              </button>
              <button
                className="btn btn-sm btn-light border px-2 py-0.5 rounded-2 shadow-none"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              >
                <i className="bi bi-chevron-left" style={{ fontSize: "12px" }}></i>
              </button>

              <span className="small fw-bold px-2.5 text-secondary" style={{ fontSize: "12px" }}>
                Trang {currentPage} / {totalPages}
              </span>

              <button
                className="btn btn-sm btn-light border px-2 py-0.5 rounded-2 shadow-none"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
              >
                <i className="bi bi-chevron-right" style={{ fontSize: "12px" }}></i>
              </button>
              <button
                className="btn btn-sm btn-light border px-2 py-0.5 rounded-2 shadow-none"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(totalPages)}
              >
                <i className="bi bi-chevron-double-right" style={{ fontSize: "12px" }}></i>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. MODAL XỬ PHẠT & MỞ KHÓA */}
      {penaltyModal.isOpen && penaltyModal.targetMessage && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.6)", zIndex: 1100 }}
          onClick={() => setPenaltyModal((prev) => ({ ...prev, isOpen: false }))}
        >
          <div
            className="card border-0 rounded-4 shadow-lg bg-white overflow-hidden"
            style={{ width: "100%", maxWidth: "520px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-white border-bottom d-flex align-items-center justify-content-between">
              <div className="d-flex align-items-center gap-2.5">
                <span
                  className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{
                    width: "34px",
                    height: "34px",
                    backgroundColor: penaltyModal.targetMessage.is_currently_locked ? "#ecfdf5" : "#fef2f2",
                    color: penaltyModal.targetMessage.is_currently_locked ? "#059669" : "#dc2626",
                  }}
                >
                  <i className={`bi ${penaltyModal.targetMessage.is_currently_locked ? "bi-unlock-fill" : "bi-shield-exclamation"}`}></i>
                </span>
                <h6 className="fw-bold text-dark mb-0 fs-6">
                  {penaltyModal.targetMessage.is_currently_locked
                    ? "Mở khóa tài khoản"
                    : "Xử lý vi phạm"}
                </h6>
              </div>
              <button
                type="button"
                onClick={() => setPenaltyModal((prev) => ({ ...prev, isOpen: false }))}
                className="btn-close shadow-none"
              ></button>
            </div>

            <form onSubmit={handleConfirmPenalty} className="p-4 d-flex flex-column gap-3">
              {/* Thông tin sinh viên */}
              <div className="p-3 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                <div>
                  <span className="fw-bold text-dark d-block" style={{ fontSize: "14px" }}>
                    {penaltyModal.targetMessage.user_name}
                  </span>
                  <small className="text-secondary font-monospace">
                    {penaltyModal.targetMessage.student_code || `User ID: #${penaltyModal.targetMessage.user_id}`}
                    {penaltyModal.targetMessage.class_name ? `, lớp ${penaltyModal.targetMessage.class_name}` : ""}
                  </small>
                  {(penaltyModal.targetMessage.lock_reason || penaltyModal.targetMessage.warning_reason) && (
                    <span className="cell-sub">Lý do trước đó: {penaltyModal.targetMessage.lock_reason || penaltyModal.targetMessage.warning_reason}</span>
                  )}
                </div>
                <div className="text-end">
                  {penaltyModal.targetMessage.is_currently_locked ? (
                    <span className="badge bg-danger text-white">Đang bị khóa</span>
                  ) : Number(penaltyModal.targetMessage.warning_count || 0) > 0 ? (
                    <span className="badge bg-warning text-dark">{penaltyModal.targetMessage.warning_count} lần cảnh báo</span>
                  ) : (
                    <span className="badge bg-secondary-subtle text-secondary">Chưa vi phạm</span>
                  )}
                </div>
              </div>

              {/* Nội dung tin nhắn */}
              <div>
                <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>
                  Tin nhắn
                </label>
                <div className="p-2.5 rounded-3 border bg-white text-secondary fst-italic" style={{ fontSize: "13px", maxHeight: "80px", overflowY: "auto" }}>
                  "{penaltyModal.targetMessage.content || "[Hình ảnh đính kèm]"}"
                </div>
              </div>

              {/* Chọn mức xử lý */}
              <div>
                <label className="form-label text-secondary fw-bold mb-1.5" style={{ fontSize: "12px" }}>
                  Hình thức xử lý *
                </label>
                <div className="row g-2">
                  {[
                    { id: "warn", label: "Cảnh báo", desc: "Hiện lời nhắc cho sinh viên" },
                    { id: "lock_1h", label: "Khóa 1 giờ", desc: "Không nhắn tin trong 60 phút" },
                    { id: "lock_24h", label: "Khóa 24 giờ", desc: "Không nhắn tin trong 1 ngày" },
                    { id: "lock_permanent", label: "Khóa vĩnh viễn", desc: "Không nhắn tin nữa" },
                  ].map((act) => (
                    <div key={act.id} className="col-6">
                      <div
                        onClick={() => setPenaltyModal((prev) => ({ ...prev, actionType: act.id }))}
                        className={`p-2.5 rounded-3 border cursor-pointer h-100 d-flex align-items-center gap-2 ${
                          penaltyModal.actionType === act.id ? "border-primary bg-primary-subtle" : "bg-white"
                        }`}
                        style={{ cursor: "pointer" }}
                      >
                        <input
                          type="radio"
                          checked={penaltyModal.actionType === act.id}
                          onChange={() => {}}
                          className="form-check-input m-0"
                        />
                        <div>
                          <b className="d-block text-dark" style={{ fontSize: "12px" }}>{act.label}</b>
                          <small className="text-secondary" style={{ fontSize: "12px" }}>{act.desc}</small>
                        </div>
                      </div>
                    </div>
                  ))}
                  {penaltyModal.targetMessage.is_currently_locked && (
                    <div className="col-12">
                      <div
                        onClick={() => setPenaltyModal((prev) => ({ ...prev, actionType: "unlock" }))}
                        className={`p-2.5 rounded-3 border cursor-pointer d-flex align-items-center gap-2 ${
                          penaltyModal.actionType === "unlock" ? "border-success bg-success-subtle" : "bg-white"
                        }`}
                        style={{ cursor: "pointer" }}
                      >
                        <input
                          type="radio"
                          checked={penaltyModal.actionType === "unlock"}
                          onChange={() => {}}
                          className="form-check-input m-0"
                        />
                        <div>
                          <b className="d-block text-success" style={{ fontSize: "13px" }}>Mở khóa tài khoản</b>
                          <small className="text-secondary" style={{ fontSize: "12px" }}>Cho nhắn tin lại và xóa số lần cảnh báo</small>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Lý do */}
              <div>
                <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>
                  Lý do *
                </label>
                <select
                  value={penaltyModal.reason}
                  onChange={(e) => setPenaltyModal((prev) => ({ ...prev, reason: e.target.value }))}
                  className="form-select form-select-sm fw-semibold rounded-3 bg-light shadow-none mb-2"
                  style={{ fontSize: "12px" }}
                >
                  {penaltyModal.actionType === "unlock" ? (
                    <option value="Admin xem xét gỡ phạt khôi phục quyền cho sinh viên">
                      Admin xem xét gỡ phạt khôi phục quyền cho sinh viên
                    </option>
                  ) : (
                    REASON_TEMPLATES.map((tmpl, idx) => (
                      <option key={idx} value={tmpl}>{tmpl}</option>
                    ))
                  )}
                </select>
                <input
                  type="text"
                  value={penaltyModal.customReason}
                  onChange={(e) => setPenaltyModal((prev) => ({ ...prev, customReason: e.target.value }))}
                  placeholder="Lý do khác (nếu có)"
                  className="form-control form-control-sm rounded-3 shadow-none"
                  style={{ fontSize: "12px" }}
                />
              </div>

              {/* Checkbox xóa luôn tin nhắn vi phạm */}
              {penaltyModal.actionType !== "unlock" && (
                <div className="form-check">
                  <input
                    type="checkbox"
                    id="alsoDeleteMsgCheck"
                    className="form-check-input cursor-pointer"
                    checked={penaltyModal.alsoDeleteMessage}
                    onChange={(e) => setPenaltyModal((prev) => ({ ...prev, alsoDeleteMessage: e.target.checked }))}
                  />
                  <label htmlFor="alsoDeleteMsgCheck" className="form-check-label small fw-semibold text-danger cursor-pointer">
                    Xóa luôn tin nhắn này
                  </label>
                </div>
              )}

              <div className="d-flex justify-content-end gap-2 pt-2 border-top">
                <button
                  type="button"
                  onClick={() => setPenaltyModal((prev) => ({ ...prev, isOpen: false }))}
                  className="btn btn-sm btn-light rounded-pill px-3.5 py-1.5 fw-semibold border"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={penaltyModal.isSubmitting}
                  className={`btn btn-sm rounded-pill px-4 py-1.5 fw-bold text-white border-0 ${
                    penaltyModal.actionType === "unlock" ? "btn-success" : penaltyModal.actionType === "warn" ? "btn-warning text-dark" : "btn-danger"
                  }`}
                >
                  {penaltyModal.isSubmitting ? "Đang xử lý..." : "Xác nhận"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL XEM CHI TIẾT TIN NHẮN DÀI */}
      {viewingMsgDetail && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.6)", zIndex: 1150 }}
          onClick={() => setViewingMsgDetail(null)}
        >
          <div
            className="card border-0 rounded-4 shadow-lg bg-white p-4"
            style={{ width: "100%", maxWidth: "480px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex justify-content-between align-items-center pb-2 mb-3 border-bottom">
              <div>
                <h6 className="fw-bold text-dark mb-0">{viewingMsgDetail.user_name}</h6>
                <small className="text-muted font-monospace">{viewingMsgDetail.createdAt}</small>
              </div>
              <button type="button" onClick={() => setViewingMsgDetail(null)} className="btn-close"></button>
            </div>
            <p className="text-dark mb-3" style={{ whiteSpace: "pre-wrap", fontSize: "14px", maxHeight: "320px", overflowY: "auto" }}>
              {viewingMsgDetail.content}
            </p>
            {viewingMsgDetail.image_url && (
              <img
                src={viewingMsgDetail.image_url}
                alt="Đính kèm"
                className="img-fluid rounded-3 border mb-3"
                style={{ maxHeight: "220px", objectFit: "contain" }}
              />
            )}
            <div className="d-flex justify-content-end gap-2">
              {!viewingMsgDetail.is_ai && (
                <button
                  type="button"
                  onClick={() => {
                    const msg = viewingMsgDetail;
                    setViewingMsgDetail(null);
                    handleOpenPenalty(msg);
                  }}
                  className="btn btn-sm btn-warning rounded-pill px-3 fw-bold"
                >
                  Xử lý vi phạm
                </button>
              )}
              <button type="button" onClick={() => setViewingMsgDetail(null)} className="btn btn-sm btn-secondary rounded-pill px-3">
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL PHÓNG TO ẢNH */}
      {previewImg && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.82)", zIndex: 1200 }}
          onClick={() => setPreviewImg(null)}
        >
          <div className="position-relative bg-white rounded-4 p-2 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              className="btn btn-sm btn-dark rounded-circle position-absolute top-0 end-0 m-2"
              style={{ width: "30px", height: "30px" }}
            >
              <i className="bi bi-x-lg"></i>
            </button>
            <img src={previewImg} alt="Preview" className="rounded-3 img-fluid d-block" style={{ maxHeight: "82vh", objectFit: "contain" }} />
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default ManageCommunity;