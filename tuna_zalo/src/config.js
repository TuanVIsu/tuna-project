// tuna_zalo/src/config.js
// Cấu hình địa chỉ backend tập trung. Có thể ghi đè qua biến môi trường Vite:
//   VITE_API_BASE=https://your-backend.example.com/api
const DEFAULT_SERVER = "https://tuna-project.onrender.com";

export const API_BASE = (import.meta.env?.VITE_API_BASE || `${DEFAULT_SERVER}/api`).replace(/\/$/, "");
export const SERVER_URL = API_BASE.replace(/\/api$/, "");

// Token đăng nhập (JWT) do backend cấp sau khi đăng nhập Google
export const getAuthToken = () => {
  const token = localStorage.getItem("token") || localStorage.getItem("user_token");
  return token && token !== "null" && token !== "undefined" ? token : null;
};

// Tự động gắn header Authorization cho mọi request gửi tới backend TUNA
export const installAuthFetch = () => {
  if (typeof window === "undefined" || window.__tunaAuthFetchInstalled) return;
  window.__tunaAuthFetchInstalled = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    try {
      const url = typeof input === "string" ? input : input?.url || "";
      const token = getAuthToken();
      if (token && url.startsWith(SERVER_URL)) {
        const headers = new Headers(init.headers || (typeof input !== "string" ? input.headers : undefined) || {});
        if (!headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
        return originalFetch(input, { ...init, headers }).then((res) => {
          // [S-1] Server gia hạn phiên (còn < 7 ngày) -> lưu token mới, người dùng không phải đăng nhập lại
          const renewed = res.headers.get("X-Renewed-Token");
          if (renewed && getAuthToken() === token) {
            localStorage.setItem("token", renewed);
            localStorage.removeItem("user_token");
          }
          // [S-2] Token đã gửi bị từ chối là chưa xác thực (hết hạn / tài khoản bị xóa) -> về màn đăng nhập
          if (res.status === 401 && getAuthToken() === token) {
            window.dispatchEvent(new CustomEvent("tuna_session_expired"));
          }
          return res;
        });
      }
    } catch (e) {
      // Không chặn request nếu có lỗi khi gắn header
    }
    return originalFetch(input, init);
  };
};
