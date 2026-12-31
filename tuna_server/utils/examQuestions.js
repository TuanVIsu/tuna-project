// utils/examQuestions.js — [EX2] Lưu câu hỏi của đề thi (dùng chung cho soạn đề tay và nạp Excel).
// Bảng questions không cho hai câu trùng (trường + môn + nội dung). Trước đây tạo đề có câu đã nằm trong ngân hàng thì
// báo lỗi 500 và không lưu được đề. Nay dùng lại câu đã có:
//  - nội dung giống hệt            -> gắn câu cũ vào đề;
//  - khác đáp án/phương án, câu cũ không thuộc đề nào khác -> cập nhật câu cũ theo đề mới;
//  - khác đáp án/phương án, câu cũ đang nằm trong đề khác  -> báo rõ câu nào, KHÔNG tự sửa đề kia.
const { normalizeOptions } = require('./aiQuota');

const LETTERS = ['A', 'B', 'C', 'D'];
const parseJson = (v, fallback) => {
  if (v == null) return fallback;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fallback; }
};

// Các route lưu phương án theo 3 dạng: ["A. x"], [{ key, text }], { A: x } -> cùng về ["x", ...] để so sánh
const optionTexts = (raw) => {
  const v = parseJson(raw, []);
  const list = Array.isArray(v)
    ? v.map((o) => (o && typeof o === 'object' ? o.text : o))
    : LETTERS.map((k) => v?.[k]);
  return normalizeOptions(list.map((x) => String(x ?? '').trim())).map((s) => String(s).replace(/^[A-D][.)]\s*/i, '').trim().toLowerCase());
};
const answerLetter = (a) => String(a || '').trim().charAt(0).toUpperCase();

class ExamQuestionConflict extends Error {
  constructor(rows) {
    super(
      `Câu ${rows.join(', ')} trùng nội dung với câu đã có trong đề (đề này hoặc đề khác cùng môn) nhưng khác phương án hoặc đáp án. ` +
      'Hãy sửa lại cho khớp, hoặc đổi cách viết câu hỏi nếu đây là câu khác.'
    );
    this.status = 409;
    this.rows = rows;
  }
}

/**
 * Lưu toàn bộ câu của một đề trong giao dịch của `client`.
 * items: [{ question, options (jsonb), answer, explain, flashcard: {front, back} | null }]
 * Trả về số câu thật sự có trong đề (câu lặp lại y hệt trong cùng một đề chỉ tính một lần).
 */
const saveExamQuestions = async (client, { examId, subject, subjectCode, items }) => {
  const inThisExam = new Set();
  const conflicts = [];
  let order = 0;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const isFlash = Boolean(it.flashcard);
    const { rows: found } = await client.query(
      `SELECT q.id, q.options, q.answer, q.flashcard_data, q.status,
              EXISTS (SELECT 1 FROM exam_test_items e WHERE e.question_id = q.id) AS used
       FROM questions q WHERE q.subject = $1 AND q.question = $2 LIMIT 1 FOR UPDATE OF q`,
      [subject, it.question]
    );
    const old = found[0];
    let id;

    if (!old) {
      const ins = await client.query(
        `INSERT INTO questions (subject, subject_code, difficulty, question, options, answer, explain, flashcard_data, kind, is_verified)
         VALUES ($1, $2, 'Căn bản', $3, $4, $5, $6, $7, $8, TRUE) RETURNING id`,
        [subject, subjectCode || null, it.question, JSON.stringify(it.options), it.answer, it.explain || null,
          isFlash ? JSON.stringify(it.flashcard) : null, isFlash ? 'flashcard' : 'quiz']
      );
      id = ins.rows[0].id;
    } else {
      id = old.id;
      const oldCard = parseJson(old.flashcard_data, null);
      const oldHasQuiz = Boolean(answerLetter(old.answer));
      const sameQuiz = oldHasQuiz && answerLetter(old.answer) === answerLetter(it.answer)
        && JSON.stringify(optionTexts(old.options)) === JSON.stringify(optionTexts(it.options));
      const sameCard = Boolean(oldCard) && String(oldCard.back || '').trim().toLowerCase() === String(it.flashcard?.back || '').trim().toLowerCase();
      const same = isFlash ? sameCard : sameQuiz;
      const missing = isFlash ? !oldCard : !oldHasQuiz; // câu cũ chỉ có phần kia (thẻ/trắc nghiệm) -> bổ sung, không đụng phần đã có

      if (!same && !missing && old.used) {
        conflicts.push(i + 1);
        continue;
      }
      if (!same) {
        await client.query(
          isFlash
            ? `UPDATE questions SET flashcard_data = $2 WHERE id = $1`
            : `UPDATE questions SET options = $2, answer = $3, explain = COALESCE($4, explain), kind = 'quiz', status = 'active', is_verified = TRUE WHERE id = $1`,
          isFlash ? [id, JSON.stringify(it.flashcard)] : [id, JSON.stringify(it.options), it.answer, it.explain || null]
        );
      } else if (old.status === 'hidden') {
        await client.query(`UPDATE questions SET status = 'active' WHERE id = $1`, [id]);
      }
    }

    if (inThisExam.has(id)) continue;
    inThisExam.add(id);
    order += 1;
    await client.query(`INSERT INTO exam_test_items (exam_id, question_id, order_index) VALUES ($1, $2, $3)`, [examId, id, order]);
  }

  if (conflicts.length) throw new ExamQuestionConflict(conflicts);
  await client.query(`UPDATE exam_tests SET total_questions = $2 WHERE id = $1`, [examId, order]);
  return order;
};

/**
 * Xóa đề. Đề đang ẨN thì câu chỉ thuộc đề đó cũng chuyển 'hidden': nếu không, xóa đề ẩn sẽ làm câu của đề
 * đột nhiên xuất hiện trong bài hằng ngày. Admin vẫn thấy và khôi phục được ở "Câu hỏi cần duyệt" > "Đã ẩn".
 */
const deleteExam = async (db, examId) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE questions q SET status = 'hidden'
        WHERE q.status = 'active'
          AND q.id IN (SELECT i.question_id FROM exam_test_items i JOIN exam_tests t ON t.id = i.exam_id WHERE t.id = $1 AND NOT COALESCE(t.is_published, FALSE))
          AND NOT EXISTS (SELECT 1 FROM exam_test_items o WHERE o.question_id = q.id AND o.exam_id <> $1)`,
      [examId]
    );
    const { rowCount } = await client.query(`DELETE FROM exam_tests WHERE id = $1`, [examId]);
    await client.query('COMMIT');
    return rowCount;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { saveExamQuestions, deleteExam, ExamQuestionConflict };
