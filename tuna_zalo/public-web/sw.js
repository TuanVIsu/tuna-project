// sw.js — hai việc:
//  [NGHI2] Nhận thông báo đẩy khi web TUNA đã đóng (báo nghỉ, đổi lịch, lịch thi…).
//  [OFF1]  Giữ lại vỏ app để mất mạng vẫn mở được và xem thời khóa biểu đã lưu trong máy.
// Trang luôn lấy bản mới từ mạng trước, chỉ dùng bản lưu khi không có mạng, nên bản web mới vẫn hiện ngay.
// KHÔNG lưu dữ liệu từ máy chủ (API ở tên miền khác): bản lưu không chứa thông tin cá nhân.
const CACHE = "tuna-vo-app-v1";
const PAGE_KEY = "/";
const KEEP = 80; // số tệp giữ tối đa trước khi dọn tệp của bản cũ
const isBuildFile = (path) => path.startsWith("/assets/"); // tên tệp có mã băm: nội dung không bao giờ đổi
const isShellFile = (path) => isBuildFile(path) || path.startsWith("/icons/") || path === "/polyfill.js" || path === "/manifest.webmanifest";

const isHtml = (res) => (res.headers.get("content-type") || "").includes("text/html");
const store = async (key, res) => {
  const cache = await caches.open(CACHE);
  await cache.put(key, res);
};
const loadPage = async (request) => {
  const res = await fetch(request);
  if (res.ok && !res.redirected && isHtml(res)) await store(PAGE_KEY, res.clone()).catch(() => {});
  return res;
};
// Trang tĩnh trả index.html cho tệp không tồn tại: không được lưu nhầm trang HTML thành tệp JS
const loadFile = async (request) => {
  const res = await fetch(request);
  if (res.ok && !isHtml(res)) await store(request.url, res.clone()).catch(() => {});
  return res;
};

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(loadPage(PAGE_KEY).catch(() => {}));
});
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      loadPage(request).catch(async (err) => {
        const saved = await caches.match(PAGE_KEY);
        if (saved) return saved;
        throw err;
      })
    );
    return;
  }
  if (!isShellFile(url.pathname)) return;
  event.respondWith(
    (async () => {
      const saved = await caches.match(request.url);
      if (saved && isBuildFile(url.pathname)) return saved;
      return loadFile(request).catch((err) => {
        if (saved) return saved;
        throw err;
      });
    })()
  );
});

// Trang gửi danh sách tệp nó đang dùng: lưu tệp còn thiếu, dọn tệp của các bản web cũ khi đã quá nhiều
const keepFiles = async (urls) => {
  const wanted = [...new Set(urls)].filter((u) => {
    try {
      const url = new URL(u);
      return url.origin === self.location.origin && isShellFile(url.pathname);
    } catch (e) {
      return false;
    }
  });
  const cache = await caches.open(CACHE);
  await Promise.all(wanted.map(async (u) => (await cache.match(u)) || loadFile(new Request(u)).catch(() => {})));
  const keys = await cache.keys();
  if (keys.length <= KEEP) return;
  await Promise.all(keys.filter((k) => isBuildFile(new URL(k.url).pathname) && !wanted.includes(k.url)).map((k) => cache.delete(k)));
};
self.addEventListener("message", (event) => {
  if (event.data?.type === "tuna_keep" && Array.isArray(event.data.urls)) event.waitUntil(keepFiles(event.data.urls));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    // nội dung lạ: vẫn hiện thông báo chung (trình duyệt bắt buộc mỗi tin đẩy phải hiện một thông báo)
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "TUNA", {
      body: data.body || "Bạn có thông báo mới.",
      icon: "/icons/icon-192.png",
      tag: data.tag || undefined, // cùng một buổi học: tin mới thay tin cũ
      renotify: Boolean(data.tag),
      data: { tab: data.tab || "" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tab = event.notification.data?.tab || "";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow(tab ? `/?mo=${encodeURIComponent(tab)}` : "/");
      open.postMessage({ type: "tuna_open", tab });
      return open.focus();
    })
  );
});
