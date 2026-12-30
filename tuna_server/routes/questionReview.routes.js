// routes/questionReview.routes.js — [QR1] Duyệt câu hỏi bị nghi sai (status 'suspect').
// Câu AI sinh (origin ai/carried) có >= 20 lượt mà < 10% làm đúng bị exams.routes chuyển 'suspect' và ngừng phát.
// Ở đây admin xem thống kê, sửa câu/đáp án rồi phát lại, giữ nguyên, hoặc ẩn hẳn ('hidden').
// Câu đã được admin xác nhận (is_verified) không bị tự đánh dấu lại.
// Chỉ thấy câu thuộc ngân hàng công khai: câu sinh từ tài liệu riêng của sinh viên không lộ ra cho admin.
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError');
const { requireAdmin } = require('../middlewares/auth');
const { normalizeOptions } = require('../utils/aiQuota');
const { logAdmin } = require('../utils/audit');

router.use(requireAdmin);

const PAGE_SIZE = 20;
const REVIEW_STATUSES = ['suspect', 'hidden'];
const PUBLIC_ONLY = `(
  (q.chunk_hash IS NULL AND q.visibility = 'public')
  OR EXISTS (SELECT 1 FROM doc_chunks dc JOIN doc_index di ON di.doc_key = dc.doc_key
             WHERE dc.chunk_hash = q.chunk_hash AND di.visibility = 'public')
)`;
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const intId = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n <= 2147483647 ? n : null;
};
const parseJson = (v, fallback) => {
  if (v == null) return fallback;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fallback; }
};

// Câu phải tồn tại, là câu trắc nghiệm công khai của trường (RLS đã chặn trường khác)
const findReviewable = async (id) => {
  const { rows } = await pool.query(
    `SELECT q.id, q.subject, q.question, q.status FROM questions q WHERE q.id = $1 AND q.kind = 'quiz' AND ${PUBLIC_ONLY}`,
    [id]
  );
  return rows[0] || null;
};

// 1. Danh sách + số lượt, tỉ lệ đúng, phân bố đáp án sinh viên chọn
router.get('/', async (req, res) => {
  try {
    const status = REVIEW_STATUSES.includes(req.query.status) ? req.query.status : 'suspect';
    const subject = String(req.query.subject || '').trim().slice(0, 150);
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const params = [status];
    let where = `q.status = $1 AND q.kind = 'quiz' AND ${PUBLIC_ONLY}`;
    if (subject) {
      params.push(subject);
      where += ` AND q.subject = $${params.length}`;
    }

    const [list, total, subjects, counts] = await Promise.all([
      pool.query(
        `SELECT q.id, q.subject, q.difficulty, q.question, q.options, q.answer, q.explain, q.origin,
                TO_CHAR(q.created_at, 'DD/MM/YYYY') AS "createdAt",
                COALESCE(a.n, 0)::int AS attempts, COALESCE(a.correct, 0)::int AS correct, p.picks
         FROM questions q
         LEFT JOIN LATERAL (
           SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE is_correct) AS correct
           FROM quiz_answer_attempts WHERE question_id = q.id
         ) a ON TRUE
         LEFT JOIN LATERAL (
           SELECT jsonb_object_agg(k, c) AS picks
           FROM (SELECT UPPER(LEFT(selected_answer, 1)) AS k, COUNT(*)::int AS c
                 FROM quiz_answer_attempts WHERE question_id = q.id AND selected_answer IS NOT NULL GROUP BY 1) t
         ) p ON TRUE
         WHERE ${where}
         ORDER BY COALESCE(a.n, 0) DESC, q.id DESC
         LIMIT ${PAGE_SIZE} OFFSET $${params.length + 1}`,
        [...params, (page - 1) * PAGE_SIZE]
      ),
      pool.query(`SELECT COUNT(*)::int AS n FROM questions q WHERE ${where}`, params),
      pool.query(
        `SELECT q.subject, COUNT(*)::int AS n FROM questions q WHERE q.status = $1 AND q.kind = 'quiz' AND ${PUBLIC_ONLY}
         GROUP BY q.subject ORDER BY q.subject`,
        [status]
      ),
      pool.query(
        `SELECT q.status, COUNT(*)::int AS n FROM questions q
         WHERE q.status = ANY($1::text[]) AND q.kind = 'quiz' AND ${PUBLIC_ONLY} GROUP BY q.status`,
        [REVIEW_STATUSES]
      ),
    ]);

    res.json({
      success: true,
      data: list.rows.map((r) => ({
        ...r,
        options: normalizeOptions(parseJson(r.options, [])),
        picks: parseJson(r.picks, {}) || {},
        correctRate: r.attempts ? Math.round((r.correct / r.attempts) * 100) : null,
      })),
      total: total.rows[0].n,
      page,
      pageSize: PAGE_SIZE,
      subjects: subjects.rows,
      counts: Object.fromEntries(REVIEW_STATUSES.map((s) => [s, counts.rows.find((c) => c.status === s)?.n || 0])),
    });
  } catch (err) {
    console.error('Lỗi questionReview GET:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 2. Sửa câu + đáp án rồi phát lại (đánh dấu đã kiểm tra)
router.put('/:id', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return fail(res, 400, 'Mã câu hỏi không hợp lệ');
  const b = req.body || {};
  const question = String(b.question || '').trim();
  const options = normalizeOptions(Array.isArray(b.options) ? b.options.slice(0, 4) : []);
  const answer = String(b.answer || '').trim().charAt(0).toUpperCase();
  const explain = String(b.explain || '').trim().slice(0, 2000);

  if (question.length < 8 || question.length > 1000) return fail(res, 400, 'Câu hỏi phải dài 8–1000 ký tự');
  if (options.length !== 4 || options.some((o) => o.length < 4 || o.length > 500)) {
    return fail(res, 400, 'Cần đủ 4 phương án, mỗi phương án 1–497 ký tự');
  }
  if (new Set(options.map((o) => o.slice(3).trim().toLowerCase())).size !== 4) return fail(res, 400, 'Bốn phương án không được trùng nhau');
  if (!['A', 'B', 'C', 'D'].includes(answer)) return fail(res, 400, 'Đáp án đúng phải là A, B, C hoặc D');

  try {
    const q = await findReviewable(id);
    if (!q) return fail(res, 404, 'Không tìm thấy câu hỏi');
    await pool.query(
      `UPDATE questions SET question = $2, options = $3, answer = $4, explain = $5, status = 'active', is_verified = TRUE WHERE id = $1`,
      [id, question, JSON.stringify(options), answer, explain]
    );
    await logAdmin(req, 'SỬA CÂU HỎI', `Câu #${id} – ${q.subject}`, `Đáp án đúng: ${answer} | Phát lại cho sinh viên`);
    res.json({ success: true, message: 'Đã sửa và phát lại câu hỏi' });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'Môn này đã có một câu hỏi trùng nội dung');
    console.error('Lỗi questionReview PUT:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 3. Giữ nguyên (đáp án vốn đúng) -> active + đã kiểm tra; hoặc ẩn hẳn -> hidden
router.patch('/:id/status', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return fail(res, 400, 'Mã câu hỏi không hợp lệ');
  const status = req.body?.status;
  if (!['active', 'hidden'].includes(status)) return fail(res, 400, 'Trạng thái không hợp lệ');
  try {
    const q = await findReviewable(id);
    if (!q) return fail(res, 404, 'Không tìm thấy câu hỏi');
    await pool.query(
      `UPDATE questions SET status = $2::text, is_verified = CASE WHEN $2::text = 'active' THEN TRUE ELSE is_verified END WHERE id = $1`,
      [id, status]
    );
    await logAdmin(req, status === 'active' ? 'GIỮ CÂU HỎI' : 'ẨN CÂU HỎI', `Câu #${id} – ${q.subject}`,
      status === 'active' ? 'Xác nhận đáp án đúng, phát lại' : 'Ngừng phát cho sinh viên');
    res.json({ success: true, message: status === 'active' ? 'Đã phát lại câu hỏi' : 'Đã ẩn câu hỏi' });
  } catch (err) {
    console.error('Lỗi questionReview PATCH:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;
