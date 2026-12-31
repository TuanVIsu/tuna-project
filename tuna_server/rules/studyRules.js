// rules/studyRules.js
// [RB-1] CƠ SỞ TRI THỨC: các luật "NẾU … THÌ …" của cố vấn học tập.
// Mỗi luật:
//   id, priority (ưu tiên khi nhiều luật cùng khớp), specificity (số điều kiện — luật cụ thể hơn thắng khi cùng ưu tiên),
//   when(facts)  -> danh sách các trường hợp khớp (thường là các môn)
//   then(match, facts) -> gợi ý { subject, type: 'quiz'|'flashcard'|'short', weight, reason }
//   weight: điểm cộng vào trọng số môn cho lịch tự học WRR.
// Thêm / sửa luật chỉ cần sửa file này; bộ suy diễn (engine.js) không đổi.
const fmtDate = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : '');

const LOW_ACCURACY = 0.5;
const MIN_ATTEMPTS = 10;
const STALE_DAYS = 7;
const LATE_HOUR = 20;

const rules = [
  {
    id: 'R1_EXAM_SOON',
    priority: 100,
    specificity: 2,
    description: 'Môn có lịch thi trong 7 ngày tới thì ưu tiên ôn trắc nghiệm môn đó',
    when: (f) => f.subjects.filter((s) => s.daysToExam !== null && s.daysToExam >= 0 && s.daysToExam <= 7),
    then: (s) => ({
      subject: s.name,
      type: 'quiz',
      weight: 3,
      reason: s.daysToExam === 0 ? `Hôm nay bạn thi môn ${s.name}.` : `Còn ${s.daysToExam} ngày nữa thi môn ${s.name} (${fmtDate(s.examDate)}).`,
    }),
  },
  {
    id: 'R2_STREAK_LATE',
    priority: 90,
    specificity: 3,
    description: 'Chuỗi sắp mất và đã sau 20 giờ thì giao một bài ngắn 5 phút',
    when: (f) => (!f.streak.hasToday && f.streak.hasYesterday && f.streak.current > 0 && f.hour >= LATE_HOUR ? [f] : []),
    then: (f) => ({
      subject: null,
      type: 'short',
      weight: 0,
      reason: `Đã ${f.hour} giờ, chuỗi ${f.streak.current} ngày sẽ mất nếu hôm nay bạn chưa học. Làm nhanh 1 bài khoảng 5 phút.`,
    }),
  },
  {
    id: 'R3_LOW_ACCURACY',
    priority: 80,
    specificity: 2,
    description: `Tỉ lệ đúng dưới ${LOW_ACCURACY * 100}% (từ ${MIN_ATTEMPTS} câu trong 14 ngày) thì ôn lại trắc nghiệm môn đó`,
    when: (f) => f.subjects.filter((s) => s.attempts14 >= MIN_ATTEMPTS && s.accuracy !== null && s.accuracy < LOW_ACCURACY),
    then: (s) => ({
      subject: s.name,
      type: 'quiz',
      weight: 2,
      reason: `Hai tuần qua bạn đúng ${s.correct14}/${s.attempts14} câu môn ${s.name}.`,
    }),
  },
  {
    id: 'R4_CLASS_TODAY',
    priority: 60,
    specificity: 1,
    description: 'Hôm nay có tiết môn nào thì ôn thẻ ghi nhớ môn đó',
    when: (f) => f.subjects.filter((s) => s.hasClassToday),
    then: (s) => ({
      subject: s.name,
      type: 'flashcard',
      weight: 1,
      reason: `Hôm nay có tiết môn ${s.name}: ôn thuật ngữ trước hoặc sau giờ học.`,
    }),
  },
  {
    id: 'R5_NOT_STUDIED',
    priority: 50,
    specificity: 1,
    description: `Môn ${STALE_DAYS} ngày chưa ôn thì nhắc ôn`,
    when: (f) => f.subjects.filter((s) => s.daysSinceStudy !== null && s.daysSinceStudy >= STALE_DAYS),
    then: (s) => ({
      subject: s.name,
      type: 'quiz',
      weight: 1,
      reason: `Đã ${s.daysSinceStudy} ngày bạn chưa ôn môn ${s.name}.`,
    }),
  },
  {
    id: 'R6_ROTATE',
    priority: 0,
    specificity: 0,
    fallback: true, // chỉ dùng khi không luật nào ở trên chọn được môn
    description: 'Không luật nào khớp thì xoay vòng các môn theo ngày',
    when: (f) => (f.subjects.length ? [f.subjects[f.dayOfYear % f.subjects.length]] : []),
    then: (s) => ({ subject: s.name, type: 'quiz', weight: 0, reason: `Hôm nay đến lượt ôn môn ${s.name}.` }),
  },
];

module.exports = rules;
module.exports.LOW_ACCURACY = LOW_ACCURACY; // [TD1] trang Tiến độ dùng chung mốc "cần ôn"
module.exports.MIN_ATTEMPTS = MIN_ATTEMPTS;
