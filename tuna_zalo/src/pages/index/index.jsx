// src/pages/index/index.jsx
import { useState, useEffect, useRef, Suspense } from "react";
import Layout from "../../components/layout";
import { HomeSection } from "./HomeSection";
import { lazyPage, prefetchPages, PageFallback, PageErrorBoundary } from "../../services/lazyPage";
import { ScheduleModal } from "../../components/ScheduleModal";
import { LibraryModal } from "../../components/LibraryModal";
import { ProgressModal } from "../../components/ProgressModal"; // [TD1]
import { getInitialUser } from "../../services/authService";

import { API_BASE } from "../../config";
import { useBackLayer } from "../../services/backStack";
import { friendlyError } from "../../services/friendlyError";
import logoUrl from "../../static/logo-144.png?inline";
import { clearSession, SESSION_EXPIRED_EVENT, SESSION_NOTICE_KEY } from "../../services/session";

// [OLD-2] Các tab nặng tải riêng; Trang chủ nằm trong file chính để mở app nhanh trên máy cũ
const AIHubSection = lazyPage(() => import("./AIHubSection"));
const ChatSection = lazyPage(() => import("./ChatSection"));
const DocsSection = lazyPage(() => import("./DocsSection"));
const TasksSection = lazyPage(() => import("./TasksSection"));
const TimelinePage = lazyPage(() => import("./TimelinePage"));
const ProfileSection = lazyPage(() => import("./ProfileSection"));
const StreakLeaderboardSection = lazyPage(() => import("./StreakLeaderboardSection"));

// [GG-LOGIN1] Sinh viên đăng nhập bằng Google. Trường do server nhận ra từ đuôi email (school_email_domains).
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const GSI_SRC = "https://accounts.google.com/gsi/client";
let gsiPromise = null;
const loadGsi = () => {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = GSI_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => (window.google?.accounts?.id ? resolve(window.google) : reject(new Error("gsi")));
      s.onerror = () => {
        gsiPromise = null; // lần sau thử tải lại
        s.remove();
        reject(new Error("gsi"));
      };
      document.head.appendChild(s);
    });
  }
  return gsiPromise;
};

// [UI-LOGIN2] Đường lộ trình học (nét nối và chấm cam lấy từ logo). Đoạn sáng dài thêm khi sang bước nhập mã.
const ROUTE = "M34 88 C 62 88, 84 38, 118 38 S 172 84, 206 84 S 254 34, 286 34";
const ROUTE_STOPS = [
  { icon: "bi-calendar-week", label: "Lịch học", x: 34, y: 88 },
  { icon: "bi-book", label: "Tài liệu", x: 118, y: 38 },
  { icon: "bi-pencil-square", label: "Luyện tập", x: 206, y: 84 },
  { icon: "bi-flag-fill", label: "Mục tiêu", x: 286, y: 34 },
];
const LoginRoute = ({ step }) => (
  <div className="login-route" data-step={step} aria-hidden="true">
    <svg viewBox="0 0 320 124" fill="none">
      <path d={ROUTE} className="login-route-base" />
      <path d={ROUTE} className="login-route-lit" pathLength="1" />
    </svg>
    {ROUTE_STOPS.map((s, i) => (
      <div
        key={s.label}
        className={`login-stop ${i <= step ? "is-lit" : ""} ${i === ROUTE_STOPS.length - 1 ? "is-goal" : ""}`}
        style={{ left: `${(s.x / 320) * 100}%`, top: `${(s.y / 124) * 100}%`, "--i": i }}
      >
        <i className={`bi ${s.icon}`}></i>
        <span>{s.label}</span>
      </div>
    ))}
  </div>
);

const LoginError = ({ id, text }) =>
  text ? (
    <p id={id} role="alert" className="login-error">
      {text}
    </p>
  ) : null;

function IndexPage() {
  const [activeTab, setActiveTab] = useState("home");
  const [currentUser, setCurrentUser] = useState(() => getInitialUser());
  const [showSchedule, setShowSchedule] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showProgress, setShowProgress] = useState(false);

  // [GG-LOGIN1] Lần đầu đăng nhập: server trả needsProfile -> giữ credential Google để gửi lại kèm MSSV
  const [pendingCredential, setPendingCredential] = useState(null);
  const [profileInfo, setProfileInfo] = useState(null); // { email, name, schoolName }
  const [userCode, setUserCode] = useState("");
  const [fullName, setFullName] = useState("");
  // [L5] Lỗi hiển thị ngay dưới từng ô
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const [gsiState, setGsiState] = useState(GOOGLE_CLIENT_ID ? "loading" : "missing"); // loading | ready | error | missing
  const googleBtnRef = useRef(null);
  const [statusMsg, setStatusMsg] = useState(() => {
    // [S-2] Vừa tải lại vì phiên hết hạn -> nhắc người dùng đăng nhập lại (chỉ hiện một lần)
    if (sessionStorage.getItem(SESSION_NOTICE_KEY)) {
      sessionStorage.removeItem(SESSION_NOTICE_KEY);
      return { text: "Phiên đăng nhập đã hết hạn. Đăng nhập lại bằng Google để tiếp tục.", type: "warning" };
    }
    return { text: "", type: "" };
  });

  // [S-2] Phiên hết hạn (server trả 401 cho token đang dùng): dọn phiên rồi tải lại trang như khi Đăng xuất
  // (tải lại để ngăn xếp nút Back được làm mới; gỡ giao diện tại chỗ làm history lùi quá trang đầu).
  // Lời nhắc hiện ở màn đăng nhập sau khi tải lại.
  useEffect(() => {
    let handled = false;
    const onSessionExpired = () => {
      if (handled) return;
      handled = true;
      clearSession();
      sessionStorage.setItem(SESSION_NOTICE_KEY, "1");
      window.location.reload();
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, []);

  const finishLogin = (data) => {
    // Lưu JWT để backend xác định danh tính (không dựa vào x-user-id do client tự khai)
    localStorage.setItem("token", data.token);
    const finalUser = data.user;
    localStorage.setItem("user", JSON.stringify(finalUser));
    localStorage.setItem("user_info", JSON.stringify(finalUser));
    localStorage.setItem("tuna_current_user", JSON.stringify(finalUser));
    localStorage.setItem("tuna_user_id", finalUser.student_code || "");
    localStorage.setItem("tuna_user_name", finalUser.name || "");
    setPendingCredential(null);
    setProfileInfo(null);
    setCurrentUser(finalUser);
  };

  const resetToGoogleStep = (msg) => {
    setPendingCredential(null);
    setProfileInfo(null);
    setFieldErrors({});
    setStatusMsg(msg || { text: "", type: "" });
  };

  // Gửi credential Google lên server; profile = { userCode, name } ở bước khai MSSV lần đầu
  const submitGoogle = async (credential, profile) => {
    if (!credential || loadingRef.current) return; // chống bấm trùng
    loadingRef.current = true;
    setLoading(true);
    setStatusMsg({ text: "", type: "" });
    try {
      const res = await fetch(`${API_BASE}/auth/student-google-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential, ...(profile || {}) }),
      });
      const data = await res.json().catch(() => ({}));

      if (data.success && data.token && data.user) {
        finishLogin(data);
      } else if (data.success && data.needsProfile) {
        setPendingCredential(credential);
        setProfileInfo(data.profile || {});
        setFullName((prev) => prev || data.profile?.name || "");
        setFieldErrors({});
      } else if (res.status === 401) {
        // Mã Google hết hạn (sau ~1 giờ) hoặc không hợp lệ -> bấm lại nút Google
        resetToGoogleStep({ text: data.message || "Phiên Google đã hết hạn, vui lòng đăng nhập lại.", type: "error" });
      } else if (profile && data.field) {
        setFieldErrors((prev) => ({ ...prev, [data.field]: data.message }));
        setTimeout(() => document.getElementById(data.field === "fullName" ? "login-name" : "login-code")?.focus(), 0);
      } else {
        setStatusMsg({ text: data.message || "Không đăng nhập được, vui lòng thử lại!", type: "error" });
      }
    } catch (err) {
      setStatusMsg({ text: friendlyError(err), type: "error" });
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  // Google gọi lại hàm này; dùng ref để luôn gọi bản submitGoogle mới nhất
  const onCredentialRef = useRef(null);
  onCredentialRef.current = (response) => submitGoogle(response?.credential);

  // Vẽ nút Google ở bước đầu (chưa đăng nhập và chưa ở bước khai MSSV)
  const showGoogleStep = !currentUser && !pendingCredential;
  useEffect(() => {
    if (!showGoogleStep || !GOOGLE_CLIENT_ID) return undefined;
    let cancelled = false;
    let resizeTimer = 0;
    let removeResize = () => {};
    loadGsi()
      .then((google) => {
        if (cancelled || !googleBtnRef.current) return;
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (r) => onCredentialRef.current?.(r),
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: "popup",
        });
        // Google chỉ nhận số px: lấy theo khung để không tràn trên điện thoại nhỏ.
        // Vẽ lại khi khung đổi bề rộng (xoay màn hình, kéo cửa sổ) để nút luôn vừa khung.
        let lastWidth = 0;
        const draw = () => {
          const el = googleBtnRef.current;
          if (cancelled || !el) return;
          const width = Math.max(200, Math.min(400, Math.floor(el.parentElement?.offsetWidth || el.offsetWidth || 320)));
          if (width === lastWidth) return;
          lastWidth = width;
          el.innerHTML = "";
          google.accounts.id.renderButton(el, {
            type: "standard",
            theme: "outline",
            size: "large",
            shape: "pill",
            text: "signin_with",
            logo_alignment: "center",
            locale: "vi",
            width,
          });
        };
        draw();
        setGsiState("ready");
        const onResize = () => {
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(draw, 200);
        };
        window.addEventListener("resize", onResize);
        removeResize = () => window.removeEventListener("resize", onResize);
      })
      .catch(() => {
        if (!cancelled) setGsiState("error");
      });
    return () => {
      cancelled = true;
      clearTimeout(resizeTimer);
      removeResize();
    };
  }, [showGoogleStep]);

  const handleProfileSubmit = (e) => {
    if (e) e.preventDefault();
    const cleanCode = userCode.trim().toUpperCase();
    const errors = {
      userCode: !cleanCode
        ? "Nhập MSSV"
        : /^[A-Z0-9._-]{2,30}$/.test(cleanCode)
          ? ""
          : "MSSV chỉ gồm chữ, số và dấu . _ -",
      fullName: fullName.trim() ? "" : "Nhập họ và tên",
    };
    setFieldErrors(errors);
    if (errors.userCode || errors.fullName) return;
    submitGoogle(pendingCredential, { userCode: cleanCode, name: fullName.trim() });
  };

  const handleNavigate = (target) => {
    if (target === "schedule") setShowSchedule(true);
    else if (target === "library") setShowLibrary(true);
    else if (target === "progress") setShowProgress(true);
    else if (["home", "timeline", "aihub", "tasks", "docs", "community", "profile", "streak"].includes(target)) {
      setActiveTab(target);
    } else if (target === "ranking") {
      setActiveTab("streak");
    }
  };

  // [OLD-2] Đã vào app: 2 giây sau tải sẵn ngầm các tab để chuyển tab không phải chờ
  useEffect(() => {
    if (!currentUser) return undefined;
    const t = setTimeout(prefetchPages, 2000);
    return () => clearTimeout(t);
  }, [!!currentUser]);

  // [L1][L7] Đang ở tab phụ: Back / Esc quay về Trang chủ thay vì thoát app
  useBackLayer(!!currentUser && activeTab !== "home", () => setActiveTab("home"));

  if (!currentUser) {
    const atProfile = !!pendingCredential;

    return (
      <div className="login-page" data-profile={atProfile}>
        <div className="login-top">
          <div className="login-brand">
            <img src={logoUrl} alt="" width="48" height="48" />
            <span>TUNA</span>
          </div>
          <p className="login-headline">Hôm nay học gì, TUNA xếp sẵn cho bạn.</p>
          <LoginRoute step={atProfile ? 2 : 1} />
        </div>

        <div className="login-sheet">
          {/* key: đổi bước thì khối mới trượt vào */}
          <div key={atProfile ? "profile" : "google"} className={`login-step ${atProfile ? "is-next" : ""}`}>
            <h1>{atProfile ? "Hoàn tất hồ sơ" : "Đăng nhập"}</h1>
            <p className="login-sub">
              {atProfile
                ? `${profileInfo?.email || ""}${profileInfo?.schoolName ? ` · ${profileInfo.schoolName}` : ""}`
                : "Dùng tài khoản Google email sinh viên do trường cấp"}
            </p>

            {statusMsg.text && (
              <div role={statusMsg.type === "error" ? "alert" : "status"} className={`login-msg is-${statusMsg.type}`}>
                {statusMsg.text}
              </div>
            )}

            {!atProfile && (
              <>
                <div className="login-google" aria-busy={loading || gsiState === "loading"}>
                  {/* Google tự vẽ nút vào khung này */}
                  <div ref={googleBtnRef} className="login-google-btn" hidden={gsiState !== "ready" && gsiState !== "loading"}></div>
                  {(loading || gsiState === "loading") && (
                    <div className="login-google-wait" role="status">
                      <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
                      <span>{loading ? "Đang đăng nhập…" : "Đang tải đăng nhập Google…"}</span>
                    </div>
                  )}
                </div>
                {gsiState === "error" && (
                  <div role="alert" className="login-msg is-error">
                    Không tải được đăng nhập Google. Kiểm tra mạng rồi{" "}
                    <button type="button" className="login-inline-link" onClick={() => window.location.reload()}>
                      tải lại trang
                    </button>
                    .
                  </div>
                )}
                {gsiState === "missing" && (
                  <div role="alert" className="login-msg is-error">
                    Đăng nhập Google chưa được cấu hình (thiếu VITE_GOOGLE_CLIENT_ID).
                  </div>
                )}
                <p className="login-note login-note-center">
                  TUNA tự nhận ra trường của bạn theo email, rồi hiện đúng lịch học của lớp sau khi giảng viên duyệt hồ sơ.
                </p>
              </>
            )}

            {atProfile && (
              <form noValidate onSubmit={handleProfileSubmit}>
                <p className="login-note">Lần đầu đăng nhập: khai MSSV và họ tên để giảng viên duyệt.</p>
                <div className="login-field">
                  <label htmlFor="login-code">MSSV</label>
                  <div className={`login-input ${fieldErrors.userCode ? "has-error" : ""}`}>
                    <i className="bi bi-person-vcard" aria-hidden="true"></i>
                    <input
                      id="login-code"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="characters"
                      autoFocus
                      maxLength={30}
                      disabled={loading}
                      value={userCode}
                      aria-invalid={!!fieldErrors.userCode}
                      aria-describedby={fieldErrors.userCode ? "err-code" : undefined}
                      onChange={(e) => {
                        setUserCode(e.target.value.toUpperCase());
                        if (fieldErrors.userCode) setFieldErrors((p) => ({ ...p, userCode: "" }));
                      }}
                    />
                  </div>
                  <LoginError id="err-code" text={fieldErrors.userCode} />
                </div>

                <div className="login-field">
                  <label htmlFor="login-name">Họ và tên</label>
                  <div className={`login-input ${fieldErrors.fullName ? "has-error" : ""}`}>
                    <i className="bi bi-person" aria-hidden="true"></i>
                    <input
                      id="login-name"
                      type="text"
                      autoComplete="name"
                      maxLength={100}
                      disabled={loading}
                      value={fullName}
                      aria-invalid={!!fieldErrors.fullName}
                      aria-describedby={fieldErrors.fullName ? "err-name" : undefined}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: "" }));
                      }}
                    />
                  </div>
                  <LoginError id="err-name" text={fieldErrors.fullName} />
                </div>

                <button type="submit" disabled={loading} className="login-cta press">
                  {loading && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
                  <span>{loading ? "Đang xác nhận…" : "Vào ứng dụng"}</span>
                </button>

                <div className="login-links is-center">
                  <button type="button" disabled={loading} onClick={() => resetToGoogleStep()}>
                    Dùng tài khoản Google khác
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    switch (activeTab) {
      case "home":
        return <HomeSection currentUser={currentUser} onNavigate={handleNavigate} />;
      case "streak":
        return <StreakLeaderboardSection currentUser={currentUser} onBack={() => setActiveTab("home")} />;
      case "timeline":
        return (
          <TimelinePage
            onBack={() => setActiveTab("home")}
            onNavigateToTasks={() => setActiveTab("tasks")}
            onNavigateToDocs={() => setActiveTab("docs")}
            onOpenScheduleModal={() => setShowSchedule(true)}
          />
        );
      case "aihub":
        return <AIHubSection currentUser={currentUser} onNavigate={handleNavigate} />;
      case "tasks":
        return <TasksSection currentUser={currentUser} onNavigate={handleNavigate} />;
      case "docs":
        return <DocsSection currentUser={currentUser} onNavigateToAIHub={() => setActiveTab("aihub")} />;
      case "community":
        return <ChatSection currentUser={currentUser} />;
      case "profile":
        return (
          <ProfileSection 
            currentUser={currentUser} 
            onUserUpdated={(updated) => setCurrentUser(updated)} 
            onNavigate={handleNavigate}
          />
        );
      default:
        return <HomeSection currentUser={currentUser} onNavigate={handleNavigate} />;
    }
  };

  return (
    <Layout activeTab={activeTab} setActiveTab={setActiveTab} currentUser={currentUser} onNavigate={handleNavigate}>
      <div key={activeTab} className="page-transition">
        <PageErrorBoundary>
          <Suspense fallback={<PageFallback />}>{renderContent()}</Suspense>
        </PageErrorBoundary>
      </div>

      <ScheduleModal isOpen={showSchedule} onClose={() => setShowSchedule(false)} />
      <ProgressModal
        isOpen={showProgress}
        onClose={() => setShowProgress(false)}
        onPractice={() => {
          setShowProgress(false);
          setActiveTab("tasks");
        }}
      />
      <LibraryModal
        isOpen={showLibrary}
        onClose={() => setShowLibrary(false)}
        userMajor={currentUser?.faculty || "Hệ Thống Thông Tin"}
        onNavigateToDocs={() => {
          setShowLibrary(false);
          setActiveTab("docs");
        }}
      />
    </Layout>
  );
}

export default IndexPage;