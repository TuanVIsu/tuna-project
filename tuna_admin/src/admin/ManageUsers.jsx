// src/admin/ManageUsers.jsx
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { cohortLabel } from "./cohort"; // [KH2]
import { io } from "socket.io-client";
import { useBusy } from "./useBusy";
import { MoreFilters, FilterSelect, SearchBox } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";
import { CourseRequests, StudentCoursesModal, callCourses } from "./components/StudentCourses"; // [GHEP1]
import { ImportStudentsModal } from "./components/ImportStudentsModal"; // [DS1]

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

const removeVietnameseTones = (str) => {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
};

// [HS1] Trường sinh viên đã duyệt có thể xin sửa
const REQUEST_FIELDS = [["name", "Họ tên"], ["studentCode", "MSSV"], ["className", "Lớp"], ["faculty", "Ngành"], ["cohort", "Khóa"]];

export const ManageUsers = () => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [activeTab, setActiveTab] = useState("all");
  const [users, setUsers] = useState([]);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [courseRequests, setCourseRequests] = useState([]); // [GHEP1] yêu cầu học ghép chờ duyệt
  const [coursesOf, setCoursesOf] = useState(null);
  const [showImport, setShowImport] = useState(false); // [DS1]
  const [loading, setLoading] = useState(false);

  const [options, setOptions] = useState({
    majors: [],
    cohorts: [],
    classes: {},
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMajor, setSelectedMajor] = useState("all");
  const [selectedCohort, setSelectedCohort] = useState("all");
  const [searchCode, setSearchCode] = useState(""); // [UI-US1] tìm theo MSSV (thay ô Lớp sinh hoạt)

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(8);

  const [activeMenuData, setActiveMenuData] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const menuDropdownRef = useRef(null);

  const [editFormData, setEditFormData] = useState({
    name: "",
    email: "",
    studentCode: "",
    className: "",
    faculty: "",
    cohort: "",
    totalCredits: 0,
  });

  const getHeaders = useCallback(() => {
    const token = localStorage.getItem("admin_token") || localStorage.getItem("token") || "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuDropdownRef.current && !menuDropdownRef.current.contains(e.target)) {
        setActiveMenuData(null);
      }
    };
    const handleScroll = () => setActiveMenuData(null);

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchMetaOptions = async () => {
      try {
        const res = await fetch(`${API_BASE}/schedules/admin/meta-options`, {
          headers: getHeaders(),
        });
        const d = await res.json();
        if (isMounted && d.success && d.data) {
          setOptions(d.data);
        }
      } catch (e) {
        console.warn("Lỗi nạp danh mục:", e);
      }
    };
    fetchMetaOptions();
    return () => { isMounted = false; };
  }, [getHeaders]);

  const safeFetchUsersApi = useCallback(async (endpoint, reqOptions = {}) => {
    try {
      let res = await fetch(`${API_BASE}/users${endpoint}`, {
        ...reqOptions,
        headers: getHeaders(),
      });
      if (res.status === 404) {
        res = await fetch(`${API_BASE}/admin/users${endpoint}`, {
          ...reqOptions,
          headers: getHeaders(),
        });
      }
      return await res.json();
    } catch (e) {
      return { success: false, error: e.message };
    }
  }, [getHeaders]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        major: selectedMajor,
        cohort: selectedCohort,
        className: "all", // [UI-US1] lọc lớp qua ô tìm kiếm thông minh, MSSV lọc ngay trên trình duyệt
      }).toString();

      const d = await safeFetchUsersApi(`?${q}`);
      if (d.success) setUsers(d.data || []);
    } catch (e) {
      console.error("Lỗi tải danh sách người dùng:", e);
    } finally {
      setLoading(false);
    }
  }, [selectedMajor, selectedCohort, safeFetchUsersApi]);

  const fetchPendingUsers = useCallback(async () => {
    try {
      const d = await safeFetchUsersApi(`/pending`);
      if (d.success) setPendingUsers(d.data || []);
    } catch (e) {
      console.error("Lỗi tải hàng chờ phê duyệt:", e);
    }
  }, [safeFetchUsersApi]);

  const fetchCourseRequests = useCallback(async () => {
    const d = await callCourses("/admin?status=pending");
    if (d.success) setCourseRequests(d.data || []);
  }, []);
  useEffect(() => { fetchCourseRequests(); }, [fetchCourseRequests]);

  const fetchUsersRef = useRef(fetchUsers);
  const fetchPendingUsersRef = useRef(fetchPendingUsers);
  useEffect(() => {
    fetchUsersRef.current = fetchUsers;
    fetchPendingUsersRef.current = fetchPendingUsers;
  });

  useEffect(() => {
    fetchUsers();
    fetchPendingUsers();
    setCurrentPage(1);
    setActiveMenuData(null);
  }, [fetchUsers, fetchPendingUsers]);

  // Socket realtime
  useEffect(() => {
    const socketUrl = API_BASE.replace('/api', '');
    const socket = io(socketUrl, { auth: { token: localStorage.getItem("admin_token") || localStorage.getItem("token") } });

    socket.on("student_profile_updated", () => {
      fetchUsersRef.current();
      fetchPendingUsersRef.current();
    });

    return () => {
      socket.off("student_profile_updated");
      socket.disconnect();
    };
  }, []);

  // Tách thực thể tìm kiếm thông minh
// Hàm tạo tên viết tắt từ chuỗi tiếng Việt (VD: "Hệ Thống Thông Tin" -> "httt")
const getInitials = (str) => {
  if (!str) return "";
  return removeVietnameseTones(str)
    .split(/\s+/)
    .map((word) => word[0])
    .join("");
};

// ... trong useMemo parsedNL:
const parsedNL = useMemo(() => {
  const raw = searchTerm.trim();
  if (!raw) return null;

  const normalized = removeVietnameseTones(raw);
  let detectedCohort = null;
  let detectedMajor = null;
  let detectedStatus = null;

  // 1. Nhận diện Khóa tuyển sinh
  const cohortMatch = normalized.match(/k\s*(\d{2})|khoa\s*(\d{2})/);
  if (cohortMatch) {
    const num = cohortMatch[1] || cohortMatch[2];
    detectedCohort = `K${num}`;
  }

  // 2. Nhận diện Chuyên ngành HOÀN TOÀN TỰ ĐỘNG TỪ CSDL
  if (Array.isArray(options.majors)) {
    for (const m of options.majors) {
      const normMajorName = removeVietnameseTones(m.majorName || "");
      const normMajorCode = removeVietnameseTones(m.majorCode || "");
      const initials = getInitials(m.majorName || "");

      // Khớp theo: Tên ngành không dấu, Mã ngành, hoặc Chữ cái viết tắt
      const isMatch =
        (normMajorName && normalized.includes(normMajorName)) ||
        (normMajorCode && normalized.includes(normMajorCode)) ||
        (initials && new RegExp(`\\b${initials}\\b`).test(normalized));

      if (isMatch) {
        detectedMajor = m.majorName;
        break;
      }
    }
  }

  // 3. Nhận diện Trạng thái phê duyệt
  if (normalized.includes("cho duyet") || normalized.includes("chua duyet") || normalized.includes("pending")) {
    detectedStatus = "pending";
  } else if (normalized.includes("da vao lop") || normalized.includes("da duyet") || normalized.includes("approved")) {
    detectedStatus = "approved";
  } else if (normalized.includes("tu choi") || normalized.includes("rejected")) {
    detectedStatus = "rejected";
  }

  // 4. Lọc bỏ các từ khóa cấu trúc để lấy ra keyword tên/MSSV thực tế
  let cleanedKeyword = normalized
    .replace(/sinh vien|sv|danh sach|tim|ho so|tat ca|cho duyet|chua duyet|da duyet|da vao lop|tu choi/g, "")
    .replace(/k\s*\d{2}|khoa\s*\d{2}/g, "");

  // Tự động xóa tên ngành/mã ngành tìm được ra khỏi keyword
  if (Array.isArray(options.majors)) {
    options.majors.forEach((m) => {
      const normName = removeVietnameseTones(m.majorName || "");
      const normCode = removeVietnameseTones(m.majorCode || "");
      const initials = getInitials(m.majorName || "");
      if (normName) cleanedKeyword = cleanedKeyword.replace(new RegExp(normName, "g"), "");
      if (normCode) cleanedKeyword = cleanedKeyword.replace(new RegExp(normCode, "g"), "");
      if (initials) cleanedKeyword = cleanedKeyword.replace(new RegExp(`\\b${initials}\\b`, "g"), "");
    });
  }

  return {
    cohort: detectedCohort,
    major: detectedMajor,
    status: detectedStatus,
    keyword: cleanedKeyword.trim(),
  };
}, [searchTerm, options.majors]); // Bắt buộc phụ thuộc options.majors để cập nhật khi API tải xong

  const filteredUsers = useMemo(() => {
    let source = activeTab === "pending" ? pendingUsers : users;

    return source.filter((u) => {
      if (selectedCohort !== "all") {
        const cohortDigits = selectedCohort.replace(/\D/g, "");
        const uClass = String(u.className || "").toUpperCase();
        const uCode = String(u.studentCode || "").toUpperCase();
        const matchCohort = uClass.includes(selectedCohort.toUpperCase()) || 
          (cohortDigits && (uClass.includes(cohortDigits) || uCode.startsWith(cohortDigits)));
        if (!matchCohort) return false;
      }

      if (parsedNL?.cohort) {
        const cohortDigits = parsedNL.cohort.replace(/\D/g, "");
        const uClass = String(u.className || "").toUpperCase();
        const uCode = String(u.studentCode || "").toUpperCase();
        const matchCohort = uClass.includes(parsedNL.cohort.toUpperCase()) ||
          (cohortDigits && (uClass.includes(cohortDigits) || uCode.startsWith(cohortDigits)));
        if (!matchCohort) return false;
      }

      if (selectedMajor !== "all" && u.faculty !== selectedMajor) return false;
      if (searchCode.trim() && !String(u.studentCode || "").toUpperCase().includes(searchCode.trim().toUpperCase())) return false;

      if (parsedNL) {
        if (parsedNL.major) {
          const uFaculty = removeVietnameseTones(u.faculty || "");
          const targetFac = removeVietnameseTones(parsedNL.major);
          if (!uFaculty.includes(targetFac)) return false;
        }

        if (parsedNL.status === "pending" && !u.profileRequest && (u.verificationStatus !== "pending" && u.isVerified)) return false;
        if (parsedNL.status === "approved" && u.verificationStatus !== "approved" && !u.isVerified) return false;
        if (parsedNL.status === "rejected" && u.verificationStatus !== "rejected") return false;

        if (parsedNL.keyword) {
          const normName = removeVietnameseTones(u.name || "");
          const normEmail = removeVietnameseTones(u.email || u.zaloId || "");
          const normCode = removeVietnameseTones(u.studentCode || "");
          const normClass = removeVietnameseTones(u.className || "");

          const isMatch = normName.includes(parsedNL.keyword) ||
                          normEmail.includes(parsedNL.keyword) ||
                          normCode.includes(parsedNL.keyword) ||
                          normClass.includes(parsedNL.keyword);
          if (!isMatch) return false;
        }
      }

      return true;
    });
  }, [activeTab, pendingUsers, users, parsedNL, selectedMajor, selectedCohort, searchCode]);

  // [DTC1] Cảnh báo đối chiếu lớp và cờ "duyệt được ngay" do server xét (utils/pendingStudents.js)
  const classWarnings = (u) => u?.warnings || [];
  const readyUsers = activeTab === "pending" ? filteredUsers.filter((u) => u.ready) : [];

  const handleVerifyAll = () => runBusy("handleVerify", async () => {
    setActiveMenuData(null);
    const left = filteredUsers.length - readyUsers.length;
    if (!window.confirm(`Duyệt ${readyUsers.length} sinh viên vào lớp?${left ? `\n\n${left} hồ sơ còn lại (có cảnh báo, thiếu thông tin, bị từ chối hoặc xin sửa) vẫn để bạn xem từng người.` : ""}`)) return;
    const d = await safeFetchUsersApi(`/verify-all`, { method: "POST", body: JSON.stringify({ userIds: readyUsers.map((u) => u.id) }) });
    showToast(d.message || "Lỗi kết nối máy chủ");
    setCurrentPage(1);
    await Promise.all([fetchPendingUsers(), fetchUsers()]);
  });

  const handleVerify = (...args) => runBusy("handleVerify", () => handleVerifyImpl(...args));


  const handleVerifyImpl = async (userId, action) => {
    setActiveMenuData(null);
    if (action === "approve") {
      const u = pendingUsers.find((x) => String(x.id) === String(userId));
      const warns = classWarnings(u);
      if (warns.length && !window.confirm(`${warns.join("\n")}\n\nVẫn duyệt?`)) return;
    }
    try {
      const d = await safeFetchUsersApi(`/verify`, {
        method: "POST",
        body: JSON.stringify({ userId, action }),
      });
      if (d.success) {
        await Promise.all([fetchPendingUsers(), fetchUsers()]);
      } else {
        showToast(d.message || "Không thể thực hiện thao tác");
      }
    } catch (e) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  // [HS1] Duyệt / từ chối yêu cầu sửa hồ sơ của sinh viên đã vào lớp
  const handleRequest = (u, action) => runBusy("handleVerify", async () => {
    setActiveMenuData(null);
    if (action === "approve") {
      const warns = classWarnings(u);
      if (warns.length && !window.confirm(`${warns.join("\n")}\n\nVẫn duyệt?`)) return;
    }
    const d = await safeFetchUsersApi(`/${u.id}/profile-request`, {
      method: "POST",
      body: JSON.stringify({ action, at: u.profileRequest.at }),
    });
    showToast(d.message || "Lỗi kết nối máy chủ");
    await Promise.all([fetchPendingUsers(), fetchUsers()]);
  });

  const handleDeleteUser = (...args) => runBusy("handleDeleteUser", () => handleDeleteUserImpl(...args));


  const handleDeleteUserImpl = async (userId, name) => {
    setActiveMenuData(null);
    if (!window.confirm(`Xác nhận xóa vĩnh viễn tài khoản "${name}"? Không khôi phục được.`)) return;

    try {
      const d = await safeFetchUsersApi(`/${userId}`, { method: "DELETE" });
      if (d.success) {
        showToast("Đã xóa sinh viên thành công!");
        await Promise.all([fetchUsers(), fetchPendingUsers()]);
      } else {
        showToast(d.message || "Không thể xóa sinh viên này!");
      }
    } catch (e) {
      showToast("Lỗi kết nối máy chủ khi xóa");
    }
  };

  const handleOpenEdit = (user) => {
    setActiveMenuData(null);
    setEditingUser(user);
    setEditFormData({
      name: user.name || "",
      email: user.email || "",
      studentCode: user.studentCode || "",
      className: user.className || "",
      faculty: user.faculty || options.majors[0]?.majorName || "Hệ Thống Thông Tin",
      cohort: user.cohort || "",
      totalCredits: user.totalCredits || 0,
    });
  };

  const handleSaveEdit = (e, ...rest) => {
    e?.preventDefault?.(); // luôn chặn reload trang, kể cả khi lần submit này bị bỏ qua vì đang xử lý
    return runBusy("handleSaveEdit", () => handleSaveEditImpl(e, ...rest));
  };


  const handleSaveEditImpl = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      const d = await safeFetchUsersApi(`/${editingUser.id}`, {
        method: "PUT",
        body: JSON.stringify(editFormData),
      });

      if (d.success) {
        setEditingUser(null);
        await Promise.all([fetchUsers(), fetchPendingUsers()]);
        showToast(d.message || "Đã lưu hồ sơ sinh viên.");
      } else {
        showToast(d.message || d.error || "Cập nhật thất bại!");
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  const toggleActionMenu = (e, u) => {
    e.stopPropagation();
    if (activeMenuData && activeMenuData.user.id === u.id) {
      setActiveMenuData(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const menuHeight = 200;

    let top = rect.bottom + 6;
    if (spaceBelow < menuHeight) {
      top = rect.top - menuHeight - 6;
    }

    setActiveMenuData({
      user: u,
      top,
      right: window.innerWidth - rect.right,
    });
  };

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage) || 1;
  const paginatedData = filteredUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
      {showImport && (
        <ImportStudentsModal
          classes={Array.isArray(options.classes) ? options.classes : []}
          onClose={() => setShowImport(false)}
          onSaved={(message) => {
            setShowImport(false);
            showToast(message);
            setActiveTab("all");
            setCurrentPage(1);
            fetchUsers();
            fetchPendingUsers();
          }}
        />
      )}
    <div className="d-flex flex-column gap-4 w-100" style={{ color: "#1e293b" }}>
      <div className="panel">
        <div className="bar mb-3">
          <div className="pills" role="group" aria-label="Nhóm sinh viên">
            <button type="button" className="pill" aria-pressed={activeTab === "all"} onClick={() => { setActiveTab("all"); setCurrentPage(1); }}>
              Tất cả ({users.length})
            </button>
            <button type="button" className="pill" aria-pressed={activeTab === "pending"} onClick={() => { setActiveTab("pending"); setCurrentPage(1); }}>
              Chờ duyệt
              {pendingUsers.length > 0 && <span className="count">{pendingUsers.length}</span>}
            </button>
            <button type="button" className="pill" aria-pressed={activeTab === "courses"} onClick={() => { setActiveTab("courses"); fetchCourseRequests(); }}>
              Học ghép
              {courseRequests.length > 0 && <span className="count">{courseRequests.length}</span>}
            </button>
          </div>
          {activeTab !== "courses" && <>
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Tìm tên, MSSV hoặc K23 HTTT" />
          <MoreFilters
            count={(selectedMajor !== "all") + (selectedCohort !== "all") + (searchCode ? 1 : 0)}
            onReset={() => { setSelectedMajor("all"); setSelectedCohort("all"); setSearchCode(""); }}
          >
            <FilterSelect label="Ngành" value={selectedMajor} onChange={setSelectedMajor}>
              <option value="all">Tất cả ngành</option>
              {options.majors.map((m) => (
                <option key={m.majorCode} value={m.majorName}>{m.majorName}</option>
              ))}
            </FilterSelect>
            <FilterSelect label="Khóa" value={selectedCohort} onChange={setSelectedCohort}>
              <option value="all">Tất cả khóa</option>
              {options.cohorts.map((c) => (
                <option key={c} value={c}>{cohortLabel(c)}</option>
              ))}
            </FilterSelect>
            <label className="d-block">
              <span className="form-label d-block mb-1">Mã số sinh viên</span>
              <input
                type="search"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value.toUpperCase())}
                placeholder="VD: HTTT2311052"
                autoComplete="off"
                className="form-control form-control-sm shadow-none"
              />
            </label>
          </MoreFilters>
          <button type="button" onClick={() => setShowImport(true)} className="btn btn-sm btn-primary rounded-pill px-3 fw-bold text-nowrap">
            <i className="bi bi-person-plus-fill me-1" aria-hidden="true"></i>Nhập danh sách
          </button>
          </>}
        </div>

        {activeTab === "courses" ? (
          <CourseRequests items={courseRequests} onChanged={fetchCourseRequests} showToast={showToast} />
        ) : <>
        {readyUsers.length > 1 && (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 p-3 rounded-3" style={{ background: "#ecfdf5", border: "1px solid #a7f3d0" }}>
            <span style={{ color: "#065f46", fontSize: "14px" }}>
              <b>{readyUsers.length} hồ sơ</b> đủ thông tin và khớp lớp, duyệt được ngay.
            </span>
            <button type="button" onClick={handleVerifyAll} disabled={isBusy("handleVerify")} className="btn btn-sm btn-success rounded-pill px-3 fw-bold text-nowrap">
              {isBusy("handleVerify") ? "Đang duyệt..." : `Duyệt tất cả (${readyUsers.length})`}
            </button>
          </div>
        )}
        <div className="table-responsive" style={{ minHeight: "260px" }}>
          <table className="table table-hover table-cards align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Sinh viên</th>
                <th>Lớp, ngành</th>
                <th>Trạng thái</th>
                <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "13px" }}>
              {loading ? (
                <tr><td colSpan={4} className="text-center py-5 text-muted" role="status"><span className="spinner-border spinner-border-sm text-primary me-2" aria-hidden="true"></span>Đang nạp dữ liệu...</td></tr>
              ) : paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-5 text-muted">
                    <i className="bi bi-people fs-2 d-block text-secondary opacity-50 mb-1" aria-hidden="true"></i>
                    {activeTab === "pending" ? "Không có hồ sơ nào đang chờ duyệt." : "Không tìm thấy sinh viên nào phù hợp."}
                  </td>
                </tr>
              ) : (
                paginatedData.map((u) => (
                  <tr key={u.id}>
                    <td className="td-main">
                      <div className="d-flex align-items-center gap-2.5">
                        <img
                          src={u.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || "SV")}&background=185bf0&color=fff`}
                          alt=""
                          className="rounded-circle border flex-shrink-0"
                          style={{ width: "36px", height: "36px", objectFit: "cover" }}
                        />
                        <div>
                          <span className="cell-title">{u.name}</span>
                          <span className="cell-sub">{u.studentCode || (u.neverLoggedIn ? u.email : <span className="text-danger">Thiếu MSSV</span>)}</span>
                        </div>
                      </div>
                    </td>
                    <td className="td-full">
                      {u.className || "Chưa có lớp"}{u.cohort ? `, ${cohortLabel(u.cohort)}` : ""}
                      <span className="cell-sub">{u.faculty || "Hệ Thống Thông Tin"}</span>
                      {activeTab === "pending" && u.profileRequest && (
                        <span className="d-block mt-1 p-2 rounded-3" style={{ background: "#fffbeb", border: "1px solid #fde68a", fontSize: "13px", maxWidth: "360px" }}>
                          <span className="d-block fw-bold" style={{ color: "#92400e" }}>Xin sửa hồ sơ</span>
                          {REQUEST_FIELDS.filter(([key]) => u.profileRequest.changes[key]).map(([key, label]) => {
                            const show = (v) => (key === "cohort" && v ? cohortLabel(v) : v || "chưa có");
                            return (
                              <span key={key} className="d-block" style={{ overflowWrap: "anywhere" }}>
                                {label}: {show(u[key])} <span aria-label="đổi thành">→</span> <b>{show(u.profileRequest.changes[key])}</b>
                              </span>
                            );
                          })}
                        </span>
                      )}
                      {activeTab === "pending" && classWarnings(u).map((w, i) => (
                        <span key={i} className="d-block fw-semibold text-danger" style={{ fontSize: "13px", maxWidth: "360px" }}>
                          <i className="bi bi-exclamation-triangle-fill me-1.5" aria-hidden="true"></i>{w}
                        </span>
                      ))}
                    </td>
                    <td>
                      {activeTab === "pending" && u.profileRequest ? (
                        <span className="badge rounded-pill px-2.5 py-1 fw-bold" style={{ background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", fontSize: "12px" }}>
                          Xin sửa
                        </span>
                      ) : u.neverLoggedIn ? (
                        <span className="badge rounded-pill px-2.5 py-1 fw-bold" style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", fontSize: "12px" }}>
                          Chưa đăng nhập
                        </span>
                      ) : u.verificationStatus === "approved" || (u.isVerified && u.verificationStatus !== "pending") ? (
                        <span className="badge rounded-pill px-2.5 py-1 fw-bold" style={{ background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0", fontSize: "12px" }}>
                          Đã vào lớp
                        </span>
                      ) : u.verificationStatus === "rejected" ? (
                        <span className="badge rounded-pill px-2.5 py-1 fw-bold" style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", fontSize: "12px" }}>
                          Bị từ chối
                        </span>
                      ) : (
                        <span className="badge rounded-pill px-2.5 py-1 fw-bold" style={{ background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a", fontSize: "12px" }}>
                          Chờ duyệt
                        </span>
                      )}
                    </td>
                    <td className={`td-act ${activeTab === "pending" ? "td-act-row" : ""}`}>
                      {activeTab === "pending" && u.profileRequest && (
                        <button
                          type="button"
                          onClick={() => handleRequest(u, "reject")}
                          disabled={isBusy("handleVerify")}
                          className="btn btn-sm btn-outline-danger rounded-pill px-3 fw-bold me-2"
                        >
                          Từ chối
                        </button>
                      )}
                      {activeTab === "pending" && (
                        <button
                          type="button"
                          onClick={() => (u.profileRequest ? handleRequest(u, "approve") : handleVerify(u.id, "approve"))}
                          disabled={isBusy("handleVerify") || (!u.profileRequest && !u.studentCode)}
                          className="btn btn-sm btn-success rounded-pill px-3 fw-bold me-2"
                        >
                          Duyệt
                        </button>
                      )}
                      <button
                        aria-label={`Thao tác khác với ${u.name}`}
                        type="button"
                        onClick={(e) => toggleActionMenu(e, u)}
                        className="btn btn-sm btn-light rounded-circle d-inline-flex align-items-center justify-content-center p-0 border cursor-pointer"
                        style={{ width: "30px", height: "30px", color: "#64748b" }}
                      >
                        <i className="bi bi-three-dots-vertical fs-6"></i>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Phân Trang */}
        {!loading && (
          <div className="d-flex flex-wrap justify-content-between align-items-center pt-3 mt-2 border-top gap-2" style={{ borderColor: "#f1f5f9" }}>
            <div className="d-flex align-items-center gap-2">
              <small className="text-muted fw-bold">Hiển thị:</small>
              <select
                value={itemsPerPage}
                onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="form-select form-select-sm fw-bold border rounded-2 py-0 px-2 cursor-pointer shadow-none"
                style={{ width: "65px", height: "28px", fontSize: "12px", borderColor: "#e2e8f0" }}
              >
                <option value={5}>5</option>
                <option value={8}>8</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
              </select>
              <small className="text-muted" style={{ fontSize: "12px" }}>
                (Dòng <b>{filteredUsers.length ? (currentPage - 1) * itemsPerPage + 1 : 0}</b> - <b>{Math.min(currentPage * itemsPerPage, filteredUsers.length)}</b> / <b>{filteredUsers.length}</b> tài khoản)
              </small>
            </div>

            <div className="d-flex align-items-center gap-1 ms-auto">
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === 1} onClick={() => setCurrentPage(1)}>
                <i className="bi bi-chevron-double-left small"></i>
              </button>
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>
                <i className="bi bi-chevron-left small"></i>
              </button>
              <span className="small fw-bold px-2 text-secondary" style={{ fontSize: "12px" }}>{currentPage} / {totalPages}</span>
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>
                <i className="bi bi-chevron-right small"></i>
              </button>
              <button className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === totalPages} onClick={() => setCurrentPage(totalPages)}>
                <i className="bi bi-chevron-double-right small"></i>
              </button>
            </div>
          </div>
        )}
        </>}
      </div>

      {coursesOf && (
        <StudentCoursesModal user={coursesOf} onClose={() => setCoursesOf(null)} onChanged={fetchCourseRequests} showToast={showToast} />
      )}

      {/* Floating Menu rút gọn (Chỉ giữ Duyệt, Sửa hồ sơ và Xóa) */}
      {activeMenuData && (
        <div
          ref={menuDropdownRef}
          className="card border-0 shadow-lg rounded-3 py-1 text-start position-fixed"
          style={{
            width: "180px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            fontSize: "12px",
            zIndex: 99999,
            top: `${activeMenuData.top}px`,
            right: `${activeMenuData.right}px`,
          }}
        >
          {(!activeMenuData.user.isVerified || activeMenuData.user.verificationStatus === "pending") && (
            <>
              <button 
                type="button" 
                onClick={() => handleVerify(activeMenuData.user.id, "approve")}
                disabled={isBusy("handleVerify") || !activeMenuData.user.studentCode}
                className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 text-success border-0 bg-transparent fw-bold cursor-pointer"
              >
                <i className="bi bi-check-circle-fill"></i>
                <span>Duyệt vào lớp</span>
              </button>
              <button 
                type="button" 
                onClick={() => handleVerify(activeMenuData.user.id, "reject")} disabled={isBusy("handleVerify")} 
                className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 text-danger border-0 bg-transparent fw-bold cursor-pointer"
              >
                <i className="bi bi-x-circle-fill"></i>
                <span>Từ chối</span>
              </button>
              <div className="dropdown-divider my-1 border-top" style={{ borderColor: "#f1f5f9" }}></div>
            </>
          )}

          <button 
            type="button" 
            onClick={() => handleOpenEdit(activeMenuData.user)} 
            className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 text-dark border-0 bg-transparent cursor-pointer fw-semibold"
          >
            <i className="bi bi-pencil text-primary"></i>
            <span>Xem, sửa hồ sơ</span>
          </button>
          {activeMenuData.user.isVerified && activeMenuData.user.verificationStatus === "approved" && (
            <button
              type="button"
              onClick={() => { setCoursesOf(activeMenuData.user); setActiveMenuData(null); }}
              className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 text-dark border-0 bg-transparent cursor-pointer fw-semibold"
            >
              <i className="bi bi-shuffle text-primary" aria-hidden="true"></i>
              <span>Môn học ghép</span>
            </button>
          )}

          <div className="dropdown-divider my-1 border-top" style={{ borderColor: "#f1f5f9" }}></div>

          <button 
            type="button" 
            onClick={() => handleDeleteUser(activeMenuData.user.id, activeMenuData.user.name)} disabled={isBusy("handleDeleteUser")} 
            className="dropdown-item d-flex align-items-center gap-2 px-3 py-1.5 text-danger border-0 bg-transparent cursor-pointer fw-semibold"
          >
            <i className="bi bi-trash3"></i>
            <span>Xóa sinh viên</span>
          </button>
        </div>
      )}

      {/* Modal Sửa Hồ Sơ */}
      {editingUser && (
        <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1055 }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "460px" }}>
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2 border-bottom" style={{ borderColor: "#f1f5f9" }}>
                <h6 className="fw-bold mb-0 text-dark">Hồ sơ sinh viên</h6>
                <button type="button" onClick={() => setEditingUser(null)} className="btn btn-sm btn-light rounded-circle p-0 cursor-pointer" style={{ width: "28px", height: "28px" }}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>

              <form onSubmit={handleSaveEdit}>
                <div className="modal-body px-4 py-3 d-flex flex-column gap-2.5">
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Họ và tên *</label>
                    <input type="text" required value={editFormData.name} onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })} className="form-control form-control-sm rounded-3 shadow-none fw-bold" />
                  </div>
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Email</label>
                    <input type="email" value={editFormData.email} disabled className="form-control form-control-sm rounded-3 shadow-none bg-light text-muted fw-semibold" />
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>MSSV</label>
                      <input type="text" value={editFormData.studentCode} onChange={(e) => setEditFormData({ ...editFormData, studentCode: e.target.value.toUpperCase() })} className="form-control form-control-sm rounded-3 shadow-none font-monospace fw-bold text-primary" />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Lớp</label>
                      <input type="text" value={editFormData.className} onChange={(e) => setEditFormData({ ...editFormData, className: e.target.value.toUpperCase() })} className="form-control form-control-sm rounded-3 shadow-none fw-bold" />
                    </div>
                  </div>
                  <div className="row g-2">
                    <div className="col-12 col-sm-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Ngành</label>
                      <select value={editFormData.faculty} onChange={(e) => setEditFormData({ ...editFormData, faculty: e.target.value })} className="form-select form-select-sm rounded-3 shadow-none fw-semibold">
                        {options.majors.map((m) => (
                          <option key={m.majorCode} value={m.majorName}>{m.majorName}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6 col-sm-3">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Khóa</label>
                      {/* [KH1] Khóa dạng K23; server chuẩn hóa ("2023" -> K23) */}
                      <input type="text" list="mu-cohort-options" placeholder="K23" value={editFormData.cohort} onChange={(e) => setEditFormData({ ...editFormData, cohort: e.target.value.toUpperCase() })} className="form-control form-control-sm rounded-3 shadow-none fw-bold" />
                      <datalist id="mu-cohort-options">
                        {(options.cohorts || []).map((c) => <option key={c} value={c} label={cohortLabel(c)} />)}
                      </datalist>
                    </div>
                    <div className="col-6 col-sm-3">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Tín chỉ</label>
                      <input type="number" value={editFormData.totalCredits} onChange={(e) => setEditFormData({ ...editFormData, totalCredits: Number(e.target.value) })} className="form-control form-control-sm rounded-3 shadow-none fw-bold" />
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-3 cell-sub">Chuỗi học hiện tại: {Number(editingUser.currentStreak) || 0} ngày</div>
                <div className="modal-footer border-0 px-4 pt-1 pb-4 d-flex justify-content-end gap-2">
                  <button type="button" onClick={() => setEditingUser(null)} className="btn btn-light rounded-pill px-3.5 py-1.5 small border cursor-pointer">Hủy</button>
                  <button type="submit" disabled={isBusy("handleSaveEdit")} className="btn btn-primary rounded-pill px-4 py-1.5 small border-0 text-white cursor-pointer" style={{ background: "#185bf0" }}>{isBusy("handleSaveEdit") ? <><span className="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đang lưu…</> : "Lưu hồ sơ"}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default ManageUsers;