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

// [SC5] Năm/kỳ hiện tại của một khóa (để trang TKB mở đúng kỳ đang học thay vì luôn "Năm 1 Kỳ 1").
// Năm học bắt đầu tháng 9. spy=3: T9–T12 kỳ 1, T1–T5 kỳ 2, T6–T8 kỳ 3; spy=2: T9–T1 kỳ 1, T2–T8 kỳ 2.
// admissionYear thiếu thì suy từ mã khóa ("K24" -> 2024). Kết quả kẹp trong Năm 1–maxYear.
export const currentTermOf = (cohort, admissionYear, semestersPerYear = 3, maxYear = 4, today = new Date()) => {
  let adm = Number(admissionYear) || 0;
  if (!adm) {
    const m = String(cohort || "").match(/(?:19|20)\d{2}/);
    const d = String(cohort || "").replace(/\D/g, "").slice(-2);
    adm = m ? Number(m[0]) : d.length === 2 ? 2000 + Number(d) : 0;
  }
  if (!adm) return { year: 1, semester: 1 };
  const month = today.getMonth() + 1;
  const spy = Number(semestersPerYear) === 2 ? 2 : 3;
  const year = today.getFullYear() - adm + (month >= 9 ? 1 : 0);
  let semester;
  if (spy === 2) semester = month >= 9 || month === 1 ? 1 : 2;
  else semester = month >= 9 ? 1 : month <= 5 ? 2 : 3;
  if (year < 1) return { year: 1, semester: 1 };
  if (year > maxYear) return { year: maxYear, semester: spy };
  return { year, semester };
};

// [UI-MJ2] Gọn danh sách khóa cho 1 ô bảng (luôn 1 dòng dù ngành áp dụng nhiều khóa):
//  - ALL / trống           -> { kind: "all" }
//  - 1–2 khóa              -> { kind: "list", shown: ["Khóa 2023", "Khóa 2024"] }
//  - >= 3 khóa liên tiếp    -> { kind: "range", from: "2022", to: "2026", count: 5 }
//  - >= 3 khóa rời rạc      -> { kind: "more", shown: [2 khóa đầu], rest: số khóa còn lại }
// Mọi kết quả (trừ all) có `full` = toàn bộ nhãn đã sắp theo năm, bỏ trùng ("K23" và "Khóa 2023" là 1 khóa).
export const compactCohorts = (raw, maxShown = 2) => {
  if (isAllCohorts(raw)) return { kind: "all", full: [] };
  const seen = new Map();
  splitCohorts(raw).forEach((c) => {
    const label = cohortLabel(c);
    if (!seen.has(label)) seen.set(label, Number(label.replace(/\D/g, "")) || null);
  });
  const items = [...seen.entries()].sort((a, b) => (a[1] ?? Infinity) - (b[1] ?? Infinity) || a[0].localeCompare(b[0]));
  const full = items.map(([l]) => l);
  if (full.length <= maxShown) return { kind: "list", shown: full, full };
  const nums = items.map(([, n]) => n);
  const consecutive = nums.every((n, i) => n !== null && (i === 0 || n === nums[i - 1] + 1));
  if (consecutive) return { kind: "range", from: String(nums[0]), to: String(nums[nums.length - 1]), count: full.length, full };
  return { kind: "more", shown: full.slice(0, maxShown), rest: full.length - maxShown, full };
};
