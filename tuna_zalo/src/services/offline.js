// src/services/offline.js — [OFF1] Cho phép mở app khi mất mạng (phần lưu nằm ở public-web/sw.js).
const AFTER_LOAD_MS = 6000; // chờ các tab tải ngầm xong (prefetchPages) để lưu luôn một thể

const listFiles = () =>
  [...document.querySelectorAll("script[src], link[href]")]
    .map((el) => el.src || el.href)
    .concat(performance.getEntriesByType("resource").map((r) => r.name));

export const enableOffline = () => {
  // Chạy dev thì bỏ qua: tệp nguồn đổi liên tục, lưu lại chỉ gây khó hiểu
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const start = async () => {
    try {
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      setTimeout(() => reg.active?.postMessage({ type: "tuna_keep", urls: listFiles() }), AFTER_LOAD_MS);
    } catch {
      // trình duyệt chặn (ẩn danh…): app vẫn chạy bình thường khi có mạng
    }
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
};
