// config/streak.js
// Hằng số streak dùng chung cho streak.routes (cộng XP) và student.routes (thông báo chuông),
// để câu chữ thông báo luôn khớp số XP thật.
const DAILY_CHECKIN_XP = 10;

// [H1] "Hôm nay" theo giờ Việt Nam (UTC+7). Server/DB chạy UTC nên CURRENT_DATE lệch 1 ngày từ 0h–7h sáng.
const TODAY_VN = `(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;

module.exports = { DAILY_CHECKIN_XP, TODAY_VN };
