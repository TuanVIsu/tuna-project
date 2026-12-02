// routes/tasks.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client

const { requireUser, getAuthUserId } = require('../middlewares/auth');

// [Bảo mật] Định danh người dùng CHỈ lấy từ JWT (không tin x-user-id / userId / email do client gửi)
const resolveUserId = async (req) => getAuthUserId(req);

const safeParseJson = (val) => {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch (e) {
    return val;
  }
};

// 1. LẤY DANH SÁCH BÀI TẬP (Có thêm trường source)
router.get('/', requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  try {
    let query = `
      SELECT 
        id, 
        user_id AS "userId",
        feature_id AS "featureId", 
        doc_name AS "docName", 
        source,
        status, 
        result_data AS "resultData",
        config,
        error_message AS "errorMessage",
        COALESCE(is_saved, false) AS "isSaved",
        COALESCE(hidden_in_history, false) AS "hiddenInHistory",
        COALESCE(is_daily, false) AS "isDaily",
        daily_date AS "dailyDate",
        created_at AS "createdAt",
        TO_CHAR(created_at, 'HH24:MI DD/MM') AS "time"
      FROM ai_tasks
    `;
    const params = [];
    params.push(userId);
    query += ` WHERE user_id = $1`;
    query += ` ORDER BY created_at DESC`;

    const { rows } = await pool.query(query, params).catch(() => ({ rows: [] }));

    const formatted = rows.map((r) => ({
      ...r,
      resultData: safeParseJson(r.resultData),
      config: safeParseJson(r.config),
    }));

    res.json({ success: true, data: formatted });
  } catch (err) {
    console.error('Lỗi GET /api/tasks:', err.message);
    res.json({ success: true, data: [] });
  }
});

// 2. LƯU/CẬP NHẬT TÁC VỤ (Bổ sung lưu source)
router.post('/', requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  const {
    id, featureId, docName, source, status, resultData,
    config, errorMessage, isSaved, hiddenInHistory,
    isDaily, dailyDate
  } = req.body;

  try {
    const taskId = String(id || `task_${Date.now()}`);
    const parsedResult = safeParseJson(resultData);
    const parsedConfig = safeParseJson(config);

    const query = `
      INSERT INTO ai_tasks (
        id, user_id, feature_id, doc_name, source, status, result_data,
        config, error_message, is_saved, hidden_in_history,
        is_daily, daily_date, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, CURRENT_TIMESTAMP)
      ON CONFLICT (id) DO UPDATE SET
        source = COALESCE(EXCLUDED.source, ai_tasks.source),
        status = EXCLUDED.status,
        result_data = COALESCE(EXCLUDED.result_data, ai_tasks.result_data),
        config = COALESCE(EXCLUDED.config, ai_tasks.config),
        error_message = COALESCE(EXCLUDED.error_message, ai_tasks.error_message),
        is_saved = COALESCE(EXCLUDED.is_saved, ai_tasks.is_saved),
        hidden_in_history = COALESCE(EXCLUDED.hidden_in_history, ai_tasks.hidden_in_history),
        is_daily = COALESCE(EXCLUDED.is_daily, ai_tasks.is_daily),
        daily_date = COALESCE(EXCLUDED.daily_date, ai_tasks.daily_date)
      WHERE ai_tasks.user_id = EXCLUDED.user_id
      RETURNING *
    `;

    const values = [
      taskId,
      userId,
      featureId || 'quiz',
      docName || 'Tài liệu học tập',
      source || 'Kiến thức chung AI',
      status || 'done',
      parsedResult ? JSON.stringify(parsedResult) : null,
      parsedConfig ? JSON.stringify(parsedConfig) : null,
      errorMessage || '',
      Boolean(isSaved),
      Boolean(hiddenInHistory),
      Boolean(isDaily),
      dailyDate || null
    ];

    const result = await pool.query(query, values);
    if (result.rows.length === 0) {
      // Trùng id với tác vụ của người khác -> không cho ghi đè
      return res.status(409).json({ success: false, message: 'Mã tác vụ đã tồn tại, vui lòng thử lại!' });
    }

    // Tự động đóng góp vào ngân hàng câu hỏi chung
    if ((featureId === 'quiz' || featureId === 'daily_quiz') && Array.isArray(parsedResult) && parsedResult.length > 0) {
      const subjectClean = (docName || '')
        .replace(/^\[Hôm nay\]\s*|^\[Trắc nghiệm\]\s*|\.pdf|\.docx|\.doc/gi, '')
        .trim();

      if (subjectClean && subjectClean.length > 2) {
        const difficulty = parsedConfig?.difficulty || 'Căn bản';

        for (const q of parsedResult) {
          if (q.question && Array.isArray(q.options) && q.answer) {
            pool.query(
              `INSERT INTO public.questions (subject, difficulty, question, options, answer, explain, is_verified, usage_count)
               VALUES ($1, $2, $3, $4, $5, $6, TRUE, 1)
               ON CONFLICT (subject, question) DO UPDATE 
               SET usage_count = questions.usage_count + 1`,
              [
                subjectClean,
                difficulty,
                q.question.trim(),
                JSON.stringify(q.options),
                String(q.answer).trim().charAt(0).toUpperCase(),
                q.explain || ''
              ]
            ).catch(() => {});
          }
        }
      }
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Lỗi POST /api/tasks:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.delete('/:id', requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  try {
    await pool.query(`DELETE FROM ai_tasks WHERE id = $1 AND user_id = $2`, [req.params.id, userId]);
    res.json({ success: true, message: 'Đã xóa tác vụ thành công!' });
  } catch (err) {
    console.error('Lỗi tasks.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.delete('/', requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  try {
    await pool.query(
      `DELETE FROM ai_tasks 
       WHERE user_id = $1 
         AND (is_saved = FALSE OR is_saved IS NULL)
         AND (is_daily = FALSE OR is_daily IS NULL)`,
      [userId]
    );
    res.json({ success: true, message: 'Đã dọn dẹp lịch sử, các bài tập đã lưu vẫn được bảo vệ nguyên vẹn!' });
  } catch (err) {
    console.error('Lỗi tasks.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;