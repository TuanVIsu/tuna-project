// src/services/push.js — [NGHI2] Bật / tắt thông báo đẩy trên thiết bị này.
import { API_BASE, getAuthToken } from "../config";

const api = async (path, body) => {
  const res = await fetch(`${API_BASE}/notifications/push/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAuthToken()}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
};

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
const isSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const toBytes = (base64url) => {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const sameKey = (sub, key) => {
  const old = sub.options?.applicationServerKey;
  if (!old) return true; // trình duyệt cũ không cho xem khóa
  const a = new Uint8Array(old);
  return a.length === key.length && a.every((v, i) => v === key[i]);
};
const currentSubscription = async () => {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
};

/** Trạng thái để hiện đúng lời nhắc: "on" | "off" | "denied" | "ios-install" | "none" (không hỗ trợ / trường chưa bật) */
export const getPushState = async () => {
  if (!getAuthToken()) return "none";
  if (!isSupported()) return isIos() && !isInstalled() ? "ios-install" : "none";
  try {
    if (!(await api("key")).enabled) return "none";
    if (Notification.permission === "denied") return "denied";
    return Notification.permission === "granted" && (await currentSubscription()) ? "on" : "off";
  } catch {
    return "none";
  }
};

const subscribe = async (publicKey) => {
  const key = toBytes(publicKey);
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // Trường đổi khóa: đăng ký cũ không nhận được tin nữa, phải tạo lại
  if (sub && !sameKey(sub, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const saved = await api("subscribe", sub.toJSON());
  if (!saved.success) throw new Error(saved.message || "Chưa bật được thông báo");
};

/** Gọi khi người dùng bấm nút (trình duyệt chỉ cho hỏi quyền sau một lần bấm). Trả về trạng thái mới. */
export const enablePush = async () => {
  // Hỏi quyền TRƯỚC mọi lệnh chờ mạng: Safari bỏ qua lời hỏi nếu không gắn liền với lần bấm
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const { enabled, publicKey } = await api("key");
  if (!enabled) return "none";
  await subscribe(publicKey);
  return "on";
};

/** Tắt trên thiết bị này; gọi cả khi đăng xuất để người dùng máy sau không nhận tin của người trước. */
export const disablePush = async () => {
  if (!isSupported()) return;
  const sub = await currentSubscription();
  if (!sub) return;
  if (getAuthToken()) await api("unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
};

/** Mở app: máy đã bật thì gửi lại đăng ký (server có thể đã xóa, hoặc trường đổi khóa). Không hỏi quyền. */
export const refreshPush = async () => {
  if (!isSupported() || !getAuthToken() || Notification.permission !== "granted" || !(await currentSubscription())) return;
  const { enabled, publicKey } = await api("key");
  if (enabled) await subscribe(publicKey);
};
