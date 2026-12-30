// routes/questions.routes.js
// [Q1] Lấy câu hỏi / thẻ ghi nhớ cho một tài liệu: ngân hàng theo đoạn trước, AI chỉ cho phần còn thiếu.
// Xem utils/questionBank.js và giaithich.txt (mục 59+).
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { requireUser, getAuthUserId, isAdminToken } = require('../middlewares/auth');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimit');
const { publicError, errorStatus } = require('../utils/publicError');
const { checkUserTokenLimit } = require('../utils/aiQuota');
const { syncDocument, pickQuestions, suggestLevel, KINDS } = require('../utils/questionBank');
const { analyzeDocument } = require('../utils/chunker');
const { cleanText } = require('../utils/validate');

const limiter = createRateLimiter({ windowMs: 60 * 1000, max: 15, keyFn: byUserOrIp, message: 'Bạn tạo bài quá nhanh, vui lòng thử lại sau ít phút!' });

const DIFFICULTIES = ['Dễ', 'Căn bản', 'Nâng cao'];
const MAX_CONTENT = 400000; // ký tự

/**
 * POST /api/questions/from-document
 * body: { kind: 'quiz'|'flashcard', difficulty, count (1–20),
 *         docId (tài liệu của chính SV) | libraryId (học liệu đã đăng) | content (văn bản),
 *         docName?, subject?,
 *         mode?: 'path' [LT1] đi theo thứ tự đoạn chưa nắm | mặc định rải đều,
 *         difficulty: 'auto' [LT2] bậc tự điều chỉnh theo kết quả, goal?: 'HocBong' (lên bậc nhanh hơn) }
 */
router.post('/from-document', requireUser, limiter, async (req, res) => {
  const userId = getAuthUserId(req);
  const kind = KINDS.includes(req.body?.kind) ? req.body.kind : null;
  const autoLevel = req.body?.difficulty === 'auto';
  let difficulty = DIFFICULTIES.includes(req.body?.difficulty) ? req.body.difficulty : 'Căn bản';
  const mode = req.body?.mode === 'path' ? 'path' : 'spread';
  const count = Math.min(20, Math.max(1, parseInt(req.body?.count, 10) || 5));
  if (!kind) return res.status(400).json({ success: false, message: 'Loại bài không hợp lệ (quiz hoặc flashcard).' });

  try {
    let chunks = [];
    let subject = cleanText(req.body?.subject, 150) || null;
    let visibility = 'private';

    if (req.body?.libraryId !== undefined && req.body?.libraryId !== null && req.body?.libraryId !== '') {
      // Học liệu admin: đoạn đã được tách sẵn lúc tải lên (Q2)
      const libraryId = parseInt(req.body.libraryId, 10);
      if (!Number.isInteger(libraryId) || libraryId <= 0) return res.status(400).json({ success: false, message: 'Mã học liệu không hợp lệ.' });
      const lib = await pool.query(`SELECT subject_name, title, is_published FROM admin_library_resources WHERE id = $1`, [libraryId]);
      if (!lib.rows.length || (!lib.rows[0].is_published && !isAdminToken(req))) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy học liệu.' });
      }
      const { rows } = await pool.query(
        `SELECT dc.chunk_hash, ct.text FROM doc_chunks dc LEFT JOIN chunk_texts ct ON ct.chunk_hash = dc.chunk_hash
         WHERE dc.doc_key = $1 ORDER BY dc.position`,
        [`lib:${libraryId}`]
      );
      if (!rows.length) {
        return res.status(422).json({ success: false, message: 'Học liệu này chưa có nội dung chữ để tạo câu hỏi (file ảnh/slide hoặc tải lên trước khi có tính năng này).' });
      }
      chunks = rows.map((r) => ({ hash: r.chunk_hash.trim(), text: r.text }));
      subject = subject || lib.rows[0].subject_name;
      visibility = 'public';
    } else {
      let text = '';
      let docKey = '';
      let title = cleanText(req.body?.docName, 255) || null;
      if (req.body?.docId) {
        const docId = String(req.body.docId).slice(0, 100);
        const { rows } = await pool.query(`SELECT name, subject, content FROM user_documents WHERE id = $1 AND user_id = $2`, [docId, userId]);
        if (!rows.length) return res.status(404).json({ success: false, message: 'Không tìm thấy tài liệu của bạn.' });
        text = rows[0].content || '';
        docKey = `user:${docId}`;
        title = rows[0].name;
        subject = subject || rows[0].subject || rows[0].name;
      } else {
        text = typeof req.body?.content === 'string' ? req.body.content : '';
      }
      if (!text.trim()) return res.status(400).json({ success: false, message: 'Tài liệu chưa có nội dung chữ.' });
      if (text.length > MAX_CONTENT) return res.status(413).json({ success: false, message: 'Tài liệu quá dài (tối đa khoảng 400.000 ký tự).' });

      // Nội dung gửi thẳng (không có docId): khóa tài liệu theo trường + hash nội dung ([MT-A2] hai trường gửi cùng nội dung không đụng nhau)
      const analysis = analyzeDocument(text);
      const synced = await syncDocument({
        docKey: docKey || `content:${await pool.currentSchoolId()}:${analysis.docHash}`,
        ownerUserId: userId,
        visibility: 'private',
        title,
        subject,
        text,
        analysis,
      });
      chunks = synced.chunks.map((c) => ({ hash: c.hash, text: c.text }));
      subject = subject || title;
    }

    if (!chunks.length) return res.status(400).json({ success: false, message: 'Tài liệu chưa có nội dung chữ.' });
    subject = String(subject || 'Tài liệu học tập').slice(0, 150);

    // [LT2] Bậc độ khó theo kết quả làm bài của chính SV trên tài liệu này
    let level = null;
    if (autoLevel) {
      level = await suggestLevel(userId, chunks.map((c) => c.hash), { fast: req.body?.goal === 'HocBong' });
      difficulty = level.level;
    }

    const limitCheck = await checkUserTokenLimit(userId);
    const { items, stats } = await pickQuestions({
      userId,
      kind,
      difficulty,
      count,
      subject,
      visibility,
      chunks,
      allowAi: limitCheck.allowed,
      mode,
    });

    if (!items.length) {
      const reason = !limitCheck.allowed ? limitCheck.reason : 'AI chưa tạo được câu hỏi cho tài liệu này. Thử lại sau ít phút.';
      return res.status(503).json({ success: false, message: reason, stats });
    }
    res.json({ success: true, kind, difficulty, subject, data: items, partial: items.length < count, stats, level });
  } catch (err) {
    console.error('Lỗi /questions/from-document:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;
