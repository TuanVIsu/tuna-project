// src/services/greeting.js
// [GR1] Lời chào theo giờ trên máy (giờ Việt Nam). Tách hàm thuần để test bằng node.
// 05–10 sáng · 11–12 trưa · 13–17 chiều · 18–21 tối · 22–04 khuya (trước đây 0h–5h vẫn "Chào buổi sáng")
export const greetingFor = (hour) => {
  const h = Number(hour);
  if (h >= 5 && h < 11) return "Chào buổi sáng";
  if (h >= 11 && h < 13) return "Chào buổi trưa";
  if (h >= 13 && h < 18) return "Chào buổi chiều";
  if (h >= 18 && h < 22) return "Chào buổi tối";
  return "Khuya rồi, nghỉ sớm nhé";
};
