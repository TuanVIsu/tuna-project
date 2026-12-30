// src/admin/AdminDashboard.jsx
import { useState, useEffect } from "react";
import { useBusy } from "./useBusy";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

// Tên thao tác trong nhật ký, viết cho người đọc; mã lạ thì giữ nguyên
const ACTION_LABELS = {
  GATEWAY_AI_TOGGLE: "Bật/tắt AI",
  "CẢNH BÁO VI PHẠM": "Cảnh báo vi phạm",
  "KHÓA TÀI KHOẢN": "Khóa tài khoản",
  "MỞ KHÓA TÀI KHOẢN": "Mở khóa tài khoản",
  APPROVE_USER: "Duyệt sinh viên",
  REJECT_USER: "Từ chối sinh viên",
  LOCK_CHAT: "Khóa thảo luận",
  RECALL_MESSAGE: "Thu hồi tin nhắn",
  CREATE_LIBRARY: "Đăng học liệu",
  DELETE_SCHEDULE: "Xóa lịch học",
};
const actionLabel = (action) => ACTION_LABELS[action] || action || "Thao tác";

export const AdminDashboard = ({ onNavigate, currentAdmin }) => {
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [loading, setLoading] = useState(false);
  const [togglingAi, setTogglingAi] = useState(false);
  const [actionAlert, setActionAlert] = useState("");

  const isSuperAdmin = currentAdmin?.role === "super_admin";

  const [stats, setStats] = useState({
    totalDocs: 0,
    totalVideos: 0,
    totalSchedules: 0,
    totalUsers: 0,
    totalMessages: 0,
    pendingStudents: 0,
    pendingStaff: 0,
  });

  const [aiData, setAiData] = useState({
    dailyTokens: 0,
    dailyCost: 0,
    totalRequests: 0,
    tokenLimit: 15000,
    enabled: true,
    cacheHours: 24,
    modelName: "Gemini 1.5 Flash",
  });

  const [auditLogs, setAuditLogs] = useState([]);

  const getHeaders = () => {
    const token = localStorage.getItem("admin_token") || localStorage.getItem("token") || "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/admin/stats`, { headers: getHeaders() });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          const d = json.data;
          setStats({
            totalDocs: d.totalDocs || 0,
            totalVideos: d.totalVideos || 0,
            totalSchedules: d.totalSchedules || 0,
            totalUsers: d.totalStudents || 0,
            totalMessages: d.totalMessages || 0,
            pendingStudents: d.pendingStudents || 0,
            pendingStaff: d.pendingStaff || 0,
          });

          if (d.ai) setAiData(d.ai);
          if (d.auditLogs) setAuditLogs(d.auditLogs);
        }
      }
    } catch (e) {
      console.error("Lỗi đồng bộ Dashboard từ backend:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // Bật / tắt AI: Chặn ngay nếu không phải Super Admin
  const handleToggleAi = (...args) => runBusy("handleToggleAi", () => handleToggleAiImpl(...args));

  const handleToggleAiImpl = async () => {
    if (!isSuperAdmin) {
      setActionAlert("Bạn không có quyền thay đổi trạng thái Gemini AI Gateway. Quyền này chỉ dành cho Super Admin!");
      return;
    }

    const targetStatus = !aiData.enabled;
    setTogglingAi(true);
    try {
      const res = await fetch(`${API_BASE}/admin/toggle-ai`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ enabled: targetStatus }),
      });
      if (res.ok) {
        setAiData((prev) => ({ ...prev, enabled: targetStatus }));
        fetchDashboardData();
      }
    } catch (e) {
      console.error("Lỗi bật/tắt AI:", e);
    } finally {
      setTogglingAi(false);
    }
  };

  const totalPending = isSuperAdmin
    ? stats.pendingStudents + stats.pendingStaff
    : stats.pendingStudents;

  // Thẻ chỉ số: Cả Giảng viên và Admin đều bấm xem & chuyển tab bình thường
  const statCards = [
    {
      label: "Sinh viên",
      value: stats.totalUsers,
      icon: "bi-people-fill",
      color: "#059669",
      bgLight: "#ecfdf5",
      borderHover: "#10b981",
      action: "users",
    },
    {
      label: "Lịch học, lịch thi",
      value: stats.totalSchedules,
      icon: "bi-calendar3-range-fill",
      color: "#4f46e5",
      bgLight: "#eef2ff",
      borderHover: "#6366f1",
      action: "schedules",
    },
    {
      label: "Tài liệu",
      value: stats.totalDocs,
      icon: "bi-file-earmark-pdf-fill",
      color: "#dc2626",
      bgLight: "#fef2f2",
      borderHover: "#ef4444",
      action: "library",
    },
    {
      label: "Video bài giảng",
      value: stats.totalVideos,
      icon: "bi-play-circle-fill",
      color: "#2563eb",
      bgLight: "#eff6ff",
      borderHover: "#3b82f6",
      action: "library",
    },
    {
      label: "Tin thảo luận",
      value: stats.totalMessages,
      icon: "bi-chat-dots-fill",
      color: "#0891b2",
      bgLight: "#ecfeff",
      borderHover: "#06b6d4",
      action: "community",
    },
  ];

  return (
    <div className="w-100 pb-4" style={{ color: "#1e293b" }}>
      <div className="d-flex flex-column gap-4 mx-auto" style={{ maxWidth: "1200px" }}>
        
        {/* CẢNH BÁO KHI BỊ CHẶN HÀNH ĐỘNG TRỰC TIẾP TẠI CHỖ */}
        {actionAlert && (
          <div
            className="rounded-4 p-3 border d-flex align-items-center justify-content-between gap-3 shadow-sm"
            style={{ backgroundColor: "#fff1f2", borderColor: "#fecdd3", color: "#9f1239" }}
          >
            <div className="d-flex align-items-center gap-2.5">
              <i className="bi bi-exclamation-triangle-fill fs-5 text-danger"></i>
              <span style={{ fontSize: "13px", fontWeight: "600" }}>{actionAlert}</span>
            </div>
            <button
              onClick={() => setActionAlert("")}
              className="btn btn-sm btn-link p-0 text-danger border-0 cursor-pointer"
            >
              <i className="bi bi-x-lg"></i>
            </button>
          </div>
        )}

        {/* 2. Banner Thông Báo Khi Có Yêu Cầu Chờ Duyệt */}
        {totalPending > 0 && (
          <div
            className="rounded-4 p-3.5 border d-flex align-items-center justify-content-between flex-wrap gap-3 shadow-xs"
            style={{
              backgroundColor: "#fffbeb",
              borderColor: "#fde68a",
              boxShadow: "0 4px 12px rgba(245, 158, 11, 0.08)",
            }}
          >
            <div className="d-flex align-items-center gap-3">
              <span
                className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: "42px", height: "42px", backgroundColor: "#fef3c7", color: "#b45309" }}
              >
                <i className="bi bi-bell-fill fs-5"></i>
              </span>
              <div className="fw-bold text-slate-900" style={{ fontSize: "15px" }}>Có {totalPending} yêu cầu chờ duyệt</div>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-2">
              {stats.pendingStudents > 0 && (
                <button
                  onClick={() => onNavigate && onNavigate("users")}
                  className="btn btn-warning text-white fw-bold px-3.5 py-2 rounded-pill border-0 shadow-xs cursor-pointer"
                  style={{ fontSize: "13px", backgroundColor: "#b45309" }}
                >
                  Duyệt sinh viên ({stats.pendingStudents})
                </button>
              )}
              {stats.pendingStaff > 0 && isSuperAdmin && (
                <button
                  onClick={() => onNavigate && onNavigate("staff")}
                  className="btn btn-outline-secondary fw-bold px-3.5 py-2 rounded-pill bg-white shadow-xs"
                  style={{ fontSize: "13px" }}
                >
                  Duyệt tài khoản ({stats.pendingStaff})
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3. LƯỚI 6 THẺ CHỈ SỐ */}
        <div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "12px",
            }}
          >
            {statCards.map((c, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => onNavigate && onNavigate(c.action)}
                className="rounded-4 bg-white border position-relative d-flex align-items-center justify-content-between cursor-pointer text-start"
                style={{
                  padding: "14px 16px",
                  borderColor: "#e2e8f0",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="pe-2">
                  <span className="text-secondary fw-semibold d-block mb-1" style={{ fontSize: "13px" }}>
                    {c.label}
                  </span>
                  <div className="fw-black text-slate-900" style={{ fontSize: "24px", lineHeight: "1.1" }}>
                    {loading ? "..." : c.value.toLocaleString()}
                  </div>
                </div>

                <div
                  className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{
                    width: "36px",
                    height: "36px",
                    backgroundColor: c.bgLight,
                    color: c.color,
                    fontSize: "18px",
                  }}
                >
                  <i className={`bi ${c.icon}`} aria-hidden="true"></i>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 6. BẢNG AUDIT LOGS: Hiển thị đúng Super Admin & Giảng viên */}
        <div
          className="bg-white rounded-4 border overflow-hidden"
          style={{ borderColor: "#f1f5f9", boxShadow: "0 4px 14px rgba(0,0,0,0.03)" }}
        >
          <div className="d-flex justify-content-between align-items-center px-3 py-3 border-bottom" style={{ borderColor: "#f1f5f9" }}>
            <div className="fw-black text-slate-900 d-flex align-items-center gap-2" style={{ fontSize: "15px" }}>
              <i className="bi bi-shield-check text-emerald-600 fs-5"></i>
              <span>Nhật ký thao tác</span>
            </div>
            <button type="button" onClick={fetchDashboardData} disabled={loading} className="btn btn-sm btn-light border rounded-pill px-3 d-inline-flex align-items-center gap-1.5">
              {loading ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : <i className="bi bi-arrow-clockwise" aria-hidden="true"></i>}
              <span>Làm mới</span>
            </button>
          </div>

          <div className="table-responsive px-3" style={{ maxHeight: "460px", overflowY: "auto" }}>
            <table className="table table-cards align-middle mb-0">
              <thead className="bg-slate-50 text-slate-500 border-bottom position-sticky top-0 z-1" style={{ borderColor: "#f1f5f9" }}>
                <tr>
                  <th>Việc đã làm</th>
                  <th>Người thực hiện</th>
                  <th className="text-end">Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length > 0 ? (
                  auditLogs.map((log, idx) => (
                    <tr key={idx}>
                      <td className="td-main td-full" style={{ paddingRight: 0 }}>
                        <span className="cell-title">{actionLabel(log.action)}</span>
                        <span className="cell-sub">
                          {[/^[a-z]+:\d+$/.test(log.target || "") ? "" : log.target, log.details].filter(Boolean).join(": ")}
                        </span>
                      </td>
                      <td>
                        {log.actor_name || "Quản trị viên"}
                        <span className="cell-sub">{log.actor_role === "super_admin" ? "Quản trị viên" : "Giảng viên"}</span>
                      </td>
                      <td className="text-end text-secondary">
                        {new Date(log.created_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}{" "}
                        {new Date(log.created_at).toLocaleDateString("vi-VN")}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="3" className="text-center py-5 text-muted">
                      Chưa có thao tác nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 5. MỨC DÙNG AI: thu gọn, bấm mới mở. Giảng viên chỉ xem, bật/tắt dành cho quản trị viên */}
        <details className="panel">
          <summary className="fw-bold cursor-pointer" style={{ fontSize: "15px" }}>
            AI hôm nay: {aiData.enabled ? "đang bật" : "đang tắt"}, {aiData.totalRequests.toLocaleString("vi-VN")} lượt dùng
          </summary>
          <div className="pt-3 d-flex flex-column gap-3">
            <div className="form-check form-switch mb-0">
              <input
                id="dash-ai-toggle"
                className={`form-check-input ${isSuperAdmin ? "cursor-pointer" : "cursor-not-allowed"}`}
                type="checkbox"
                role="switch"
                checked={aiData.enabled}
                disabled={togglingAi || !isSuperAdmin || isBusy("handleToggleAi")}
                onChange={handleToggleAi}
              />
              <label htmlFor="dash-ai-toggle" className="form-check-label" style={{ fontSize: "14px" }}>
                Cho sinh viên dùng AI{!isSuperAdmin && " (chỉ quản trị viên đổi được)"}
              </label>
            </div>
            <div style={{ fontSize: "14px" }}>
              Đã dùng <b>{aiData.dailyTokens.toLocaleString("vi-VN")}</b> token, chi phí khoảng <b>${aiData.dailyCost.toFixed(4)}</b>.
              {" "}Hạn mức mỗi sinh viên: <b>{aiData.tokenLimit.toLocaleString("vi-VN")}</b> token/ngày.
            </div>
          </div>
        </details>

      </div>
    </div>
  );
};

export default AdminDashboard;