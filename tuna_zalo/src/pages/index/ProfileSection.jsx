// src/pages/index/ProfileSection.jsx
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { noticeAction } from "../../components/ConfirmSheet";
import { PageHero } from "../../components/PageHero";
import { io } from "socket.io-client";
import { getCurrentUser } from "../../services/authService";

import { API_BASE } from "../../config";
import { useBackLayer } from "../../services/backStack";
import { friendlyError } from "../../services/friendlyError";
import { avatarUrlOf, makeAvatarDataUrl } from "../../services/avatar";
import { clearSession } from "../../services/session";
import { disablePush } from "../../services/push";
import { cohortLabel } from "../../services/cohort"; // [KH2] hiển thị "Khóa 2023", lưu "K23"
import { dropClassSchedules, syncStudentSchedules } from "../../components/ScheduleModal";
import { resetTodayFocus } from "../../services/dailyProgress";
const DEFAULT_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80";

// [HS1] Trường trong yêu cầu sửa hồ sơ: [khóa, nhãn, cột của hồ sơ hiện tại]
const REQUEST_FIELDS = [["name", "Họ tên", "name"], ["studentCode", "MSSV", "student_code"], ["className", "Lớp", "class_name"], ["faculty", "Ngành", "faculty"], ["cohort", "Khóa", "cohort"]];

export const ProfileSection = ({ currentUser: initialUser, onUserUpdated, onNavigate }) => {
  const [user, setUser] = useState(() => initialUser || getCurrentUser());
  const request = user?.profile_request || null; // [HS1] { status: pending | rejected, at, changes }
  const pendingRequest = request?.status === "pending" ? request : null;

  // [A2] Báo thông tin mới (ảnh, tên, trạng thái duyệt…) lên index để Header cập nhật ngay
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  useEffect(() => {
    if (user && onUserUpdatedRef.current) onUserUpdatedRef.current(user);
  }, [user]);

  // [A1] Đổi ảnh đại diện: bảng chọn -> xem trước -> lưu
  const avatarInputRef = useRef(null);
  const [avatarSheet, setAvatarSheet] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const hasCustomAvatar = !!(user?.avatarVersion ?? user?.avatar_version);
  const closeAvatarSheet = useCallback(() => {
    if (avatarBusy) return;
    setAvatarSheet(false);
    setAvatarPreview(null);
    setAvatarError("");
  }, [avatarBusy]);
  useBackLayer(avatarSheet, closeAvatarSheet);
  
  const [stats, setStats] = useState(() => {
    const cachedStreak = Number(localStorage.getItem("user_current_streak") || 0);
    const cachedXp = Number(localStorage.getItem("user_study_xp") || 0);
    return { streak: cachedStreak, xp: cachedXp, rank: "-" };
  });

  const [availableFaculties, setAvailableFaculties] = useState([]);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (message, type = "success") => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const [showEditModal, setShowEditModal] = useState(false);
  // [L5] Lỗi hiển thị ngay dưới từng ô của form hồ sơ
  const [profileErrors, setProfileErrors] = useState({});
  const [nameInput, setNameInput] = useState("");
  const [studentCodeInput, setStudentCodeInput] = useState("");
  const [classNameInput, setClassNameInput] = useState("");
  const [facultyInput, setFacultyInput] = useState("");
  // [KH1] Khóa SV tự chọn + danh mục khóa từ CSDL; ô tìm ngành khi có nhiều ngành
  const [cohortInput, setCohortInput] = useState("");
  const [allCohorts, setAllCohorts] = useState([]);
  const [cohortsByMajor, setCohortsByMajor] = useState({});
  const [facultySearch, setFacultySearch] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  // [CL1] Tra lớp khi sửa hồ sơ: lớp thuộc ngành/khóa nào theo dữ liệu nhà trường
  const [classLookup, setClassLookup] = useState(null);

  const myUserId = useMemo(() => {
    if (user?.id) return String(user.id);
    const saved = localStorage.getItem("tuna_user_id");
    if (saved && /^\d+$/.test(saved)) return String(saved);
    return user?.zalo_id || user?.email || "";
  }, [user]);

  const getAuthHeaders = useCallback(() => {
    const token = localStorage.getItem("token") || localStorage.getItem("user_token") || localStorage.getItem("admin_token") || "";
    const headers = { 
      "Content-Type": "application/json", 
      "x-user-id": myUserId || "" 
    };
    if (token && token !== "null" && token !== "undefined") {
      headers["Authorization"] = `Bearer ${token}`;
    }
    return headers;
  }, [myUserId]);

  // [KH1] Ngành (đang hoạt động) + khóa lấy từ CSDL
  const fetchFaculties = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/users/profile-options`, { headers: getAuthHeaders() });
      const json = await res.json();
      if (json.success) {
        if (Array.isArray(json.majors) && json.majors.length > 0) setAvailableFaculties(json.majors);
        setAllCohorts(Array.isArray(json.cohorts) ? json.cohorts : []);
        setCohortsByMajor(json.cohortsByMajor || {});
      }
    } catch (e) {}
  }, [getAuthHeaders]);

  // [CL1][KH1] Gõ lớp -> hỏi server lớp thuộc ngành/khóa nào để ĐỐI CHIẾU (SV tự chọn, không tự đổi lựa chọn của SV)
  useEffect(() => {
    const cls = classNameInput.trim().toUpperCase();
    if (!showEditModal || cls.length < 4) {
      setClassLookup(null);
      return undefined;
    }
    let cancelled = false;
    setClassLookup({ cls, loading: true });
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/users/class-info?className=${encodeURIComponent(cls)}`, { headers: getAuthHeaders() });
        const d = await res.json();
        if (cancelled || !d.success) return;
        setClassLookup({ cls, known: !!d.known, majors: d.majors || [], cohorts: d.cohorts || [] });
      } catch (e) {
        if (!cancelled) setClassLookup(null);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [classNameInput, showEditModal, getAuthHeaders]);

  const facultyOptions = useMemo(() => {
    const seen = new Map();
    [...availableFaculties, facultyInput || ""]
      .map((f) => String(f || "").trim())
      .filter(Boolean)
      .forEach((f) => { if (!seen.has(f.toLowerCase())) seen.set(f.toLowerCase(), f); });
    return [...seen.values()];
  }, [availableFaculties, facultyInput]);
  const visibleFaculties = useMemo(() => {
    const q = facultySearch.trim().toLowerCase();
    return q ? facultyOptions.filter((f) => f.toLowerCase().includes(q) || f === facultyInput) : facultyOptions;
  }, [facultyOptions, facultySearch, facultyInput]);
  // Khóa của ngành đang chọn (ngành chưa khai khóa riêng -> tất cả khóa); luôn giữ khóa SV đang có
  const cohortOptions = useMemo(() => {
    const key = Object.keys(cohortsByMajor).find((m) => m.toLowerCase() === facultyInput.trim().toLowerCase());
    const list = key ? cohortsByMajor[key] : allCohorts;
    return cohortInput && !list.includes(cohortInput) ? [cohortInput, ...list] : list;
  }, [cohortsByMajor, allCohorts, facultyInput, cohortInput]);
  const sameText = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const classMajorMismatch = classLookup?.known && facultyInput && !classLookup.majors.some((m) => sameText(m, facultyInput));
  const classCohortMismatch = classLookup?.known && cohortInput && classLookup.cohorts.length > 0 && !classLookup.cohorts.includes(cohortInput);
  const canUseClassData = classLookup?.known && classLookup.majors.length === 1 && classLookup.cohorts.length <= 1;
  const applyClassData = () => {
    if (!canUseClassData) return;
    const m = classLookup.majors[0];
    setFacultyInput(availableFaculties.find((f) => sameText(f, m)) || m);
    if (classLookup.cohorts[0]) setCohortInput(classLookup.cohorts[0]);
  };

  const applyAvatarVersion = (version) => {
    setUser((prev) => {
      const updated = { ...prev, avatarVersion: version, avatar_version: version };
      localStorage.setItem("user", JSON.stringify(updated));
      localStorage.setItem("user_info", JSON.stringify(updated));
      localStorage.setItem("tuna_current_user", JSON.stringify(updated));
      return updated;
    });
  };

  const handleAvatarPicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // chọn lại cùng một ảnh vẫn kích hoạt onChange
    if (!file) return;
    setAvatarError("");
    try {
      setAvatarPreview(await makeAvatarDataUrl(file));
    } catch (err) {
      setAvatarError(err.message);
    }
  };

  const saveAvatar = async () => {
    if (!avatarPreview || avatarBusy) return;
    setAvatarBusy(true);
    setAvatarError("");
    try {
      const res = await fetch(`${API_BASE}/users/me/avatar`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ image: avatarPreview }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw Object.assign(new Error(d.message || `HTTP ${res.status}`), { status: res.status });
      applyAvatarVersion(d.avatarVersion);
      setAvatarSheet(false);
      setAvatarPreview(null);
      showToast("Đã cập nhật ảnh đại diện!", "success");
    } catch (err) {
      setAvatarError(friendlyError(err, "Không lưu được ảnh, thử lại sau ít phút."));
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    if (avatarBusy) return;
    setAvatarBusy(true);
    setAvatarError("");
    try {
      const res = await fetch(`${API_BASE}/users/me/avatar`, { method: "DELETE", headers: getAuthHeaders() });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw Object.assign(new Error(d.message || `HTTP ${res.status}`), { status: res.status });
      applyAvatarVersion(null);
      setAvatarSheet(false);
      showToast("Đã chuyển về ảnh mặc định.", "success");
    } catch (err) {
      setAvatarError(friendlyError(err, "Không đổi được ảnh, thử lại sau ít phút."));
    } finally {
      setAvatarBusy(false);
    }
  };

  const fetchProfileAndStats = useCallback(async () => {
    if (!myUserId) return;
    try {
      const [profileRes, streakRes, lbRes] = await Promise.all([
        fetch(`${API_BASE}/student/profile/${encodeURIComponent(myUserId)}`, { headers: getAuthHeaders() }).catch(() => null),
        fetch(`${API_BASE}/streak/${encodeURIComponent(myUserId)}`, { headers: getAuthHeaders() }).catch(() => null),
        fetch(`${API_BASE}/leaderboard`, { headers: getAuthHeaders() }).catch(() => null),
      ]);

      if (profileRes && profileRes.ok) {
        const json = await profileRes.json();
        const serverUser = json.data?.user || json.user;
        if (serverUser) {
          setUser((prev) => {
            const merged = { 
              ...prev, 
              ...serverUser,
              // Đồng bộ song song key camelCase và snake_case
              is_verified: serverUser.is_verified ?? serverUser.isVerified ?? false,
              isVerified: serverUser.is_verified ?? serverUser.isVerified ?? false,
              verification_status: serverUser.verification_status || serverUser.verificationStatus || "pending",
              verificationStatus: serverUser.verification_status || serverUser.verificationStatus || "pending",
              ...("class_name" in serverUser && { className: serverUser.class_name, studentCode: serverUser.student_code }), // [HS1] admin vừa đổi lớp, MSSV
              // [A2] phiên bản ảnh tự tải lên (null = chưa đổi ảnh)
              avatar_version: serverUser.avatar_version ?? null,
              avatarVersion: serverUser.avatar_version ?? null,
            };
            localStorage.setItem("user", JSON.stringify(merged));
            localStorage.setItem("user_info", JSON.stringify(merged));
            localStorage.setItem("tuna_current_user", JSON.stringify(merged));
            if (serverUser.id) localStorage.setItem("tuna_user_id", String(serverUser.id));
            return merged;
          });
        }
      }

      let currentStreak = Number(localStorage.getItem("user_current_streak") || 0);
      let currentXp = Number(localStorage.getItem("user_study_xp") || 0);

      if (streakRes && streakRes.ok) {
        const sJson = await streakRes.json();
        if (sJson.success) {
          currentStreak = Number(sJson.current_streak) || 0;
          currentXp = Number(sJson.xp_points) || 0;
          localStorage.setItem("user_current_streak", String(currentStreak));
          localStorage.setItem("user_study_xp", String(currentXp));
        }
      }

      let rankText = "-";
      if (lbRes && lbRes.ok) {
        const lbJson = await lbRes.json();
        // [H3] Hạng thật do server tính (kể cả ngoài top 50). Chưa có XP -> "-" (chưa xếp hạng),
        // thay vì đoán "danh sách + 1" (từng hiển thị "Top 1" khi bảng trống).
        if (lbJson.success && lbJson.me) {
          rankText = lbJson.me.rank ? String(lbJson.me.rank) : "-";
        } else if (lbJson.success && Array.isArray(lbJson.leaderboard)) {
          const myIndex = lbJson.leaderboard.findIndex(
            (item) =>
              String(item.user_id).toLowerCase() === String(myUserId).toLowerCase() ||
              (user?.student_code && String(item.student_code || "").toLowerCase() === String(user.student_code).toLowerCase())
          );
          rankText = myIndex !== -1 ? String(myIndex + 1) : "-";
        }
      }
      setStats({ streak: currentStreak, xp: currentXp, rank: rankText });
    } catch (err) {}
  }, [myUserId, getAuthHeaders, user?.student_code]);

  const fetchProfileRef = useRef(fetchProfileAndStats);
  fetchProfileRef.current = fetchProfileAndStats;

  useEffect(() => {
    fetchFaculties();
    fetchProfileAndStats();

    const handleSync = () => fetchProfileAndStats();
    window.addEventListener("tuna_study_task_completed", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener("tuna_study_task_completed", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [fetchFaculties, fetchProfileAndStats]);

  const onLogoutClick = useCallback(async () => {
    // [NGHI2] Máy này thôi nhận thông báo của tài khoản vừa đăng xuất (mạng chậm thì chờ tối đa 1,5 giây)
    await Promise.race([disablePush().catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
    // [J3] dọn phiên + số liệu tạm của tài khoản
    clearSession();
    setUser(null);
    window.location.reload();
  }, []);

  // SOCKET REALTIME: Bắt sự kiện duyệt/từ chối/thu hồi
  const onLogoutClickRef = useRef(onLogoutClick);
  useEffect(() => {
    onLogoutClickRef.current = onLogoutClick;
  });

  useEffect(() => {
    const listenId = user?.id || myUserId;
    if (!listenId) return;

    const socketUrl = API_BASE.replace('/api', '');
    const socket = io(socketUrl, { auth: { token: localStorage.getItem("token") } }); // [CHAT-PRIV3] server chỉ báo đúng người đã đăng nhập

    socket.on(`force_logout_${listenId}`, (data) => {
      // [IOS-1] Hộp thông báo của app thay cho alert(); đăng xuất sau khi người dùng bấm "Đã hiểu"
      noticeAction({
        title: "Tài khoản đã bị vô hiệu hóa",
        message: data.reason || "Quản trị viên đã vô hiệu hóa tài khoản của bạn. Liên hệ phòng đào tạo nếu cần hỗ trợ.",
      }).then(() => onLogoutClickRef.current());
    });

    socket.on(`user_verify_status_${listenId}`, (data) => {
      // [HS1] Hồ sơ đã duyệt vừa được sửa, hoặc yêu cầu sửa vừa có kết quả: tải lại hồ sơ, lịch theo lớp mới
      if (data.request) {
        fetchProfileRef.current();
        syncStudentSchedules().catch(() => {});
        if (data.request !== "rejected") resetTodayFocus();
        showToast(
          data.request === "approved" ? "Yêu cầu sửa hồ sơ đã được duyệt."
            : data.request === "rejected" ? "Yêu cầu sửa hồ sơ bị từ chối. Hồ sơ giữ nguyên."
            : "Admin vừa cập nhật hồ sơ của bạn.",
          data.request === "rejected" ? "warning" : "success"
        );
        return;
      }
      setUser((prev) => {
        const isApproved = data.status === 'approved';
        const updated = { 
          ...prev, 
          verification_status: data.status,
          verificationStatus: data.status,
          is_verified: isApproved,
          isVerified: isApproved,
          ...(data.studentCode !== undefined && { 
            student_code: data.studentCode,
            studentCode: data.studentCode
          })
        };
        localStorage.setItem("user", JSON.stringify(updated));
        localStorage.setItem("user_info", JSON.stringify(updated));
        localStorage.setItem("tuna_current_user", JSON.stringify(updated));
        return updated;
      });

      // [SC1] Chưa duyệt/bị từ chối -> bỏ ngay lịch lớp cũ đang lưu trong máy (giữ lịch tự thêm), rồi tải lịch đúng của hồ sơ
      if (data.status !== "approved") dropClassSchedules();
      syncStudentSchedules().catch(() => {});
      resetTodayFocus(); // [SC3] chọn lại môn trọng tâm theo lịch đúng của hồ sơ mới

      if (data.status === "approved") {
        showToast("Hồ sơ của bạn đã được Admin duyệt vào lớp thành công!", "success");
      } else if (data.status === "rejected") {
        showToast("Yêu cầu vào lớp của bạn đã bị từ chối!", "error");
      } else if (data.status === "pending") {
        showToast(
          data.studentCode === null 
            ? "MSSV của bạn đã được Admin thu hồi. Vui lòng cập nhật lại!" 
            : "Hồ sơ của bạn đã chuyển về trạng thái chờ Admin duyệt!", 
          "warning"
        );
      }
    });

    return () => {
      socket.off(`force_logout_${listenId}`);
      socket.off(`user_verify_status_${listenId}`);
      socket.disconnect();
    };
  }, [user?.id, myUserId]);

  // [KH1] MSSV nhập tự do: không suy lớp/khóa từ MSSV (mỗi trường quy ước mã khác nhau)
  const handleStudentCodeChange = (val) => {
    setStudentCodeInput(val.toUpperCase().trim());
  };

  const handleOpenEdit = () => {
    if (!user) {
      showToast("Vui lòng xác thực tài khoản trước!", "error");
      return;
    }
    setProfileErrors({});
    // [HS1] Đang có yêu cầu chờ duyệt thì mở lại đúng nội dung đã gửi để sửa tiếp
    const asked = pendingRequest?.changes || {};
    setNameInput(asked.name || user.name || "");
    setStudentCodeInput(asked.studentCode || user.student_code || user.studentCode || "");
    setClassNameInput(asked.className || user.class_name || user.className || "");
    setFacultyInput(asked.faculty || user.faculty || "");
    setCohortInput(asked.cohort || user.cohort || "");
    setFacultySearch("");
    setShowEditModal(true);
  };

  const saveUser = (next) => {
    setUser(next);
    ["user", "user_info", "tuna_current_user"].forEach((k) => localStorage.setItem(k, JSON.stringify(next)));
  };

  // [HS1] Hủy yêu cầu đang chờ, hoặc tắt dòng báo bị từ chối
  const handleClearRequest = async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      const res = await fetch(`${API_BASE}/users/me/profile-request`, { method: "DELETE", headers: getAuthHeaders() });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
      saveUser({ ...user, profile_request: null });
      if (pendingRequest) showToast("Đã hủy yêu cầu sửa hồ sơ.", "success");
    } catch (err) {
      showToast(friendlyError(err), "error");
    } finally {
      setIsUpdating(false);
    }
  };

// src/pages/index/ProfileSection.jsx
const handleSaveProfile = async (e) => {
  e.preventDefault();
  const cleanName = nameInput.trim();
  const cleanCode = studentCodeInput.trim().toUpperCase();
  const cleanClass = classNameInput.trim().toUpperCase();
  const cleanFaculty = facultyInput.trim();
  const cleanCohort = cohortInput.trim();

  const errors = {
    name: cleanName ? "" : "Nhập họ và tên",
    code: cleanCode ? "" : "Nhập MSSV",
    className: cleanClass ? "" : "Nhập lớp",
    faculty: cleanFaculty ? "" : "Chọn chuyên ngành",
    cohort: cleanCohort ? "" : "Chọn khóa",
  };
  setProfileErrors(errors);
  if (Object.values(errors).some(Boolean)) return;
  if (isUpdating) return;

  setIsUpdating(true);
  try {
    const payload = {
      userId: user?.id || (myUserId && !isNaN(Number(myUserId)) ? Number(myUserId) : null),
      zaloId: user?.zalo_id || null,
      email: user?.email || null,
      name: cleanName,
      studentCode: cleanCode,
      className: cleanClass,
      faculty: cleanFaculty,
      cohort: cleanCohort,
    };

    const res = await fetch(`${API_BASE}/users/sync`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });

    // Kiểm tra định dạng trước khi parse json để tránh văng lỗi SyntaxError
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (parseErr) {
      throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    }

    if (res.ok && data.success && data.requested !== undefined) {
      // [HS1] Hồ sơ đã duyệt: server chỉ ghi yêu cầu, hồ sơ và lịch lớp giữ nguyên
      saveUser({ ...user, ...data.user });
      showToast(data.message, data.requested ? "success" : "info");
      setShowEditModal(false);
    } else if (res.ok && data.success) {
      showToast("Đã gửi hồ sơ, vui lòng chờ Admin duyệt vào lớp!", "warning");
      dropClassSchedules(); // [SC1] Hồ sơ về "Chờ duyệt": không còn hiện lịch của lớp cũ, vẫn giữ lịch tự thêm
      resetTodayFocus(); // [SC3] bỏ môn trọng tâm đã chọn theo lớp cũ
      
      const serverUser = data.user;
      const updatedUser = {
        ...user,
        ...serverUser,
        name: cleanName,
        student_code: cleanCode,
        studentCode: cleanCode,
        class_name: cleanClass,
        className: cleanClass,
        faculty: cleanFaculty,
        cohort: cleanCohort,
        is_verified: false,
        isVerified: false,
        verification_status: "pending",
        verificationStatus: "pending",
      };

      saveUser(updatedUser);
      
      if (serverUser?.id) {
        localStorage.setItem("tuna_user_id", String(serverUser.id));
      }

      setShowEditModal(false);
    } else {
      showToast(data.message || "Không thể cập nhật hồ sơ!", "error");
    }
  } catch (err) {
    showToast(friendlyError(err), "error");
  } finally {
    setIsUpdating(false);
  }
};

  const isApproved = user?.verification_status === "approved" || user?.verificationStatus === "approved" || 
    (Boolean(user?.is_verified ?? user?.isVerified) && (user?.verification_status !== "pending" && user?.verificationStatus !== "pending"));
  const isRejected = user?.verification_status === "rejected" || user?.verificationStatus === "rejected";

  // [L1][L7] Back / Esc đóng hộp sửa hồ sơ
  useBackLayer(!!showEditModal, () => setShowEditModal(false));

  return (
    <div className="flex flex-col gap-3.5 pb-8 px-1 w-full relative">
      {/* Toast cảnh báo */}
      {toastMessage && (
        <div 
          className="fixed top-24 left-3 right-3 z-50 flex items-center justify-between p-3.5 rounded-2xl shadow-xl border animate-in slide-in-from-top duration-300 backdrop-blur-md break-words" 
          style={{ 
            backgroundColor: toastMessage.type === "error" 
              ? "rgba(185, 28, 28, 0.97)" 
              : toastMessage.type === "warning"
              ? "rgba(180, 83, 9, 0.97)"
              : "rgba(4, 120, 87, 0.97)", 
            color: "white", 
            borderColor: toastMessage.type === "error" 
              ? "#f87171" 
              : toastMessage.type === "warning"
              ? "#fcd34d"
              : "#34d399" 
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center text-sm shrink-0">
              <i className={`bi ${toastMessage.type === "error" ? "bi-exclamation-triangle-fill" : toastMessage.type === "warning" ? "bi-hourglass-split" : "bi-check2-circle"} text-base`}></i>
            </span>
            <span className="text-xs font-black break-words leading-snug">{toastMessage.message}</span>
          </div>
          <button onClick={() => setToastMessage(null)} aria-label="Đóng thông báo" className="tap-target w-6 h-6 rounded-full bg-white/20 text-white flex items-center justify-center border-0 cursor-pointer shrink-0 ml-2">✕</button>
        </div>
      )}

      <PageHero title="Hồ sơ của tôi" />

      <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarPicked} />

      {/* [A1] Bảng đổi ảnh đại diện */}
      {avatarSheet && (
        <div className="backdrop-enter fixed inset-0 z-[60] bg-slate-900/50 flex items-end" onClick={closeAvatarSheet}>
          <div
            role="dialog"
            aria-label="Đổi ảnh đại diện"
            className="sheet-enter w-full bg-white rounded-t-[28px] px-4 pt-2 shadow-2xl"
            style={{ paddingBottom: "calc(var(--sab, 0px) + 16px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto mb-3" aria-hidden="true"></div>
            <h3 className="section-title mb-3">Ảnh đại diện</h3>

            <div className="flex flex-col items-center gap-2 pb-3">
              <div className="w-28 h-28 rounded-full p-1 bg-gradient-to-br from-amber-400 to-orange-500 shadow-md">
                <img
                  src={avatarPreview || avatarUrlOf(user) || DEFAULT_AVATAR}
                  alt="Xem trước ảnh đại diện"
                  className="w-full h-full rounded-full object-cover border-4 border-white bg-slate-100"
                  onError={(e) => { e.target.src = DEFAULT_AVATAR; }}
                />
              </div>
              <p className="m-0 text-xs text-slate-500 text-center">
                {avatarPreview ? "Ảnh được cắt vuông ở giữa. Bấm Lưu ảnh để dùng." : "Ảnh hiển thị ở đầu trang và bảng xếp hạng."}
              </p>
              {avatarError && (
                <p role="alert" className="m-0 text-xs font-semibold text-rose-600 text-center">{avatarError}</p>
              )}
            </div>

            {avatarPreview ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { setAvatarPreview(null); setAvatarError(""); }}
                  disabled={avatarBusy}
                  className="press h-12 rounded-2xl bg-slate-100 text-slate-700 text-sm font-bold border-0"
                >
                  Chọn ảnh khác
                </button>
                <button type="button" onClick={saveAvatar} disabled={avatarBusy} className="press btn-tuna !h-12 !rounded-2xl justify-center">
                  {avatarBusy ? "Đang lưu..." : "Lưu ảnh"}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarBusy}
                  className="press btn-tuna !h-12 !rounded-2xl justify-center"
                >
                  <i className="bi bi-image" aria-hidden="true"></i> Chọn ảnh từ máy
                </button>
                {hasCustomAvatar && (
                  <button
                    type="button"
                    onClick={removeAvatar}
                    disabled={avatarBusy}
                    className="press h-12 rounded-2xl bg-slate-100 text-slate-700 text-sm font-bold border-0"
                  >
                    {avatarBusy ? "Đang xử lý..." : "Dùng ảnh mặc định"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeAvatarSheet}
                  className="press h-11 rounded-2xl bg-transparent text-slate-500 text-sm font-semibold border-0"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Thẻ thông tin cá nhân */}
      <div className="hero-overlap card-soft p-4 flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setAvatarSheet(true)}
            aria-label="Đổi ảnh đại diện"
            className="press relative w-14 h-14 shrink-0 rounded-full border-0 bg-transparent p-0"
          >
            <span className="block w-14 h-14 rounded-full overflow-hidden border-2 border-[#0045ce] p-0.5 shadow-xs bg-blue-50">
              <img src={avatarUrlOf(user) || DEFAULT_AVATAR} alt="" className="w-full h-full object-cover rounded-full" onError={(e) => { e.target.src = DEFAULT_AVATAR; }} />
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#0045ce] text-white border-2 border-white flex items-center justify-center shadow-sm" aria-hidden="true">
              <i className="bi bi-camera-fill text-[12px]"></i>
            </span>
          </button>
          <div className="flex flex-col flex-1 overflow-hidden min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h6 className="font-black text-slate-900 mb-0 text-[16px] wrap-name min-w-0 max-w-full">{user?.name || "Sinh viên"}</h6>
              <span className={`px-2 py-0.5 text-[12px] font-bold rounded-full shrink-0 ${
                isApproved
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
                  : isRejected 
                  ? "bg-rose-50 text-rose-700 border border-rose-200" 
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}>
                {isApproved ? "Đã duyệt" : isRejected ? "Bị từ chối" : "Chờ duyệt"}
              </span>
            </div>
            <p className="text-[13px] text-slate-600 mb-0 mt-0.5 wrap-name">
              MSSV <b className="text-[#0045ce] font-mono">{user?.student_code || user?.studentCode || "Chưa cập nhật"}</b> 
              {(user?.class_name || user?.className) && <span className="block">Lớp <b className="text-slate-800">{user?.class_name || user?.className}</b></span>}
            </p>
            <p className="text-[13px] text-slate-600 mb-0 wrap-name">{user?.faculty || "Chưa chọn ngành"} · {user?.cohort ? cohortLabel(user.cohort) : "Chưa chọn khóa"}</p>
          </div>
        </div>

        {/* [HS1] Yêu cầu sửa hồ sơ đang chờ hoặc vừa bị từ chối */}
        {request && (
          <div className={`rounded-2xl border px-3 py-2.5 flex flex-col gap-1 ${pendingRequest ? "bg-amber-50 border-amber-200" : "bg-rose-50 border-rose-200"}`} role="status">
            <span className={`text-[14px] font-bold ${pendingRequest ? "text-amber-900" : "text-rose-800"}`}>
              {pendingRequest ? "Đang chờ duyệt yêu cầu sửa" : "Yêu cầu sửa bị từ chối, hồ sơ giữ nguyên"}
            </span>
            {REQUEST_FIELDS.filter(([key]) => request.changes?.[key]).map(([key, label, column]) => {
              const show = (v) => (key === "cohort" && v ? cohortLabel(v) : v || "chưa có");
              return (
                <span key={key} className="text-[13px] text-slate-700 wrap-name">
                  {label}: {show(user[column])} <span aria-label="đổi thành">→</span> <b className="text-slate-900">{show(request.changes[key])}</b>
                </span>
              );
            })}
            <button type="button" onClick={handleClearRequest} disabled={isUpdating}
              className="press self-start min-h-[40px] px-0 border-0 bg-transparent text-[13px] font-bold text-[#0045ce] underline">
              {pendingRequest ? "Hủy yêu cầu" : "Đã hiểu"}
            </button>
          </div>
        )}

        {/* 3 Ô Thống kê */}
        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 text-center">
          <div className="bg-slate-50 px-1 py-2.5 min-[360px]:px-2.5 rounded-2xl border border-slate-100"><span className="text-[12px] text-slate-500 font-bold block whitespace-nowrap">Chuỗi học</span><span className="text-xs font-black text-slate-900">🔥 {stats.streak} ngày</span></div>
          <div className="bg-slate-50 px-1 py-2.5 min-[360px]:px-2.5 rounded-2xl border border-slate-100"><span className="text-[12px] text-slate-500 font-bold block whitespace-nowrap">Điểm thưởng</span><span className="text-xs font-black text-[#0045ce]">⚡ {stats.xp} XP</span></div>
          <div className="bg-slate-50 px-1 py-2.5 min-[360px]:px-2.5 rounded-2xl border border-slate-100"><span className="text-[12px] text-slate-500 font-bold block whitespace-nowrap">Xếp hạng</span><span className="text-xs font-black text-amber-700">{stats.rank && stats.rank !== "-" ? `🏆 Top ${stats.rank}` : "Chưa có"}</span></div>
        </div>
      </div>

      {/* [TD1] */}
      <button type="button" onClick={() => onNavigate?.("progress")} className="press card-soft w-full p-3.5 flex items-center gap-3 text-left">
        <span className="w-10 h-10 rounded-2xl bg-blue-50 text-[#0045ce] flex items-center justify-center text-lg shrink-0" aria-hidden="true"><i className="bi bi-graph-up"></i></span>
        <span className="flex-1 min-w-0 text-[15px] font-bold text-slate-900">Tiến độ của tôi</span>
        <i className="bi bi-chevron-right text-slate-400" aria-hidden="true"></i>
      </button>

      {/* Cài đặt tài khoản */}
      <button type="button" onClick={handleOpenEdit} className="press card-soft w-full p-3.5 flex items-center gap-3 text-left">
        <span className="w-10 h-10 rounded-2xl bg-blue-50 text-[#0045ce] flex items-center justify-center text-lg shrink-0" aria-hidden="true"><i className="bi bi-person-badge"></i></span>
        <span className="flex-1 min-w-0 text-[15px] font-bold text-slate-900">Sửa hồ sơ</span>
        <i className="bi bi-chevron-right text-slate-400" aria-hidden="true"></i>
      </button>

      {user && (
        <button type="button" onClick={() => onLogoutClick()} className="w-full py-3 bg-rose-50 hover:bg-rose-100 text-rose-600 font-black rounded-2xl border border-rose-200 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer text-xs shadow-2xs mt-2">
          <i className="bi bi-box-arrow-right"></i> Đăng xuất
        </button>
      )}

      {/* Modal Sửa Hồ Sơ */}
      {showEditModal && (
        <div className="fixed inset-0 flex items-center justify-center p-3 z-50 animate-fade-in" style={{ backgroundColor: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(4px)" }}>
          <div className="sheet-enter bg-white p-[20px] rounded-3xl shadow-2xl w-full border border-slate-200 overflow-y-auto" style={{ maxWidth: "400px", maxHeight: "calc(100dvh - 24px)" }}>
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2.5">
              <h6 className="font-bold text-slate-900 mb-0 text-sm">{isApproved ? "Yêu cầu sửa hồ sơ" : "Sửa hồ sơ"}</h6>
              <button type="button" onClick={() => setShowEditModal(false)} aria-label="Đóng" className="tap-target w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center border-0"><i className="bi bi-x-lg" aria-hidden="true"></i></button>
            </div>

            <form noValidate onSubmit={handleSaveProfile} className="flex flex-col gap-3">
              {isApproved && <p className="text-[13px] text-slate-600 m-0">Admin duyệt xong thì hồ sơ mới đổi. Trong lúc chờ, bạn vẫn xem lịch lớp như cũ.</p>}
              <div>
                <label htmlFor="pf-name" className="text-slate-600 text-xs font-bold mb-1 block">Họ và tên</label>
                <input id="pf-name" type="text" autoComplete="name" placeholder="Nguyễn Văn A" value={nameInput} aria-invalid={!!profileErrors.name}
                  onChange={(e) => { setNameInput(e.target.value); if (profileErrors.name) setProfileErrors((p) => ({ ...p, name: "" })); }}
                  className={`w-full h-11 px-3 border rounded-xl text-sm font-semibold text-slate-900 focus:outline-none ${profileErrors.name ? "border-rose-500" : "border-slate-200 focus:border-[#0045ce]"}`} />
                {profileErrors.name && <p className="text-xs text-rose-700 font-semibold m-0 mt-1">{profileErrors.name}</p>}
              </div>
              <div className="grid grid-cols-[3fr_2fr] gap-2">
                <div>
                  <label htmlFor="pf-code" className="text-slate-600 text-xs font-bold mb-1 block">MSSV</label>
                  <input id="pf-code" type="text" placeholder="HTTT2311052" value={studentCodeInput} aria-invalid={!!profileErrors.code}
                    onChange={(e) => { handleStudentCodeChange(e.target.value); if (profileErrors.code) setProfileErrors((p) => ({ ...p, code: "" })); }}
                    className={`w-full h-11 px-3 border rounded-xl text-sm font-semibold text-[#0045ce] font-mono uppercase focus:outline-none ${profileErrors.code ? "border-rose-500" : "border-slate-200 focus:border-[#0045ce]"}`} />
                  {profileErrors.code && <p className="text-xs text-rose-700 font-semibold m-0 mt-1">{profileErrors.code}</p>}
                </div>
                <div>
                  <label htmlFor="pf-class" className="text-slate-600 text-xs font-bold mb-1 block">Lớp</label>
                  <input id="pf-class" type="text" placeholder="HTTT2311" value={classNameInput} aria-invalid={!!profileErrors.className}
                    onChange={(e) => { setClassNameInput(e.target.value.toUpperCase()); if (profileErrors.className) setProfileErrors((p) => ({ ...p, className: "" })); }}
                    className={`w-full h-11 px-3 border rounded-xl text-sm font-semibold text-slate-800 font-mono uppercase focus:outline-none ${profileErrors.className ? "border-rose-500" : "border-slate-200 focus:border-[#0045ce]"}`} />
                  {profileErrors.className && <p className="text-xs text-rose-700 font-semibold m-0 mt-1">{profileErrors.className}</p>}
                </div>
              </div>
              {classLookup && (
                <div className={`text-xs font-semibold m-0 -mt-1 flex items-start gap-1.5 ${classLookup.loading ? "text-slate-500" : classLookup.known ? "text-emerald-700" : "text-amber-700"}`} aria-live="polite">
                  <i className={`bi ${classLookup.loading ? "bi-hourglass-split" : classLookup.known ? "bi-info-circle-fill" : "bi-exclamation-triangle-fill"} shrink-0 mt-px`} aria-hidden="true"></i>
                  <span>
                    {classLookup.loading
                      ? "Đang tra lớp…"
                      : classLookup.known
                      ? `Theo dữ liệu nhà trường: lớp ${classLookup.cls} thuộc ${classLookup.majors.join(", ")}${classLookup.cohorts.length ? ` · ${classLookup.cohorts.map(cohortLabel).join(", ")}` : ""}`
                      : `Lớp ${classLookup.cls} chưa có trên hệ thống. Kiểm tra lại tên lớp; Admin sẽ xác nhận khi duyệt.`}
                  </span>
                </div>
              )}
              <div>
                <span id="pf-faculty-label" className="text-slate-600 text-xs font-bold mb-1 block">Chuyên ngành</span>
                {facultyOptions.length > 5 && (
                  <input type="search" value={facultySearch} onChange={(e) => setFacultySearch(e.target.value)} placeholder="Tìm chuyên ngành…" aria-label="Tìm chuyên ngành"
                    className="w-full h-10 px-3 mb-1.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:border-[#0045ce]" />
                )}
                {/* [CL1][KH1] Danh sách chọn nằm trong modal; nhiều ngành -> cuộn bên trong, nút Lưu không bị đẩy xuống */}
                <div id="pf-faculty" role="radiogroup" aria-labelledby="pf-faculty-label" aria-invalid={!!profileErrors.faculty}
                  className="flex flex-col gap-1.5 overflow-y-auto overscroll-contain pr-0.5" style={{ maxHeight: "188px" }}>
                  {visibleFaculties.map((f) => {
                    const selected = f === facultyInput;
                    return (
                      <button key={f} type="button" role="radio" aria-checked={selected}
                        onClick={() => { setFacultyInput(f); if (profileErrors.faculty) setProfileErrors((p) => ({ ...p, faculty: "" })); }}
                        className={`press w-full min-h-[44px] shrink-0 px-3 py-2 rounded-xl border text-left text-sm font-semibold flex items-center justify-between gap-2 ${selected ? "border-[#0045ce] bg-blue-50 text-[#0045ce]" : "border-slate-200 bg-white text-slate-800"}`}>
                        <span className="min-w-0 break-words">{f}</span>
                        <i className={`bi ${selected ? "bi-check-circle-fill" : "bi-circle"} shrink-0`} aria-hidden="true"></i>
                      </button>
                    );
                  })}
                  {visibleFaculties.length === 0 && <p className="text-xs text-slate-500 m-0 py-2">Không có chuyên ngành khớp từ khóa.</p>}
                </div>
                {profileErrors.faculty && <p className="text-xs text-rose-700 font-semibold m-0 mt-1">{profileErrors.faculty}</p>}
              </div>
              <div>
                <span id="pf-cohort-label" className="text-slate-600 text-xs font-bold mb-1 block">Khóa</span>
                <div id="pf-cohort" role="radiogroup" aria-labelledby="pf-cohort-label" aria-invalid={!!profileErrors.cohort} className="flex flex-wrap gap-1.5">
                  {cohortOptions.map((c) => {
                    const selected = c === cohortInput;
                    return (
                      <button key={c} type="button" role="radio" aria-checked={selected}
                        onClick={() => { setCohortInput(c); if (profileErrors.cohort) setProfileErrors((p) => ({ ...p, cohort: "" })); }}
                        data-cohort={c}
                        className={`press min-h-[40px] min-w-[56px] px-3 rounded-xl border text-sm font-bold whitespace-nowrap ${selected ? "border-[#0045ce] bg-[#0045ce] text-white" : "border-slate-200 bg-white text-slate-700"}`}>
                        {cohortLabel(c)}
                      </button>
                    );
                  })}
                  {cohortOptions.length === 0 && <p className="text-xs text-slate-500 m-0">Nhà trường chưa khai báo khóa nào.</p>}
                </div>
                {profileErrors.cohort && <p className="text-xs text-rose-700 font-semibold m-0 mt-1">{profileErrors.cohort}</p>}
              </div>
              {(classMajorMismatch || classCohortMismatch) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-semibold text-amber-800 flex flex-col gap-2" role="alert">
                  <span>
                    <i className="bi bi-exclamation-triangle-fill me-1" aria-hidden="true"></i>
                    Lớp {classLookup.cls} theo dữ liệu nhà trường thuộc {classLookup.majors.join(", ")}{classLookup.cohorts.length ? ` · ${classLookup.cohorts.map(cohortLabel).join(", ")}` : ""}, khác lựa chọn của bạn.
                  </span>
                  {canUseClassData && (
                    <button type="button" onClick={applyClassData} className="press self-start h-10 px-3 rounded-lg border-0 bg-amber-600 text-white text-xs font-bold">
                      Dùng ngành, khóa của lớp
                    </button>
                  )}
                </div>
              )}
              <div className="flex gap-2 mt-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowEditModal(false)} className="press flex-1 h-11 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold bg-slate-50">Hủy</button>
                <button type="submit" disabled={isUpdating} className="press flex-1 h-11 rounded-xl border-0 text-white text-sm font-bold bg-[#0045ce] shadow-xs flex items-center justify-center gap-2">{isUpdating && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}{isApproved ? (isUpdating ? "Đang gửi…" : "Gửi yêu cầu") : isUpdating ? "Đang lưu…" : "Lưu hồ sơ"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileSection;