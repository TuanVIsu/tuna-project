// src/services/avatar.js
// [A1][A2] Ảnh đại diện do sinh viên tự tải lên.
// - avatarUrlOf: dựng URL ảnh từ id + avatarVersion (server lưu ảnh trong CSDL); chưa đổi ảnh thì dùng avatar cũ.
// - makeAvatarDataUrl: cắt vuông ở giữa, thu về 256x256 JPEG (~20–40KB) trước khi gửi lên.
import { SERVER_URL } from "../config";

export const AVATAR_SIZE = 256;
const MAX_SOURCE_BYTES = 15 * 1024 * 1024; // ảnh gốc từ máy quá lớn thì từ chối ngay

export const avatarUrlOf = (u) => {
  if (!u) return "";
  const version = u.avatarVersion ?? u.avatar_version;
  const id = u.user_id ?? u.id;
  if (version && id) return `${SERVER_URL}/api/users/avatar/${encodeURIComponent(id)}?v=${encodeURIComponent(version)}`;
  return u.avatar || "";
};

const loadImage = async (file) => {
  // createImageBitmap tự xoay theo EXIF (ảnh chụp dọc từ điện thoại không bị nằm ngang)
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* thử cách dưới */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Không đọc được ảnh"));
      img.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
};

export const makeAvatarDataUrl = async (file) => {
  if (!file || !/^image\//.test(file.type || "")) throw new Error("Vui lòng chọn một tệp ảnh (JPG, PNG…)!");
  if (file.size > MAX_SOURCE_BYTES) throw new Error("Ảnh quá lớn (tối đa 15MB), hãy chọn ảnh khác!");
  const img = await loadImage(file).catch(() => {
    throw new Error("Không đọc được ảnh này, hãy chọn ảnh khác!");
  });
  const w = img.width;
  const h = img.height;
  const side = Math.min(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; // ảnh PNG trong suốt -> nền trắng khi chuyển sang JPEG
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  if (typeof img.close === "function") img.close();
  return canvas.toDataURL("image/jpeg", 0.85);
};
