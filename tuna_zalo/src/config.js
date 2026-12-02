// tuna_zalo/src/config.js
// Cấu hình địa chỉ backend tập trung. Có thể ghi đè qua biến môi trường Vite:
//   VITE_API_BASE=https://your-backend.example.com/api
const DEFAULT_SERVER = "https://tuna-project.onrender.com";

export const API_BASE = (import.meta.env?.VITE_API_BASE || `${DEFAULT_SERVER}/api`).replace(/\/$/, "");
export const SERVER_URL = API_BASE.replace(/\/api$/, "");

// Token đăng nhập (JWT) do backend cấp sau khi xác thực OTP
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
        return originalFetch(input, { ...init, headers });
      }
    } catch (e) {
      // Không chặn request nếu có lỗi khi gắn header
    }
    return originalFetch(input, init);
  };
};
