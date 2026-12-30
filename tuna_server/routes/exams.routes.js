// routes/exams.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { requireAdmin, requireUser, getAuthUserId, isAdminToken } = require('../middlewares/auth');

// 1. Lấy danh sách đề thi kèm bộ lọc
router.get('/admin/list', requireAdmin, async (req, res) => {
  try {
    const { subject, major, type, search } = req.query;
    let query = `
      SELECT id, title, subject_name AS "subjectName", subject_code AS "subjectCode",
             faculty_major AS "facultyMajor", academic_year AS "academicYear",
             semester, exam_type AS "examType", duration_minutes AS "durationMinutes", 
             pass_score AS "passScore", total_questions AS "totalQuestions", 
             is_published AS "isPublished",
             TO_CHAR(created_at, 'DD/MM/YYYY HH24:MI') AS "createdAt"
      FROM exam_tests
      WHERE 1=1
    `;
    const params = [];

    if (subject && subject !== 'all') {
      params.push(subject);
      query += ` AND subject_name = $${params.length}`;
    }
    if (major && major !== 'all') {
      params.push(major);
      query += ` AND faculty_major = $${params.length}`;
    }
    if (type && type !== 'all') {
      params.push(type);
      query += ` AND exam_type = $${params.length}`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (LOWER(title) ILIKE $${params.length} OR LOWER(subject_name) ILIKE $${params.length})`;
    }

    query += ` ORDER BY id DESC`;
    const { rows } = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Lỗi exams.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 2. Lấy chi tiết đề thi và câu hỏi từ bảng questions & exam_test_items
// Lấy đề + câu hỏi theo thứ tự (dùng chung cho admin và sinh viên)
const loadExamWithQuestions = async (id, { publishedOnly }) => {
  const examRes = await pool.query(
    `SELECT * FROM exam_tests WHERE id = $1${publishedOnly ? ' AND is_published = true' : ''}`,
    [id]
  );
  if (examRes.rows.length === 0) return null;
  const questionsRes = await pool.query(
    `SELECT q.id, q.question AS "questionText", q.options,
            q.answer AS "correctOption", q.explain AS explanation,
            q.flashcard_data->>'front' AS "frontText",
            q.flashcard_data->>'back' AS "backText"
     FROM questions q
     JOIN exam_test_items eti ON q.id = eti.question_id
     WHERE eti.exam_id = $1
     ORDER BY eti.order_index ASC`,
    [id]
  );
  return { ...examRes.rows[0], questions: questionsRes.rows };
};

const parseExamId = (raw) => {
  const id = Number(String(raw).replace(/^exam_/, ''));
  return Number.isInteger(id) && id > 0 ? id : null;
};

router.get('/admin/:id', requireAdmin, async (req, res) => {
  const id = parseExamId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: 'Mã đề không hợp lệ!' });
  try {
    const data = await loadExamWithQuestions(id, { publishedOnly: false });
    if (!data) return res.status(404).json({ success: false, message: 'Không tìm thấy đề thi!' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('Lỗi exams.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 3. Tạo đề thi mới (Lưu câu hỏi vào questions và liên kết exam_test_items)
router.post('/admin/create', requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      title,
      subjectName,
      subjectCode,
      facultyMajor,
      academicYear,
      semester,
      examType,
      durationMinutes,
      passScore,
      items,
    } = req.body;

    if (!title || !subjectName || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng điền tên đề thi, chọn môn học và thêm ít nhất 1 nội dung!',
      });
    }

    await client.query('BEGIN');

    const insertExamQuery = `
      INSERT INTO exam_tests 
      (title, subject_name, subject_code, faculty_major, academic_year, semester, 
       exam_type, duration_minutes, pass_score, total_questions, is_published)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)
      RETURNING id
    `;
    const examRes = await client.query(insertExamQuery, [
      title.trim(),
      subjectName.trim(),
      subjectCode?.trim() || null,
      facultyMajor || 'Hệ Thống Thông Tin',
      Number(academicYear) || 1,
      Number(semester) || 1,
      examType || 'multiple_choice',
      Number(durationMinutes) || (examType === 'flashcard' ? 0 : 45),
      Number(passScore) || 5,
      items.length,
    ]);

    const examId = examRes.rows[0].id;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let questionId;

      if (examType === 'flashcard') {
        const qRes = await client.query(
          `INSERT INTO questions (subject, subject_code, question, options, answer, explain, flashcard_data, is_verified)
           VALUES ($1, $2, $3, '[]'::jsonb, '', $4, $5, TRUE)
           RETURNING id`,
          [
            subjectName.trim(),
            subjectCode?.trim() || null,
            item.frontText.trim(),
            item.explanation?.trim() || null,
            JSON.stringify({ front: item.frontText.trim(), back: item.backText.trim() })
          ]
        );
        questionId = qRes.rows[0].id;
      } else {
        const optionsJson = JSON.stringify([
          { key: 'A', text: item.optionA?.trim() || '' },
          { key: 'B', text: item.optionB?.trim() || '' },
          { key: 'C', text: item.optionC?.trim() || '' },
          { key: 'D', text: item.optionD?.trim() || '' },
        ]);

        const qRes = await client.query(
          `INSERT INTO questions (subject, subject_code, question, options, answer, explain, is_verified)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE)
           RETURNING id`,
          [
            subjectName.trim(),
            subjectCode?.trim() || null,
            item.questionText.trim(),
            optionsJson,
            item.correctOption || 'A',
            item.explanation?.trim() || null,
          ]
        );
        questionId = qRes.rows[0].id;
      }

      await client.query(
        `INSERT INTO exam_test_items (exam_id, question_id, order_index)
         VALUES ($1, $2, $3)`,
        [examId, questionId, i + 1]
      );
    }

    await client.query('COMMIT');
    res.json({ success: true, message: 'Đã tạo đề thi thành công!', examId });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Lỗi exams.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  } finally {
    client.release();
  }
});

// 4. Bật/Tắt trạng thái hiển thị
router.patch('/admin/:id/toggle', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `UPDATE exam_tests SET is_published = NOT is_published WHERE id = $1 RETURNING is_published AS "isPublished"`,
      [id]
    );
    res.json({ success: true, isPublished: result.rows[0].isPublished });
  } catch (err) {
    console.error('Lỗi exams.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 5. Xóa đề thi
router.delete('/admin/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query(`DELETE FROM exam_tests WHERE id = $1`, [id]);
    res.json({ success: true, message: 'Đã xóa đề thi khỏi hệ thống!' });
  } catch (err) {
    console.error('Lỗi exams.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 6. Ghi nhận nỗ lực làm bài tập / trắc nghiệm (user_id INTEGER)
// [RB-4] Ghi kết quả làm bài. Nhận 1 câu ({ subject, isCorrect, questionId? }) hoặc nhiều câu
// ({ answers: [{ subject, isCorrect, questionId?, selected? }] }, tối đa 50) — bài "Thử thách hôm nay" gửi một lần.
// [Q1] Câu có >= 20 lượt làm mà dưới 10% làm đúng: nhiều khả năng sai đáp án -> chuyển 'suspect', ngừng phát.
const SUSPECT_MIN_ATTEMPTS = 20;
const SUSPECT_MAX_RATE = 0.1;
router.post('/attempt', requireUser, async (req, res) => {
  try {
    // [Bảo mật] Định danh từ JWT, không tin userId / x-user-id do client gửi
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Cần đăng nhập để ghi nhận bài tập' });
    }

    const raw = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, 50) : [req.body || {}];
    const rows = raw
      .map((a) => ({
        subject: String(a?.subject || '').trim().slice(0, 150),
        isCorrect: Boolean(a?.isCorrect),
        questionId: Number.isInteger(Number(a?.questionId)) && Number(a.questionId) > 0 ? Number(a.questionId) : null,
        selected: a?.selected ? String(a.selected).trim().charAt(0).toUpperCase() : null,
      }))
      .filter((a) => a.subject);
    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin môn học' });
    }

    // question_id không tồn tại -> ghi NULL (không làm hỏng cả lô vì khóa ngoại)
    const ids = [...new Set(rows.map((r) => r.questionId).filter(Boolean))];
    const valid = new Set();
    if (ids.length) {
      const { rows: found } = await pool.query(`SELECT id FROM questions WHERE id = ANY($1::int[])`, [ids]);
      found.forEach((f) => valid.add(f.id));
    }
    await pool.query(
      `INSERT INTO quiz_answer_attempts (user_id, question_id, subject, is_correct, selected_answer)
       SELECT $1, q, s, c, sel FROM unnest($2::int[], $3::text[], $4::bool[], $5::text[]) AS t(q, s, c, sel)`,
      [
        userId,
        rows.map((r) => (valid.has(r.questionId) ? r.questionId : null)),
        rows.map((r) => r.subject),
        rows.map((r) => r.isCorrect),
        rows.map((r) => r.selected),
      ]
    );

    if (valid.size) {
      pool
        .query(
          `UPDATE questions q SET status = 'suspect'
           FROM (SELECT question_id, COUNT(*) AS n, AVG(CASE WHEN is_correct THEN 1 ELSE 0 END) AS rate
                 FROM quiz_answer_attempts WHERE question_id = ANY($1::int[]) GROUP BY question_id) s
           WHERE q.id = s.question_id AND q.status = 'active' AND q.origin IN ('ai', 'carried')
             AND NOT COALESCE(q.is_verified, FALSE) -- [QR1] admin đã xác nhận/sửa thì không đánh dấu lại
             AND s.n >= $2 AND s.rate < $3`,
          [[...valid], SUSPECT_MIN_ATTEMPTS, SUSPECT_MAX_RATE]
        )
        .catch(() => {});
    }

    res.json({ success: true, recorded: rows.length, message: 'Đã ghi nhận kết quả bài làm thành công!' });
  } catch (err) {
    console.error("Lỗi ghi nhận attempt:", err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// [R3] Sinh viên mở bộ câu hỏi / đề ôn trong Thư viện số: cần đăng nhập, chỉ đề đã xuất bản
// (trước đây app gọi nhầm API dành cho admin nên luôn bị từ chối)
router.get('/:id', requireUser, async (req, res) => {
  const id = parseExamId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: 'Mã đề không hợp lệ!' });
  try {
    const data = await loadExamWithQuestions(id, { publishedOnly: !isAdminToken(req) });
    if (!data) return res.status(404).json({ success: false, message: 'Đề này không tồn tại hoặc chưa được mở!' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('Lỗi exams.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;
