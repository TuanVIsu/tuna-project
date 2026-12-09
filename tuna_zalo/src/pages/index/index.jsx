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
const EMAIL_DOMAIN = ".ctuet.edu.vn";

const validateEmail = (value) => {
  const v = value.trim().toLowerCase();
  if (!v) return "Nhập email trường";
  if (!/^[^\s@]+@[^\s@]+$/.test(v)) return "Email chưa đúng định dạng";
  if (!v.endsWith(EMAIL_DOMAIN)) return `Email phải kết thúc bằng ${EMAIL_DOMAIN}`;
  return "";
};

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
        setStatusMsg({ text: data.message || "Không thể gửi OTP!", type: "error" });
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
    const inputCls = (hasError) =>
      `w-full h-11 px-3 rounded-xl border text-sm font-semibold text-slate-900 bg-slate-50 focus:outline-none focus:bg-white disabled:opacity-60 ${
        hasError ? "border-rose-500 focus:border-rose-500" : "border-slate-200 focus:border-[#0045ce]"
      }`;
    const FieldError = ({ id, text }) =>
      text ? (
        <p id={id} className="text-xs text-rose-700 font-semibold m-0 mt-1">
          {text}
        </p>
      ) : null;

    return (
      <div className="position-fixed top-0 start-0 w-100 h-100 bg-[#F8FAFC] d-flex flex-column align-items-center justify-content-center p-3 z-50">
        <div className="w-100 max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-200">
          <div className="text-center mb-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0045ce] flex items-center justify-center text-xl mx-auto mb-2">
              <i className="bi bi-shield-check" aria-hidden="true"></i>
            </div>
            <h1 className="font-bold text-slate-900 text-base m-0">Đăng nhập TUNA</h1>
            <p className="text-xs text-slate-500 m-0 mt-0.5">Dùng email {EMAIL_DOMAIN}</p>
          </div>

          {statusMsg.text && (
            <div
              role={statusMsg.type === "error" ? "alert" : "status"}
              className={`p-2.5 rounded-xl text-xs font-semibold mb-3 leading-snug break-words ${
                statusMsg.type === "error"
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : statusMsg.type === "warning"
                  ? "bg-amber-50 text-amber-900 border border-amber-200"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <form noValidate onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-3">
            <div>
              <label htmlFor="login-email" className="text-xs font-bold text-slate-700 block mb-1">Email trường</label>
              <input
                id="login-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                disabled={otpSent}
                placeholder={`ten${EMAIL_DOMAIN}`}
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
                className={inputCls(fieldErrors.email)}
              />
              <FieldError id="err-email" text={fieldErrors.email} />
            </div>

            {otpSent && needsProfile && (
              <>
                <p className="text-xs text-slate-600 m-0 leading-snug">
                  Lần đầu đăng nhập: khai MSSV và họ tên. Hồ sơ sẽ được giảng viên duyệt.
                </p>
                <div>
                  <label htmlFor="login-code" className="text-xs font-bold text-slate-700 block mb-1">MSSV</label>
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
                    className={`${inputCls(fieldErrors.userCode)} uppercase`}
                  />
                  <FieldError id="err-code" text={fieldErrors.userCode} />
                </div>

                <div>
                  <label htmlFor="login-name" className="text-xs font-bold text-slate-700 block mb-1">Họ và tên</label>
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
                    className={inputCls(fieldErrors.fullName)}
                  />
                  <FieldError id="err-name" text={fieldErrors.fullName} />
                </div>
              </>
            )}

            {otpSent && (
              <div className="pt-1 animate-in slide-in-from-top">
                <label htmlFor="login-otp" className="text-xs font-bold text-emerald-800 block mb-1">Mã OTP (6 số trong email)</label>
                <input
                  id="login-otp"
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  autoFocus
                  placeholder="••••••"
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
                  className={`w-full h-12 rounded-xl border text-center text-xl font-bold tracking-[0.4em] text-[#0045ce] focus:outline-none ${
                    fieldErrors.otp ? "bg-rose-50 border-rose-500" : "bg-emerald-50 border-emerald-300 focus:border-emerald-600"
                  }`}
                />
                <FieldError id="err-otp" text={fieldErrors.otp} />
              </div>
            )}

            {!otpSent ? (
              <button
                type="submit"
                disabled={loading}
                className="press w-full h-12 bg-[#0045ce] text-white font-bold rounded-xl text-sm border-0 shadow-md mt-1 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
                    <span>Đang gửi…</span>
                  </>
                ) : (
                  <span>Nhận mã OTP</span>
                )}
              </button>
            ) : (
              <div className="space-y-1 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="press w-full h-12 bg-emerald-700 text-white font-bold rounded-xl text-sm border-0 shadow-md flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
                      <span>Đang xác nhận…</span>
                    </>
                  ) : (
                    <span>Vào ứng dụng</span>
                  )}
                </button>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setNeedsProfile(true);
                      setOtpValue("");
                      setFieldErrors({});
                      setStatusMsg({ text: "", type: "" });
                    }}
                    className="h-11 px-1 text-slate-600 font-bold border-0 bg-transparent"
                  >
                    Đổi email
                  </button>

                  <button
                    type="button"
                    disabled={countdown > 0 || loading}
                    onClick={handleSendOtp}
                    className="h-11 px-1 text-[#0045ce] font-bold border-0 bg-transparent"
                  >
                    {countdown > 0 ? `Gửi lại sau ${countdown}s` : "Gửi lại mã"}
                  </button>
                </div>
              </div>
            )}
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