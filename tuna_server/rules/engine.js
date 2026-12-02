// rules/engine.js
// [RB-3] BỘ SUY DIỄN: suy diễn tiến (từ sự kiện tới gợi ý), chạy một lượt.
//   1. Khớp: mỗi luật trả về các trường hợp khớp với bộ nhớ làm việc.
//   2. Giải quyết xung đột: xếp theo độ ưu tiên, rồi độ cụ thể, rồi thứ tự khai báo.
//   3. Gộp: mỗi (loại, môn) chỉ giữ gợi ý của luật thắng; trọng số môn = 1 + tổng điểm của mọi luật khớp môn đó.
//   4. Giải thích: mỗi gợi ý mang theo luật đã sinh ra nó và câu "Vì sao".
const RULES = require('./studyRules');

const run = (facts, rules = RULES) => {
  const activations = [];
  rules.forEach((rule, order) => {
    if (rule.fallback) return;
    for (const m of rule.when(facts) || []) {
      activations.push({ rule, order, rec: { ...rule.then(m, facts), ruleId: rule.id } });
    }
  });

  activations.sort(
    (a, b) =>
      b.rule.priority - a.rule.priority || (b.rule.specificity || 0) - (a.rule.specificity || 0) || a.order - b.order
  );

  // Không luật nào chọn được môn -> luật dự phòng
  if (!activations.some((a) => a.rec.subject)) {
    rules.forEach((rule, order) => {
      if (!rule.fallback) return;
      for (const m of rule.when(facts) || []) activations.push({ rule, order, rec: { ...rule.then(m, facts), ruleId: rule.id } });
    });
  }

  const seen = new Set();
  const recommendations = [];
  for (const a of activations) {
    const key = `${a.rec.type}:${a.rec.subject || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    recommendations.push(a.rec);
  }

  const weights = facts.subjects.map((s) => ({
    subject: s.name,
    weight: 1 + activations.filter((a) => a.rec.subject === s.name).reduce((sum, a) => sum + (a.rec.weight || 0), 0),
  }));

  // Trọng tâm hôm nay cho Trang chủ: 1 môn trắc nghiệm + 1 môn thẻ ghi nhớ (khác môn nếu được)
  const quiz = recommendations.find((r) => r.type === 'quiz' && r.subject) || null;
  const flash =
    recommendations.find((r) => r.type === 'flashcard' && r.subject) ||
    recommendations.find((r) => r.type === 'quiz' && r.subject && r.subject !== quiz?.subject) ||
    (quiz ? { ...quiz, type: 'flashcard' } : null);
  const urgent = recommendations.find((r) => r.type === 'short') || null;

  return {
    recommendations: recommendations.slice(0, 8),
    focus: {
      quiz: quiz ? { subject: quiz.subject, reason: quiz.reason, ruleId: quiz.ruleId } : null,
      flashcard: flash ? { subject: flash.subject, reason: flash.reason, ruleId: flash.ruleId } : null,
      urgent: urgent ? { reason: urgent.reason, ruleId: urgent.ruleId } : null,
    },
    weights,
    fired: [...new Set(activations.map((a) => a.rule.id))],
  };
};

module.exports = { run, RULES };
