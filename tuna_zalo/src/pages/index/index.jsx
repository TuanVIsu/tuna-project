// tuna_zalo/src/pages/index/index.jsx
import { useState, useEffect, useRef, Suspense } from "react";
import Layout from "../../components/layout";
import { HomeSection } from "./HomeSection";
import { lazyPage, prefetchPages, PageFallback, PageErrorBoundary } from "../../services/lazyPage";
import { ScheduleModal } from "../../components/ScheduleModal";
import { LibraryModal } from "../../components/LibraryModal";
import { autoZaloLogin, getInitialUser } from "../../services/authService";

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

const LOGIN_PREFILL_KEY = "tuna_login_prefill";

const validateEmail = (value) => {
  const v = value.trim().toLowerCase();
  if (!v) return "Nhập email trường";
  // [MT-A2] Email thuộc trường nào do server nhận ra, app không ghi cứng đuôi của một trường
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return "Email chưa đúng định dạng";
  return "";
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

  // [L3] Ghi nhớ thông tin đăng nhập lần trước (xóa khi người dùng chủ động đăng xuất)
  const prefill = (() => {
    try {
      return JSON.parse(localStorage.getItem(LOGIN_PREFILL_KEY) || "{}") || {};
    } catch {
      return {};
    }
  })();
  const [email, setEmail] = useState(prefill.email || "");
  const [userCode, setUserCode] = useState(prefill.userCode || "");
  const [fullName, setFullName] = useState(prefill.fullName || "");
  // [L5] Lỗi hiển thị ngay dưới từng ô
  const [fieldErrors, setFieldErrors] = useState({});
  const otpInputRef = useRef(null);
  const [otpValue, setOtpValue] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  // [LOGIN1] Server báo tài khoản cần khai MSSV/họ tên (lần đầu hoặc hồ sơ chưa duyệt); đã duyệt thì chỉ cần email + OTP
  const [needsProfile, setNeedsProfile] = useState(true);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState(() => {
    // [S-2] Vừa tải lại vì phiên hết hạn -> nhắc người dùng xác minh lại (chỉ hiện một lần)
    if (sessionStorage.getItem(SESSION_NOTICE_KEY)) {
      sessionStorage.removeItem(SESSION_NOTICE_KEY);
      return { text: "Phiên đăng nhập đã hết hạn. Bấm “Nhận mã OTP” để xác minh lại.", type: "warning" };
    }
    return { text: "", type: "" };
  });
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    const init = async () => {
      const user = await autoZaloLogin();
      if (user) {
        setCurrentUser(user);
        if (user.name) {
          localStorage.setItem("tuna_user_name", user.name);
        }
      }
    };
    init();
  }, []);

  // [S-2] Phiên hết hạn (server trả 401 cho token đang dùng): dọn phiên rồi tải lại trang như khi Đăng xuất
  // (tải lại để ngăn xếp nút Back được làm mới; gỡ giao diện tại chỗ làm history lùi quá trang đầu).
  // Email/MSSV đã ghi nhớ được giữ để điền sẵn; lời nhắc hiện ở màn đăng nhập sau khi tải lại.
  useEffect(() => {
    let handled = false;
    const onSessionExpired = () => {
      if (handled) return;
      handled = true;
      clearSession({ forgetLogin: false });
      sessionStorage.setItem(SESSION_NOTICE_KEY, "1");
      window.location.reload();
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, []);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    // [LOGIN1] Bước 1 chỉ cần email; MSSV/họ tên hỏi ở bước OTP khi server báo cần
    const errors = { email: validateEmail(cleanEmail) };
    setFieldErrors(errors);
    if (errors.email) {
      setStatusMsg({ text: "", type: "" });
      return;
    }
    if (loading) return;

    setLoading(true);
    setStatusMsg({ text: "", type: "" });

    try {
      const res = await fetch(`${API_BASE}/auth/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();

      if (data.success) {
        localStorage.setItem(
          LOGIN_PREFILL_KEY,
          JSON.stringify({ email: cleanEmail, userCode: userCode.trim().toUpperCase(), fullName: fullName.trim() })
        );
        setNeedsProfile(data.needsProfile !== false);
        setOtpSent(true);
        setOtpValue("");
        setCountdown(60);
        setStatusMsg({
          text: `Đã gửi mã tới ${data.targetEmail || cleanEmail}`,
          type: "success",
        });
      } else {
        // Lỗi do email -> báo ngay dưới ô email và đưa con trỏ về đó
        if (res.status === 400 && !otpSent) {
          setFieldErrors({ email: data.message });
          setTimeout(() => document.getElementById("login-email")?.focus(), 0);
        } else {
          setStatusMsg({ text: data.message || "Không thể gửi OTP!", type: "error" });
        }
      }
    } catch (err) {
      setStatusMsg({ text: friendlyError(err), type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e, codeOverride) => {
    if (e) e.preventDefault();
    const code = String(codeOverride ?? otpValue).trim();
    if (code.length < 6) {
      setFieldErrors((prev) => ({ ...prev, otp: "Nhập đủ 6 chữ số" }));
      return;
    }
    if (loading) return;
    if (needsProfile) {
      const profileErrors = {
        userCode: userCode.trim() ? "" : "Nhập MSSV",
        fullName: fullName.trim() ? "" : "Nhập họ và tên",
      };
      if (profileErrors.userCode || profileErrors.fullName) {
        setFieldErrors((prev) => ({ ...prev, ...profileErrors }));
        return;
      }
    }
    setFieldErrors((prev) => ({ ...prev, otp: "" }));

    setLoading(true);
    setStatusMsg({ text: "", type: "" });

    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanCode = userCode.trim().toUpperCase();

      const res = await fetch(`${API_BASE}/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          userCode: needsProfile ? cleanCode : undefined,
          otp: code,
          name: needsProfile ? fullName.trim() : undefined,
        }),
      });
      const data = await res.json();

      if (data.success && data.user && data.token) {
        // Lưu JWT để backend xác định danh tính (không còn dựa vào x-user-id do client tự khai)
        localStorage.setItem("token", data.token);

        // [LOGIN1] Lấy MSSV/họ tên theo server (tài khoản đã duyệt không bị ghi đè bởi ô nhập)
        const finalUser = {
          ...data.user,
          student_code: data.user.student_code || cleanCode,
          name: data.user.name || fullName.trim(),
        };
        localStorage.setItem(
          LOGIN_PREFILL_KEY,
          JSON.stringify({ email: cleanEmail, userCode: finalUser.student_code || "", fullName: finalUser.name || "" })
        );

        // Lưu đồng bộ bộ nhớ cục bộ
        localStorage.setItem("user", JSON.stringify(finalUser));
        localStorage.setItem("user_info", JSON.stringify(finalUser));
        localStorage.setItem("tuna_current_user", JSON.stringify(finalUser));
        localStorage.setItem("tuna_user_id", finalUser.student_code);
        localStorage.setItem("tuna_user_name", finalUser.name);

        setCurrentUser(finalUser);
      } else {
        setFieldErrors((prev) => ({ ...prev, otp: data.message || "Mã không đúng hoặc đã hết hạn" }));
        setOtpValue("");
        setTimeout(() => otpInputRef.current?.focus(), 0);
      }
    } catch (err) {
      setStatusMsg({ text: friendlyError(err), type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleNavigate = (target) => {
    if (target === "schedule") setShowSchedule(true);
    else if (target === "library") setShowLibrary(true);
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
    const showSent = otpSent && statusMsg.type === "success";

    return (
      <div className="login-page" data-profile={otpSent && needsProfile}>
        <div className="login-top">
          <div className="login-brand">
            <img src={logoUrl} alt="" width="48" height="48" />
            <span>TUNA</span>
          </div>
          <p className="login-headline">Hôm nay học gì, TUNA xếp sẵn cho bạn.</p>
          <LoginRoute step={otpSent ? 2 : 1} />
        </div>

        <div className="login-sheet">
          <form noValidate onSubmit={otpSent ? handleVerifyOtp : handleSendOtp}>
            {/* key: đổi bước thì khối mới trượt vào */}
            <div key={otpSent ? "otp" : "email"} className={`login-step ${otpSent ? "is-next" : ""}`}>
              <h1>{otpSent ? "Nhập mã OTP" : "Đăng nhập"}</h1>
              <p className="login-sub" role={showSent ? "status" : undefined}>
                {showSent ? statusMsg.text : otpSent ? `Mã gửi tới ${email}` : "Dùng email sinh viên do trường cấp"}
              </p>

              {statusMsg.text && !showSent && (
                <div role={statusMsg.type === "error" ? "alert" : "status"} className={`login-msg is-${statusMsg.type}`}>
                  {statusMsg.text}
                </div>
              )}

              {!otpSent && (
                <div className="login-field">
                  <label htmlFor="login-email">Email trường</label>
                  <div className={`login-input ${fieldErrors.email ? "has-error" : ""}`}>
                    <i className="bi bi-envelope" aria-hidden="true"></i>
                    <input
                      id="login-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="ten@truong.edu.vn"
                      value={email}
                      aria-invalid={!!fieldErrors.email}
                      aria-describedby={fieldErrors.email ? "err-email" : undefined}
                      onChange={(e) => {
                        setEmail(e.target.value.trim().toLowerCase());
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" }));
                      }}
                      onBlur={(e) => {
                        if (e.target.value) setFieldErrors((p) => ({ ...p, email: validateEmail(e.target.value) }));
                      }}
                    />
                  </div>
                  <LoginError id="err-email" text={fieldErrors.email} />
                </div>
              )}

              {otpSent && needsProfile && (
                <>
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
                </>
              )}

              {otpSent && (
                <div className="login-field">
                  <label htmlFor="login-otp">Mã 6 số trong email</label>
                  {/* Một ô nhập thật (trong suốt) nằm trên 6 ô vẽ, nên dán mã và tự điền từ bàn phím vẫn chạy */}
                  <div className={`login-otp ${fieldErrors.otp ? "has-error" : ""}`}>
                    <input
                      id="login-otp"
                      ref={otpInputRef}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]*"
                      maxLength={6}
                      autoFocus
                      value={otpValue}
                      disabled={loading}
                      aria-invalid={!!fieldErrors.otp}
                      aria-describedby={fieldErrors.otp ? "err-otp" : undefined}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                        setOtpValue(digits);
                        if (fieldErrors.otp) setFieldErrors((p) => ({ ...p, otp: "" }));
                        // Đủ 6 số thì tự xác nhận, không cần bấm nút
                        if (digits.length === 6) handleVerifyOtp(null, digits);
                      }}
                    />
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <span
                        key={i}
                        aria-hidden="true"
                        className={`${otpValue[i] ? "is-filled" : ""} ${i === Math.min(otpValue.length, 5) ? "is-current" : ""}`}
                      >
                        {otpValue[i] || ""}
                      </span>
                    ))}
                  </div>
                  <LoginError id="err-otp" text={fieldErrors.otp} />
                </div>
              )}

              <button type="submit" disabled={loading} className="login-cta press">
                {loading && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
                <span>
                  {otpSent ? (loading ? "Đang xác nhận…" : "Vào ứng dụng") : loading ? "Đang gửi…" : "Nhận mã OTP"}
                </span>
              </button>

              {otpSent && (
                <div className="login-links">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setNeedsProfile(true);
                      setOtpValue("");
                      setFieldErrors({});
                      setStatusMsg({ text: "", type: "" });
                    }}
                  >
                    Đổi email
                  </button>
                  <button type="button" disabled={countdown > 0 || loading} onClick={handleSendOtp}>
                    {countdown > 0 ? `Gửi lại sau ${countdown}s` : "Gửi lại mã"}
                  </button>
                </div>
              )}
            </div>
          </form>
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