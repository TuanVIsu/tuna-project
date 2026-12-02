// src/services/backStack.js
// [L1][L7] Nút Back của điện thoại / Zalo và phím Esc đóng lớp đang mở trên cùng
// (modal, màn xem chi tiết, tab phụ) thay vì thoát hẳn Mini App.
//
// Cách làm: mỗi lớp khi mở sẽ đẩy 1 mục vào history. Khi người dùng bấm Back,
// trình duyệt phát "popstate" -> đóng lớp trên cùng. Khi lớp bị đóng bằng nút trong app,
// ta tự lùi history 1 bước (và bỏ qua popstate sinh ra) để số mục luôn khớp số lớp.
import { useEffect, useRef } from "react";

const stack = []; // [{ id, close }]
let seq = 0;
let ignorePops = 0;
let installed = false;

const install = () => {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("popstate", () => {
    if (ignorePops > 0) {
      ignorePops -= 1;
      return;
    }
    const top = stack.pop();
    if (top) top.close();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || stack.length === 0) return;
    e.preventDefault();
    window.history.back();
  });
};

const pushLayer = (close) => {
  install();
  const id = ++seq;
  stack.push({ id, close });
  window.history.pushState({ tunaLayer: id }, "");
  return id;
};

// Lớp được đóng bằng nút trong app (không phải Back): bỏ mục history tương ứng
const releaseLayer = (id) => {
  const idx = stack.findIndex((l) => l.id === id);
  if (idx === -1) return; // đã được đóng bằng Back
  stack.splice(idx, 1);
  ignorePops += 1;
  window.history.back();
};

/**
 * Gắn một lớp vào ngăn xếp Back khi `isOpen` = true.
 * @param {boolean} isOpen
 * @param {() => void} onClose  hàm đóng lớp (được gọi khi bấm Back / Esc)
 */
export const useBackLayer = (isOpen, onClose) => {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;
    const id = pushLayer(() => closeRef.current && closeRef.current());
    return () => releaseLayer(id);
  }, [isOpen]);
};

export default useBackLayer;
