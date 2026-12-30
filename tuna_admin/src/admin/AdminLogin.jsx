// src/admin/AdminLogin.jsx
import { useState, useEffect } from "react";
import logoImg from "../assets/logo.png";
import { AdminToast, useAdminToast } from "./components/AdminToast";

// Đổi đường dẫn trỏ thẳng đến máy chủ Render
const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

// [UI-LOGIN2] Hình minh họa: thời khóa biểu, biểu đồ, chồng sách (vẽ bằng SVG, chuyển động nằm trong admin.css)
const DAYS = ["T2", "T3", "T4", "T5", "T6"];
const LESSONS = [
  { d: 0, y: 84, h: 44, c: "#185bf0" },
  { d: 1, y: 114, h: 60, c: "#93c5fd" },
  { d: 2, y: 84, h: 30, c: "#f59e0b" },
  { d: 2, y: 132, h: 56, c: "#185bf0" },
  { d: 3, y: 98, h: 44, c: "#93c5fd" },
  { d: 4, y: 84, h: 60, c: "#185bf0" },
  { d: 0, y: 144, h: 44, c: "#bfdbfe" },
];
const LoginArt = () => (
  <svg className="lg-art" viewBox="0 0 440 330" fill="none" aria-hidden="true">
    <rect x="20" y="20" width="330" height="222" rx="20" fill="#fff" />
    {DAYS.map((d, i) => (
      <text key={d} x={65 + i * 60} y="56" textAnchor="middle" fontSize="15" fontWeight="700" fill="#475569">{d}</text>
    ))}
    {[70, 116, 162, 208].map((y) => (
      <path key={y} d={`M36 ${y}H334`} stroke="#e2e8f0" strokeWidth="1.5" />
    ))}
    {LESSONS.map((l, i) => (
      <rect key={i} className="lg-lesson" style={{ "--i": i }} x={40 + l.d * 60} y={l.y} width="50" height={l.h} rx="8" fill={l.c} />
    ))}
    <g className="lg-books">
      <rect x="36" y="286" width="168" height="26" rx="6" fill="#0b2466" />
      <rect x="50" y="286" width="8" height="26" fill="#f59e0b" />
      <rect x="50" y="260" width="140" height="26" rx="6" fill="#bfdbfe" />
      <rect x="164" y="260" width="8" height="26" fill="#185bf0" />
    </g>
    <g className="lg-chart">
      <rect x="262" y="178" width="160" height="134" rx="18" fill="#0b2466" />
      {[34, 52, 44, 76].map((h, i) => (
        <rect key={i} className="lg-bar" style={{ "--i": i }} x={284 + i * 31} y={290 - h} width="20" height={h} rx="5" fill={i === 3 ? "#f59e0b" : "#93c5fd"} />
      ))}
    </g>
  </svg>
);

export const AdminLogin = ({ onLoginSuccess }) => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Modal xin cấp quyền qua Google
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [googleUser, setGoogleUser] = useState(null);
  const [requestedRole, setRequestedRole] = useState("instructor");
  const [requestReason, setRequestReason] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Modal yêu cầu Super Admin cấp lại mật khẩu
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotNote, setForgotNote] = useState("");
  const [submittingForgot, setSubmittingForgot] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState({ type: "", text: "" });

  // 1. Xử lý khi đăng nhập qua Nút Google chính
  const handleGoogleLoginResponse = async (response) => {
    setErrorMsg("");
    setSuccessMsg("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/auth/admin-google-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          credential: response.credential,
          intent: "login" 
        }),
      });

      const data = await res.json();

      if (data.success) {
        localStorage.setItem("admin_token", data.token);
        localStorage.setItem("admin_profile", JSON.stringify(data.admin));
        if (onLoginSuccess) onLoginSuccess(data.admin);
      } else {
        setErrorMsg(data.message || "Tài khoản Google này chưa được cấp quyền quản trị trên hệ thống!");
      }
    } catch (err) {
      setErrorMsg("Không thể kết nối đến máy chủ Backend!");
    } finally {
      setLoading(false);
    }
  };

  // Khởi tạo nút Google Sign-In chính
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    const initGsi = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: handleGoogleLoginResponse,
        });

        const target = document.getElementById("googleCustomBtn");
        if (target) {
          window.google.accounts.id.renderButton(target, {
            theme: "outline",
            size: "large",
            // Google chỉ nhận số px: lấy theo khung để không tràn trên điện thoại nhỏ
            width: Math.min(330, target.clientWidth || 330),
            shape: "pill",
            text: "continue_with",
          });
        }
      }
    };

    if (window.google?.accounts?.id) {
      initGsi();
    } else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = initGsi;
      document.body.appendChild(script);
    }
  }, []);

  // 2. Kích hoạt luồng "Yêu cầu cấp quyền" bằng Google OAuth2 Token Client
  const handleTriggerGoogleAccessRequest = () => {
    setErrorMsg("");
    setSuccessMsg("");

    if (!window.google?.accounts?.oauth2) {
      showToast("Đang tải dịch vụ xác thực Google, vui lòng thử lại sau 2 giây.");
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: "email profile openid",
      callback: async (tokenResponse) => {
        if (tokenResponse && tokenResponse.access_token) {
          setLoading(true);
          try {
            const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
              headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
            });
            const userInfo = await userInfoRes.json();

            if (userInfo && userInfo.email) {
              setGoogleUser({
                name: userInfo.name || "Người dùng Google",
                email: userInfo.email,
                avatar: userInfo.picture || "",
                googleId: userInfo.sub,
              });
              setShowPermissionModal(true);
            } else {
              setErrorMsg("Không lấy được thông tin từ tài khoản Google đã chọn.");
            }
          } catch (err) {
            setErrorMsg("Lỗi khi kết nối đến dịch vụ xác thực Google.");
          } finally {
            setLoading(false);
          }
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: "select_account" });
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/auth/admin-password-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, password }),
      });

      const data = await res.json();
      if (data.success) {
        localStorage.setItem("admin_token", data.token);
        localStorage.setItem("admin_profile", JSON.stringify(data.admin));
        if (onLoginSuccess) onLoginSuccess(data.admin);
      } else {
        setErrorMsg(data.message || "Tài khoản hoặc mật khẩu không chính xác.");
      }
    } catch (err) {
      setErrorMsg("Không thể kết nối đến máy chủ Backend!");
    } finally {
      setLoading(false);
    }
  };

  // Gửi đơn xin cấp quyền quản trị
  const handleSendPermissionRequest = async (e) => {
    e.preventDefault();
    if (!googleUser) return;
    setSubmittingRequest(true);

    try {
      const res = await fetch(`${API_BASE}/auth/admin-request-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: googleUser.name,
          email: googleUser.email,
          avatar: googleUser.avatar,
          requestedRole,
          reason: requestReason,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setShowPermissionModal(false);
        setSuccessMsg("Đã gửi yêu cầu. Bạn dùng được sau khi quản trị viên duyệt.");
        setRequestReason("");
      } else {
        showToast(data.message || "Lỗi khi gửi yêu cầu.");
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ khi gửi đơn.");
    } finally {
      setSubmittingRequest(false);
    }
  };

  // Gửi yêu cầu quên mật khẩu
  const handleSendForgotPasswordRequest = async (e) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setSubmittingForgot(true);
    setForgotFeedback({ type: "", text: "" });

    try {
      const res = await fetch(`${API_BASE}/auth/admin-request-reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail,
          note: forgotNote,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setShowForgotModal(false);
        setSuccessMsg("Đã gửi yêu cầu. Quản trị viên sẽ đặt lại mật khẩu cho bạn.");
        setForgotEmail("");
        setForgotNote("");
      } else {
        setForgotFeedback({ type: "danger", text: data.message || "Lỗi gửi yêu cầu." });
      }
    } catch (err) {
      setForgotFeedback({ type: "danger", text: "Lỗi kết nối máy chủ khi gửi đơn." });
    } finally {
      setSubmittingForgot(false);
    }
  };

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
    <div className="lg-page">
      <section className="lg-side">
        <div className="lg-brand">
          <img src={logoImg} alt="" width="48" height="48" />
          <span>TUNA Quản trị</span>
        </div>
        <p className="lg-lead">Quản lý lịch học, học liệu và sinh viên của trường.</p>
        <LoginArt />
      </section>

      <main className="lg-main">
        <div className="lg-form">
          <h1>Đăng nhập</h1>

          {errorMsg && (
            <div role="alert" className="lg-msg is-error">
              <i className="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div role="status" className="lg-msg">
              <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handlePasswordLogin}>
            <label htmlFor="lg-account">Email hoặc tên đăng nhập</label>
            <div className={`lg-input ${errorMsg ? "has-error" : ""}`}>
              <i className="bi bi-person" aria-hidden="true"></i>
              <input
                id="lg-account"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
              />
            </div>

            <label htmlFor="lg-password">Mật khẩu</label>
            <div className={`lg-input ${errorMsg ? "has-error" : ""}`}>
              <i className="bi bi-lock" aria-hidden="true"></i>
              <input
                id="lg-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="lg-eye"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              >
                <i className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"}`} aria-hidden="true"></i>
              </button>
            </div>

            <div className="text-end">
              <button
                type="button"
                className="lg-link"
                onClick={() => {
                  setForgotFeedback({ type: "", text: "" });
                  setForgotEmail(account.includes("@") ? account : "");
                  setShowForgotModal(true);
                }}
              >
                Quên mật khẩu?
              </button>
            </div>

            <button type="submit" disabled={loading} className="lg-cta">
              {loading && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
              <span>{loading ? "Đang xử lý…" : "Đăng nhập"}</span>
            </button>
          </form>

          {GOOGLE_CLIENT_ID && (
            <>
              <div className="lg-or">hoặc</div>
              <div id="googleCustomBtn" className="lg-google"></div>
            </>
          )}

          <p className="lg-ask">
            Chưa có tài khoản?{" "}
            <button type="button" className="lg-link" onClick={handleTriggerGoogleAccessRequest}>
              Yêu cầu cấp quyền
            </button>
          </p>
        </div>
      </main>

      {/* Modal 1: Cấp quyền Google */}
      {showPermissionModal && googleUser && (
        <div
          className="modal show d-block p-3 lg-modal"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(6px)", zIndex: 1050 }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "440px" }}>
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: "20px", backgroundColor: "#ffffff", overflow: "hidden" }}>
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2">
                <div className="d-flex align-items-center gap-2.5">
                  <div
                    className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                    style={{ width: "36px", height: "36px", background: "#EFF6FF", color: "#2563eb" }}
                  >
                    <i className="bi bi-shield-check fs-5"></i>
                  </div>
                  <div>
                    <h6 className="fw-bold mb-0 text-dark" style={{ fontSize: "15px", letterSpacing: "-0.2px" }}>
                      Xin cấp quyền
                    </h6>
                    <small className="text-muted" style={{ fontSize: "12px" }}>
                      Xác thực qua tài khoản Google
                    </small>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPermissionModal(false)}
                  aria-label="Đóng"
                  className="btn btn-sm btn-light rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 text-secondary p-0"
                  style={{ width: "40px", height: "40px" }}
                >
                  <i className="bi bi-x-lg" style={{ fontSize: "12px" }}></i>
                </button>
              </div>

              <form onSubmit={handleSendPermissionRequest}>
                <div className="modal-body px-4 py-3 d-flex flex-column gap-3">
                  <div className="p-2.5 px-3 rounded-3 d-flex align-items-center gap-3" style={{ background: "#F8FAFC", border: "1px solid #E2E8F0" }}>
                    <img
                      src={googleUser.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(googleUser.name)}&background=2563eb&color=fff&bold=true`}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(googleUser.name)}&background=2563eb&color=fff&bold=true`;
                      }}
                      alt="Google Avatar"
                      className="rounded-circle border flex-shrink-0"
                      style={{ width: "40px", height: "40px", objectFit: "cover" }}
                    />
                    <div className="overflow-hidden flex-grow-1">
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <span className="fw-semibold text-dark" style={{ fontSize: "13px" }}>
                          {googleUser.name}
                        </span>
                        <span
                          className="badge d-inline-flex align-items-center gap-1 px-1.5 py-0.5 rounded"
                          style={{
                            background: "#ECFDF5",
                            color: "#059669",
                            border: "1px solid #A7F3D0",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          <i className="bi bi-check2"></i> Đã xác thực
                        </span>
                      </div>
                      <small className="text-secondary d-block mt-0.5" style={{ fontSize: "12px", overflowWrap: "anywhere" }}>
                        {googleUser.email.split("@")[0]}<wbr />@{googleUser.email.split("@")[1]}
                      </small>
                    </div>
                  </div>

                  <div>
                    <label className="form-label text-secondary fw-bold mb-1.5" style={{ fontSize: "12px" }}>
                      Vai trò đề xuất
                    </label>
                    <select
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value)}
                      className="form-select shadow-none"
                      style={{
                        fontSize: "13px",
                        height: "40px",
                        borderRadius: "10px",
                        borderColor: "#CBD5E1",
                        background: "#ffffff",
                        fontWeight: "500",
                        color: "#1E293B",
                      }}
                    >
                      <option value="instructor">Giảng viên, trợ giảng</option>
                    
                    </select>
                  </div>

                  <div>
                    <label className="form-label text-secondary fw-bold mb-1.5" style={{ fontSize: "12px" }}>
                      Lý do & bộ môn phụ trách
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={requestReason}
                      onChange={(e) => setRequestReason(e.target.value)}
                      placeholder="VD: Tôi là giảng viên phụ trách môn Hệ thống phân tán, cần cấp quyền để đăng tải học liệu..."
                      className="form-control shadow-none"
                      style={{
                        fontSize: "13px",
                        borderRadius: "10px",
                        borderColor: "#CBD5E1",
                        background: "#ffffff",
                        resize: "none",
                        lineHeight: "1.5",
                      }}
                    ></textarea>
                  </div>
                </div>

                <div className="modal-footer border-0 px-4 pt-2 pb-4 d-flex justify-content-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPermissionModal(false)}
                    className="btn btn-light rounded-pill px-3.5 py-1.5 text-secondary fw-semibold border shadow-none"
                    style={{ fontSize: "14px", height: "42px" }}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submittingRequest}
                    className="btn btn-primary rounded-pill px-4 py-1.5 fw-semibold shadow-sm border-0"
                    style={{ background: "linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)", fontSize: "14px", height: "42px" }}
                  >
                    {submittingRequest ? "Đang gửi..." : "Gửi yêu cầu"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Quên mật khẩu */}
      {showForgotModal && (
        <div
          className="modal show d-block p-3 lg-modal"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(6px)", zIndex: 1050 }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "420px" }}>
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: "20px", backgroundColor: "#ffffff", overflow: "hidden" }}>
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2">
                <div className="d-flex align-items-center gap-2.5">
                  <div
                    className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                    style={{ width: "36px", height: "36px", background: "#EFF6FF", color: "#2563eb" }}
                  >
                    <i className="bi bi-key-fill fs-5"></i>
                  </div>
                  <div>
                    <h6 className="fw-bold mb-0 text-dark" style={{ fontSize: "15px", letterSpacing: "-0.2px" }}>
                      Quên mật khẩu
                    </h6>
                    <small className="text-muted" style={{ fontSize: "12px" }}>
                      Quản trị viên sẽ đặt lại cho bạn
                    </small>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  aria-label="Đóng"
                  className="btn btn-sm btn-light rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 text-secondary p-0"
                  style={{ width: "40px", height: "40px" }}
                >
                  <i className="bi bi-x-lg" style={{ fontSize: "12px" }}></i>
                </button>
              </div>

              <form onSubmit={handleSendForgotPasswordRequest}>
                <div className="modal-body px-4 py-3 d-flex flex-column gap-3">
                  {forgotFeedback.text && (
                    <div className={`p-2.5 rounded-3 d-flex align-items-center gap-2 text-${forgotFeedback.type} bg-${forgotFeedback.type}-subtle border border-${forgotFeedback.type}-subtle`} style={{ fontSize: "12px" }}>
                      <i className="bi bi-exclamation-triangle-fill"></i>
                      <span>{forgotFeedback.text}</span>
                    </div>
                  )}

                  <div>
                    <label className="form-label text-secondary fw-bold mb-1.5" style={{ fontSize: "12px" }}>
                      Email tài khoản quản trị <span className="text-danger">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="VD: giangvien@ctuet.edu.vn"
                      className="form-control shadow-none"
                      style={{
                        fontSize: "13px",
                        height: "40px",
                        borderRadius: "10px",
                        borderColor: "#CBD5E1",
                        background: "#ffffff",
                      }}
                    />
                  </div>

                  <div>
                    <label className="form-label text-secondary fw-bold mb-1.5" style={{ fontSize: "12px" }}>
                      Ghi chú (không bắt buộc)
                    </label>
                    <textarea
                      rows={2}
                      value={forgotNote}
                      onChange={(e) => setForgotNote(e.target.value)}
                      placeholder="VD: Cần cấp lại gấp để nhập học liệu..."
                      className="form-control shadow-none"
                      style={{
                        fontSize: "13px",
                        borderRadius: "10px",
                        borderColor: "#CBD5E1",
                        background: "#ffffff",
                        resize: "none",
                        lineHeight: "1.5",
                      }}
                    ></textarea>
                  </div>
                </div>

                <div className="modal-footer border-0 px-4 pt-2 pb-4 d-flex justify-content-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="btn btn-light rounded-pill px-3.5 py-1.5 text-secondary fw-semibold border shadow-none"
                    style={{ fontSize: "14px", height: "42px" }}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submittingForgot}
                    className="btn btn-primary rounded-pill px-4 py-1.5 fw-semibold shadow-sm border-0"
                    style={{ background: "#185bf0", fontSize: "14px", height: "42px" }}
                  >
                    {submittingForgot ? "Đang gửi..." : "Gửi yêu cầu"}
                  </button>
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

export default AdminLogin;