// sw.js — [NGHI2] Nhận thông báo đẩy khi web TUNA đã đóng (báo nghỉ, học bù).
// Cố ý KHÔNG lưu trang vào bộ nhớ đệm: bản web mới luôn hiện ngay sau khi đưa lên.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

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
