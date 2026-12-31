// src/admin/AdminLayout.jsx
import { useState, useEffect, useRef } from "react";
import { AdminLogin } from "./AdminLogin";
import { ManageLibrary } from "./ManageLibrary";
import { ManageSchedules } from "./ManageSchedules";
import { ManageCurriculum } from "./ManageCurriculum";
import { ManageUsers } from "./ManageUsers";
import { ManageCommunity } from "./ManageCommunity";
import { ManageAI } from "./ManageAI";
import { AdminDashboard } from "./AdminDashboard";
import { ManageStaff } from "./ManageStaff";
import { ManageMajors } from "./ManageMajors";
import { ManageSchools } from "./ManageSchools";
import { ManageAuditLogs } from "./ManageAuditLogs";
import { ManageQuestionReview } from "./ManageQuestionReview";
import { ManageReports } from "./ManageReports";
import logoImg from "../assets/logo.png";
import "bootstrap-icons/font/bootstrap-icons.css";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

// [UI-NAV2] Màu riêng cho từng khu vực: c = màu chính (nền ô icon khi chọn), t = chữ đậm (tương phản ≥ 4.5:1 trên nền nhạt), b = nền nhạt
const TONES = {
  blue: { c: "#2563eb", t: "#1d4ed8", b: "#e3ecff" },
  violet: { c: "#7c3aed", t: "#6d28d9", b: "#efe7ff" },
  teal: { c: "#0d9488", t: "#0f766e", b: "#d9f5f0" },
  orange: { c: "#ea580c", t: "#c2410c", b: "#ffedd5" },
  green: { c: "#16a34a", t: "#15803d", b: "#dcfce7" },
  pink: { c: "#db2777", t: "#be185d", b: "#fce7f3" },
  slate: { c: "#475569", t: "#334155", b: "#e2e8f0" },
};
const toneStyle = (tone) => {
  const x = TONES[tone] || TONES.blue;
  return { "--c": x.c, "--ct": x.t, "--cb": x.b };
};

// [UI-NAV1] Trang con thuộc nhóm menu nào (để tự mở nhóm khi chuyển tới trang đó, kể cả từ chuông/thẻ Tổng quan)
const GROUP_OF = {
  majors: "g-training", curriculum: "g-training", schedules: "g-training",
  library: "g-content", questions: "g-content",
  staff: "g-system", audit: "g-system", ai: "g-system", schools: "g-system",
};

export const AdminLayout = ({ onExitAdmin }) => {
  const [currentAdmin, setCurrentAdmin] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // State thông báo chặn quyền truy cập trực tiếp
  const [accessDeniedMessage, setAccessDeniedMessage] = useState("");

  // Quản lý thông báo Staff & Sinh viên chờ duyệt
  const [staffPendingCount, setStaffPendingCount] = useState(0);
  const [studentPendingCount, setStudentPendingCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [dismissedNotiIds, setDismissedNotiIds] = useState(() => {
    try {
      const saved = localStorage.getItem("admin_dismissed_notis");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [showNotiDropdown, setShowNotiDropdown] = useState(false);
  const notiRef = useRef(null);

  // [PF1] Trường đang quản lý + quyền quản trị hệ thống (server quyết định, không đọc từ token)
  const [platformInfo, setPlatformInfo] = useState({ isPlatformAdmin: false, school: null });
  // [QR1] Số câu hỏi bị nghi sai đang chờ duyệt
  const [suspectCount, setSuspectCount] = useState(0);
  // [UI-NAV1] Nhóm menu đang mở
  const [openGroups, setOpenGroups] = useState([]);

  useEffect(() => {
    try {
      const savedProfile = localStorage.getItem("admin_profile");
      const savedToken = localStorage.getItem("admin_token");
      if (savedProfile && savedToken) {
        setCurrentAdmin(JSON.parse(savedProfile));
      }
    } catch (e) {}
  }, []);

  const fetchAllNotifications = async () => {
    const token = localStorage.getItem("admin_token");
    if (!token) return;

    try {
      const headers = { Authorization: `Bearer ${token}` };

      let staffNotis = [];
      let sPending = 0;
      // Chỉ Super Admin mới lấy thông báo về staff
      if (currentAdmin && currentAdmin.role === "super_admin") {
        try {
          const resStaff = await fetch(`${API_BASE}/admin/staff/notifications`, { headers });
          const dStaff = await resStaff.json();
          if (dStaff.success) {
            sPending = dStaff.totalPending || 0;
            staffNotis = (dStaff.notifications || []).map((n) => ({
              ...n,
              id: n.id || `staff_${n.userId || Date.now()}`,
              category: "staff",
              targetTab: "staff",
              time: n.time || "Vừa xong",
            }));
          }
        } catch (e) {}
      }

      let studentNotis = [];
      let uPending = 0;
      try {
        const resUser = await fetch(`${API_BASE}/admin/users/pending`, { headers });
        const dUser = await resUser.json();
        if (dUser.success && Array.isArray(dUser.data)) {
          uPending = dUser.data.length;
          studentNotis = dUser.data.slice(0, 10).map((u) => ({
            id: u.profileRequest ? `profile_${u.id}_${u.profileRequest.at}` : `student_${u.id}`, // [HS1] mỗi lần xin sửa là một tin mới
            type: "student",
            category: "user",
            title: `Sinh viên: ${u.name || "Chưa rõ"}`,
            desc: u.profileRequest ? "Xin sửa hồ sơ" : `Xin vào lớp ${u.className || "Chưa rõ"} (MSSV: ${u.studentCode || "Chưa có"})`,
            // server có thể trả ngày đã định dạng sẵn (dd/mm/yyyy), khi đó dùng luôn thay vì hiện "Invalid Date"
            time: u.profileRequest ? new Date(u.profileRequest.at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : Number.isNaN(Date.parse(u.createdAt)) ? u.createdAt || "Vừa gửi" : new Date(u.createdAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }),
            targetTab: "users",
          }));
        }
      } catch (e) {}
      // [GHEP1] Yêu cầu học vượt, học lại cũng nằm trong trang Sinh viên (tab Học ghép)
      try {
        const resCourse = await fetch(`${API_BASE}/courses/admin?status=pending`, { headers });
        const dCourse = await resCourse.json();
        if (dCourse.success && Array.isArray(dCourse.data)) {
          uPending += dCourse.data.length;
          studentNotis = [...studentNotis, ...dCourse.data.slice(0, 10).map((c) => ({
            id: `course_${c.id}`,
            type: "student",
            category: "user",
            title: `Môn học ghép: ${c.studentName || "Chưa rõ"}`,
            desc: `${c.subjectName}${c.className ? `, học cùng lớp ${c.className}` : " (đã học hoặc được miễn)"}`,
            time: c.createdAt,
            targetTab: "users",
          }))];
        }
      } catch { /* server cũ chưa có mục này */ }

      setStaffPendingCount(sPending);
      setStudentPendingCount(uPending);

      const allNotis = [...studentNotis, ...staffNotis];
      const activeNotis = allNotis.filter((n) => !dismissedNotiIds.includes(n.id));
      setNotifications(activeNotis);
    } catch (err) {
      console.error("Lỗi nạp thông báo:", err);
    }
  };

  useEffect(() => {
    if (currentAdmin) {
      fetchAllNotifications();
      const interval = setInterval(fetchAllNotifications, 15000);
      return () => clearInterval(interval);
    }
  }, [currentAdmin, dismissedNotiIds]);

  useEffect(() => {
    if (!currentAdmin) return undefined;
    let alive = true;
    const headers = { Authorization: `Bearer ${localStorage.getItem("admin_token")}` };
    fetch(`${API_BASE}/platform/me`, { headers })
      .then((r) => r.json())
      .then((d) => { if (alive && d.success) setPlatformInfo({ isPlatformAdmin: !!d.isPlatformAdmin, school: d.school || null }); })
      .catch(() => {});
    const loadSuspect = () =>
      fetch(`${API_BASE}/admin/questions?status=suspect`, { headers })
        .then((r) => r.json())
        .then((d) => { if (alive && d.success) setSuspectCount(d.counts?.suspect || 0); })
        .catch(() => {});
    loadSuspect();
    const t = setInterval(loadSuspect, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [currentAdmin]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notiRef.current && !notiRef.current.contains(e.target)) {
        setShowNotiDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDismissNoti = (e, notiId) => {
    e.stopPropagation();
    const updated = [...dismissedNotiIds, notiId];
    setDismissedNotiIds(updated);
    localStorage.setItem("admin_dismissed_notis", JSON.stringify(updated));
    setNotifications((prev) => prev.filter((n) => n.id !== notiId));
  };

  const handleDismissAll = (e) => {
    e.stopPropagation();
    const allIds = notifications.map((n) => n.id);
    const updated = [...new Set([...dismissedNotiIds, ...allIds])];
    setDismissedNotiIds(updated);
    localStorage.setItem("admin_dismissed_notis", JSON.stringify(updated));
    setNotifications([]);
  };

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    localStorage.removeItem("admin_profile");
    setPlatformInfo({ isPlatformAdmin: false, school: null });
    setCurrentAdmin(null);
  };

  // Hàm chuyển tab có chặn quyền trực tiếp (server vẫn kiểm quyền ở mọi API)
  const SUPER_ONLY = { staff: "Tài khoản quản trị", ai: "Cài đặt AI", audit: "Nhật ký quản trị" };
  const handleTabChange = (tabId) => {
    const isSuperAdmin = currentAdmin?.role === "super_admin";

    if (SUPER_ONLY[tabId] && !isSuperAdmin) {
      setAccessDeniedMessage(`Chỉ quản trị viên chính mới mở được mục ${SUPER_ONLY[tabId]}.`);
      return;
    }
    if (tabId === "schools" && !platformInfo.isPlatformAdmin) {
      setAccessDeniedMessage("Chỉ quản trị hệ thống mới mở được mục Trường & tên miền.");
      return;
    }

    setAccessDeniedMessage("");
    setActiveTab(tabId);
    const group = GROUP_OF[tabId];
    if (group) setOpenGroups((prev) => (prev.includes(group) ? prev : [...prev, group]));
    setSidebarOpen(false);
  };

  if (!currentAdmin) {
    return (
      <AdminLogin
        onLoginSuccess={(admin) => {
          setCurrentAdmin(admin);
          setActiveTab("dashboard");
        }}
        onBackToApp={onExitAdmin}
      />
    );
  }

  const totalNotiCount = notifications.length;

  // [UI-NAV1] Menu có nhóm. roles: vai trò được thấy; platform: chỉ quản trị hệ thống.
  const BOTH = ["super_admin", "teacher"];
  const SUPER = ["super_admin"];
  const menuTree = [
    { id: "dashboard", label: "Tổng quan", icon: "bi-grid-1x2", tone: "blue", roles: BOTH },
    {
      id: "g-training", label: "Đào tạo", icon: "bi-mortarboard", tone: "violet", roles: BOTH,
      children: [
        { id: "majors", label: "Ngành đào tạo", roles: BOTH },
        { id: "curriculum", label: "Khung chương trình", roles: BOTH },
        { id: "schedules", label: "Thời khóa biểu", roles: BOTH },
      ],
    },
    { id: "users", label: "Sinh viên", icon: "bi-people", tone: "teal", roles: BOTH, badge: studentPendingCount },
    { id: "reports", label: "Báo cáo học tập", icon: "bi-bar-chart-line", tone: "orange", roles: BOTH },
    {
      id: "g-content", label: "Học liệu & câu hỏi", icon: "bi-journal-text", tone: "green", roles: BOTH,
      children: [
        { id: "library", label: "Học liệu & đề thi", roles: BOTH },
        { id: "questions", label: "Câu hỏi cần duyệt", roles: BOTH, badge: suspectCount },
      ],
    },
    { id: "community", label: "Thảo luận", icon: "bi-chat-square-text", tone: "pink", roles: BOTH },
    {
      id: "g-system", label: "Hệ thống", icon: "bi-gear", tone: "slate", roles: SUPER,
      children: [
        { id: "staff", label: "Tài khoản quản trị", roles: SUPER, badge: staffPendingCount },
        { id: "audit", label: "Nhật ký quản trị", roles: SUPER },
        { id: "ai", label: "Cài đặt AI", roles: SUPER },
        { id: "schools", label: "Trường & tên miền", roles: SUPER, platform: true },
      ],
    },
  ];
  const canSee = (item) => item.roles.includes(currentAdmin.role) && (!item.platform || platformInfo.isPlatformAdmin);
  const visibleMenu = menuTree
    .filter(canSee)
    .map((item) => (item.children ? { ...item, children: item.children.filter(canSee).map((c) => ({ ...c, tone: item.tone, icon: item.icon })) } : item))
    .filter((item) => !item.children || item.children.length);
  const allMenuItems = visibleMenu.flatMap((item) => item.children || [item]);
  const groupBadge = (g) => g.children.reduce((sum, c) => sum + (c.badge || 0), 0);
  const isGroupOpen = (g) => openGroups.includes(g.id);
  const toggleGroup = (g) => setOpenGroups((prev) => (prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev, g.id]));

  const roleText = currentAdmin.role === "super_admin" ? (platformInfo.isPlatformAdmin ? "Quản trị hệ thống" : "Quản trị viên") : "Giảng viên";
  const displayName = currentAdmin.full_name || currentAdmin.name || "Giảng viên TUNA";
  const schoolLabel = platformInfo.school?.shortName || platformInfo.school?.code || "";

  const currentItem = allMenuItems.find((m) => m.id === activeTab) || allMenuItems[0];
  // key theo số -> số đổi thì phần tử được tạo lại và chạy lại hiệu ứng bật
  const badge = (n) => n > 0 && <span key={n} className="sb-badge" aria-label={`${n} chờ xử lý`}>{n}</span>;

  const renderItem = (item, sub = false, i = 0) => {
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleTabChange(item.id)}
        className={`sb-item${isActive ? " is-active" : ""}`}
        style={{ ...toneStyle(item.tone), "--i": i }}
        aria-current={isActive ? "page" : undefined}
      >
        {sub ? <span className="sb-dot" aria-hidden="true"></span> : <span className="sb-ico" aria-hidden="true"><i className={`bi ${item.icon}`}></i></span>}
        <span className="sb-label">{item.label}</span>
        {badge(item.badge)}
      </button>
    );
  };

  return (
    <div
      className="d-flex w-100 position-fixed top-0 start-0 z-3 overflow-hidden"
      style={{
        height: "100vh",
        backgroundColor: "#F1F5F9",
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >

      {sidebarOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-lg-none"
          style={{ zIndex: 1040, backgroundColor: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)" }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* TOAST / CẢNH BÁO BỊ CHẶN QUYỀN TRỰC TIẾP TẠI ĐÓ */}
      {accessDeniedMessage && (
        <div
          className="position-fixed top-0 start-50 translate-middle-x mt-4 shadow-lg p-3 rounded-4 d-flex align-items-center gap-3 border z-3"
          style={{
            backgroundColor: "#fff1f2",
            borderColor: "#fecdd3",
            color: "#9f1239",
            maxWidth: "540px",
            width: "90%",
            animation: "slideDown 0.3s ease-out",
          }}
        >
          <div
            className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: "36px", height: "36px", backgroundColor: "#ffe4e6", color: "#e11d48" }}
          >
            <i className="bi bi-shield-slash-fill fs-5"></i>
          </div>
          <div className="flex-grow-1" style={{ fontSize: "13px", fontWeight: "600" }}>
            {accessDeniedMessage}
          </div>
          <button
            onClick={() => setAccessDeniedMessage("")}
            className="btn btn-sm btn-link p-0 text-danger border-0 cursor-pointer"
          >
            <i className="bi bi-x-lg fs-6"></i>
          </button>
        </div>
      )}

      {/* SIDEBAR [UI-NAV1] */}
      <aside className={`sb ${sidebarOpen ? "is-drawer" : "d-none d-lg-flex"}`} aria-label="Menu quản trị">
        <div className="sb-brand">
          <span className="sb-logo"><img src={platformInfo.school?.logoUrl || logoImg} alt="" onError={(e) => { e.currentTarget.src = logoImg; }} /></span>
          <div className="min-vw-0">
            <b>TUNA</b>
            <span className="sb-tag">Quản trị{schoolLabel ? ` · ${schoolLabel}` : ""}</span>
          </div>
          {sidebarOpen && (
            <button type="button" className="sb-close d-lg-none" onClick={() => setSidebarOpen(false)} aria-label="Đóng menu">
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          )}
        </div>

        <nav className="sb-nav">
          {visibleMenu.map((item) => {
            if (!item.children) return renderItem(item);
            const open = isGroupOpen(item);
            const count = groupBadge(item);
            const hasActive = item.children.some((c) => c.id === activeTab);
            return (
              <div key={item.id}>
                <button
                  type="button"
                  className={`sb-item${hasActive && !open ? " is-active" : ""}${hasActive ? " has-active" : ""}`}
                  style={toneStyle(item.tone)}
                  aria-expanded={open}
                  aria-controls={`${item.id}-list`}
                  onClick={() => toggleGroup(item)}
                >
                  <span className="sb-ico" aria-hidden="true"><i className={`bi ${item.icon}`}></i></span>
                  <span className="sb-label">{item.label}</span>
                  {!open && badge(count)}
                  <i className="bi bi-chevron-right sb-chev" aria-hidden="true"></i>
                </button>
                {/* Luôn vẽ danh sách con để trượt mở/gập mượt; khi gập thì inert: không bấm, không Tab tới được */}
                <div className={`sb-collapse${open ? " is-open" : ""}`} id={`${item.id}-list`} inert={!open}>
                  <div className="sb-sub">
                    {item.children.map((c, i) => renderItem(c, true, i))}
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="sb-foot">
          <div className="sb-user" title={currentAdmin.email || currentAdmin.username}>
            <span className="sb-avatar" aria-hidden="true">{displayName.trim().split(/\s+/).pop()?.charAt(0).toUpperCase() || "T"}</span>
            <div className="min-vw-0">
              <b>{displayName}</b>
              <small>{roleText}</small>
            </div>
          </div>
          <button type="button" onClick={handleLogout} className="sb-item sb-logout">
            <span className="sb-ico" aria-hidden="true"><i className="bi bi-box-arrow-right"></i></span>
            <span className="sb-label">Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* KHUNG NỘI DUNG CHÍNH */}
      <div className="flex-grow-1 d-flex flex-column overflow-hidden h-100 min-vw-0" style={{ backgroundColor: "#F8FAFC" }}>
        {/* Header */}
        <header
          className="px-3 px-md-4 py-2 border-bottom d-flex align-items-center justify-content-between z-2 flex-shrink-0 bg-white"
          style={{ borderColor: "#E2E8F0", height: "62px", boxShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.05)" }}
        >
          <div className="d-flex align-items-center gap-2">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Mở menu"
              className="btn btn-light d-lg-none p-1.5 rounded-2xl border me-1 d-flex align-items-center justify-content-center"
              style={{ width: "38px", height: "38px" }}
            >
              <i className="bi bi-list fs-5 text-slate-700"></i>
            </button>
            <h1 className="mb-0 fw-bold d-flex align-items-center gap-2" style={{ fontSize: "18px", color: "#0f172a" }}>
              {currentItem && <span key={currentItem.id} className="hd-ico" style={toneStyle(currentItem.tone)} aria-hidden="true"><i className={`bi ${currentItem.icon}`}></i></span>}
              {currentItem?.label || "Tổng quan"}
            </h1>
          </div>

          <div className="d-flex align-items-center gap-2 gap-sm-3">
            {/* Chuông thông báo */}
            <div className="position-relative" ref={notiRef}>
              <button
                onClick={() => setShowNotiDropdown(!showNotiDropdown)}
                aria-label={`Thông báo${totalNotiCount ? `, ${totalNotiCount} chờ duyệt` : ""}`}
                className="btn btn-light rounded-circle position-relative border d-flex align-items-center justify-content-center p-0"
                style={{ width: "38px", height: "38px", backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" }}
              >
                <i className="bi bi-bell-fill text-slate-500 fs-6"></i>
                {totalNotiCount > 0 && (
                  <span
                    className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger border border-white shadow-sm"
                    style={{ fontSize: "12px", padding: "3.5px 5.5px" }}
                  >
                    {totalNotiCount}
                  </span>
                )}
              </button>

              {/* DROPDOWN THÔNG BÁO */}
              {showNotiDropdown && (
                <div
                  className="position-absolute card border-0 shadow-lg rounded-4 overflow-hidden z-3"
                  style={{
                    top: "calc(100% + 10px)",
                    right: "0px",
                    width: "360px",
                    maxWidth: "92vw",
                    border: "1px solid #e2e8f0",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <div className="p-3 border-bottom bg-slate-50 d-flex align-items-center justify-content-between">
                    <div className="d-flex align-items-center gap-2">
                      <i className="bi bi-bell-fill text-blue-600 fs-6"></i>
                      <h6 className="mb-0 fw-black text-slate-900" style={{ fontSize: "13px" }}>Chờ duyệt</h6>
                      {totalNotiCount > 0 && (
                        <span className="badge bg-danger-subtle text-danger border border-danger-subtle rounded-pill font-bold" style={{ fontSize: "12px" }}>
                          {totalNotiCount}
                        </span>
                      )}
                    </div>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDismissAll}
                        className="btn btn-link btn-sm text-decoration-none fw-bold p-0 text-secondary hover:text-dark d-flex align-items-center gap-1 cursor-pointer"
                        style={{ fontSize: "12px" }}
                      >
                        <i className="bi bi-check2-all text-primary"></i>
                        <span>Đã xem tất cả</span>
                      </button>
                    )}
                  </div>

                  <div className="overflow-y-auto" style={{ maxHeight: "310px" }}>
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center small text-slate-500">
                        <i className="bi bi-check2-circle fs-2 text-success d-block mb-1.5"></i>
                        Không có yêu cầu nào đang chờ duyệt.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            handleTabChange(n.targetTab);
                            setShowNotiDropdown(false);
                          }}
                          className="p-3 border-bottom bg-white noti-item-hover cursor-pointer position-relative"
                        >
                          <div className="d-flex align-items-center justify-content-between mb-1">
                            <span
                              className="badge rounded-pill fw-bold"
                              style={{
                                fontSize: "12px",
                                backgroundColor: n.type === "student" ? "#fef3c7" : "#e0f2fe",
                                color: n.type === "student" ? "#92400e" : "#0369a1",
                                border: `1px solid ${n.type === "student" ? "#fde68a" : "#bae6fd"}`,
                                padding: "3px 8px",
                              }}
                            >
                              {n.type === "student" ? "Vào lớp" : n.type === "access" ? "Cấp quyền" : "Mật khẩu"}
                            </span>
                            <div className="d-flex align-items-center gap-2">
                              <small style={{ fontSize: "12px", color: "#64748b", fontWeight: "600" }}>{n.time}</small>
                              <button
                                type="button"
                                onClick={(e) => handleDismissNoti(e, n.id)}
                                className="btn btn-sm btn-light p-0 rounded-circle d-inline-flex align-items-center justify-content-center border-0"
                                style={{ width: "22px", height: "22px" }}
                              >
                                <i className="bi bi-x-lg" style={{ fontSize: "12px" }}></i>
                              </button>
                            </div>
                          </div>
                          <div className="fw-bold small text-slate-900" style={{ fontSize: "13px" }}>
                            {n.title}
                          </div>
                          <small className="d-block mt-0.5 text-slate-600" style={{ fontSize: "12px" }}>
                            {n.desc}
                          </small>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="p-2.5 border-top bg-slate-50 d-flex justify-content-between">
                    {studentPendingCount > 0 && (
                      <button
                        onClick={() => {
                          handleTabChange("users");
                          setShowNotiDropdown(false);
                        }}
                        className="btn btn-link btn-sm text-decoration-none fw-bold p-0 text-amber-700 hover:text-amber-800"
                        style={{ fontSize: "12px" }}
                      >
                        Duyệt sinh viên ({studentPendingCount}) →
                      </button>
                    )}
                    {staffPendingCount > 0 && currentAdmin.role === "super_admin" && (
                      <button
                        onClick={() => {
                          handleTabChange("staff");
                          setShowNotiDropdown(false);
                        }}
                        className="btn btn-link btn-sm text-decoration-none fw-bold p-0 text-blue-700 hover:text-blue-800 ms-auto"
                        style={{ fontSize: "12px" }}
                      >
                        Duyệt tài khoản ({staffPendingCount}) →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

          </div>
        </header>

        {/* Nội dung View */}
        <main className="p-3 p-md-4 flex-grow-1 overflow-y-auto w-100" style={{ backgroundColor: "#F8FAFC" }}>
          {/* [UI-NAV2] key theo trang -> mỗi lần chuyển trang nội dung hiện dần và trượt lên */}
          <div key={activeTab} className="page-enter">
          {activeTab === "dashboard" && <AdminDashboard onNavigate={handleTabChange} currentAdmin={currentAdmin} />}
          {activeTab === "majors" && <ManageMajors />}
          {activeTab === "curriculum" && <ManageCurriculum />}
          {activeTab === "schedules" && <ManageSchedules />}
          {activeTab === "users" && <ManageUsers />}
          {activeTab === "library" && <ManageLibrary />}
          {activeTab === "community" && <ManageCommunity />}
          {activeTab === "staff" && currentAdmin.role === "super_admin" && <ManageStaff />}
          {activeTab === "ai" && currentAdmin.role === "super_admin" && <ManageAI />}
          {activeTab === "audit" && currentAdmin.role === "super_admin" && <ManageAuditLogs />}
          {activeTab === "reports" && <ManageReports />}
          {activeTab === "questions" && <ManageQuestionReview onCountChange={setSuspectCount} />}
          {activeTab === "schools" && platformInfo.isPlatformAdmin && <ManageSchools />}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;