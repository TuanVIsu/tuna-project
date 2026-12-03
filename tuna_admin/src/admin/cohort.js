// [KH2] Nhãn hiển thị của khóa: "K23" / "2023" / "KHÓA 2023" -> "Khóa 2023". Giá trị lưu không đổi (users.cohort = "K23").
// Chuỗi có năm 4 chữ số thì dùng năm đó; chỉ có 2 chữ số thì hiểu là 20xx khi không vượt quá năm sau,
// còn lại (VD trường đánh số "K48") giữ dạng "Khóa 48" để không đoán sai năm.
export const cohortLabel = (raw) => {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^all$/i.test(s)) return "Mọi khóa";
  const y = s.match(/(?:19|20)\d{2}/);
  if (y) return `Khóa ${y[0]}`;
  const d = s.replace(/\D/g, "").slice(-2);
  if (d.length < 2) return s;
  const nextYear = (new Date().getFullYear() + 1) % 100;
  return Number(d) <= nextYear ? `Khóa 20${d}` : `Khóa ${d}`;
};

// "K22, K23" -> ["K22", "K23"]; rỗng hoặc ALL -> []
export const splitCohorts = (raw) =>
  String(raw || "")
    .split(/[,;|\n]+/)
    .map((s) => s.trim())
    .filter((s) => s && !/^all$/i.test(s));

// Trống hoặc có "ALL" = áp dụng mọi khóa (khớp cách server hiểu)
export const isAllCohorts = (raw) => {
  const parts = String(raw || "").split(/[,;|\n]+/).map((s) => s.trim()).filter(Boolean);
  return parts.length === 0 || parts.some((s) => /^all$/i.test(s));
};
