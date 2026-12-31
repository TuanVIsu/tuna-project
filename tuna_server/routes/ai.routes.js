// routes/ai.routes.js
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { generateContentWithFallback } = require('../utils/gemini');

// Helper: Phân giải user_id (INTEGER) từ request
const { requireUser, requireAdmin, getAuthUserId } = require('../middlewares/auth');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimit');

// Chống spam gọi AI (ngoài hạn mức token theo ngày)
const aiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 15, keyFn: byUserOrIp, message: 'Bạn gửi yêu cầu AI quá nhanh, vui lòng thử lại sau ít phút!' });

// [Bảo mật] Định danh người dùng CHỈ lấy từ JWT (không tin x-user-id / userId / email do client gửi)
const resolveUserId = async (req) => getAuthUserId(req);

// [Q1] Cấu hình AI, hạn mức token, chuẩn hóa đáp án: dùng chung với routes/questions.routes.js
const { getOrCreateAiSettings, checkUserTokenLimit, normalizeOptions } = require('../utils/aiQuota');
// [Q1] Bài hằng ngày theo môn chỉ lấy câu từ nguồn công khai (không lộ tài liệu riêng của sinh viên)
const { PUBLIC_BANK_SQL } = require('../utils/questionBank');
const { equivalentSubjects } = require('../utils/subjectScope'); // [ST1]
// [ST1] Đúng môn (kể cả môn tương ứng ở ngành khác). Trước đây tìm tên chứa nhau nên "Cơ sở dữ liệu" lẫn câu của "Cơ sở dữ liệu nâng cao".
const SUBJECT_MATCH = `LOWER(TRIM(subject)) = ANY(SELECT LOWER(TRIM(n)) FROM unnest($1::text[]) n)`;
// Thẻ ghi nhớ của bộ thẻ cũ được lưu kind = 'quiz' nhưng không có đáp án -> không phải câu trắc nghiệm
const HAS_ANSWER = `q.answer <> ''`;

// =============================================================================
// 1. APIS QUẢN TRỊ ADMIN (AdminDashboard & ManageAI)
// =============================================================================

router.get(['/stats', '/admin/stats', '/admin/ai/stats'], requireAdmin, async (req, res) => {
  try {
    const settings = await getOrCreateAiSettings();

    const [statsRes, todayStatsRes, featuresRes, topUsersRes, recentTasksRes, cacheCountRes] = await Promise.all([
      pool.query(`
        SELECT 
          COALESCE(SUM(total_tokens), 0)::BIGINT AS total_tokens,
          COALESCE(SUM(prompt_tokens), 0)::BIGINT AS prompt_tokens,
          COALESCE(SUM(completion_tokens), 0)::BIGINT AS completion_tokens,
          COALESCE(SUM(cost_usd), 0)::NUMERIC(10, 4) AS total_cost_usd,
          COUNT(*)::INT AS total_requests
        FROM ai_token_logs
      `),
      pool.query(`
        SELECT 
          COALESCE(SUM(total_tokens), 0)::BIGINT AS daily_tokens,
          COALESCE(SUM(cost_usd), 0)::NUMERIC(10, 4) AS daily_cost,
          COUNT(*)::INT AS daily_requests
        FROM ai_token_logs
        WHERE created_at >= CURRENT_DATE
      `),
      pool.query(`
        SELECT 
          feature_type,
          COUNT(*)::INT AS count,
          COALESCE(SUM(total_tokens), 0)::BIGINT AS tokens,
          COALESCE(SUM(cost_usd), 0)::NUMERIC(10, 4) AS cost
        FROM ai_token_logs
        GROUP BY feature_type
        ORDER BY tokens DESC
      `),
      pool.query(`
        SELECT 
          l.user_id,
          COALESCE(u.name, 'Sinh viên #' || l.user_id) AS user_name,
          COALESCE(u.student_code, '') AS student_code,
          COALESCE(u.class_name, 'Khoa CNTT') AS class_name,
          COUNT(*)::INT AS requests,
          COALESCE(SUM(l.total_tokens), 0)::BIGINT AS total_tokens,
          COALESCE(SUM(l.cost_usd), 0)::NUMERIC(10, 4) AS total_cost
        FROM ai_token_logs l
        LEFT JOIN users u ON l.user_id = u.id
        GROUP BY l.user_id, u.name, u.student_code, u.class_name
        ORDER BY total_tokens DESC
        LIMIT 6
      `),
      pool.query(`
        SELECT 
          id, 
          feature_id AS "featureId", 
          doc_name AS "docName", 
          status, 
          error_message AS "errorMessage",
          TO_CHAR(created_at, 'DD/MM/YYYY HH24:MI') AS "createdAt"
        FROM ai_tasks
        ORDER BY created_at DESC
        LIMIT 8
      `).catch(() => ({ rows: [] })),
      pool.query(`SELECT COUNT(*)::INT AS total FROM ai_tasks WHERE content_hash IS NOT NULL`).catch(() => ({ rows: [{ total: 0 }] }))
    ]);

    const todayStats = todayStatsRes.rows[0] || { daily_tokens: 0, daily_cost: 0, daily_requests: 0 };

    res.json({
      success: true,
      settings,
      stats: statsRes.rows[0],
      today: todayStats,
      features: featuresRes.rows,
      topUsers: topUsersRes.rows,
      recentTasks: recentTasksRes.rows,
      cachedTotal: cacheCountRes.rows[0]?.total || 0,
    });
  } catch (err) {
    console.error("Lỗi lấy dữ liệu thống kê AI:", err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.post(['/toggle', '/admin/toggle-ai', '/admin/ai/toggle'], requireAdmin, async (req, res) => {
  const { enabled } = req.body;
  try {
    const isEnabled = Boolean(enabled);
    const settings = await getOrCreateAiSettings();

    await pool.query(
      `UPDATE system_ai_settings 
       SET enable_ai_global = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $2`,
      [isEnabled, settings.id]
    );

    res.json({
      success: true,
      enabled: isEnabled,
      message: isEnabled ? 'Đã kích hoạt Gateway Gemini AI!' : 'Đã tạm dừng Gateway Gemini AI!',
    });
  } catch (err) {
    console.error("Lỗi toggle AI:", err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.put(['/settings', '/admin/settings', '/admin/ai/settings'], requireAdmin, async (req, res) => {
  try {
    const { daily_token_limit_per_user, max_questions_per_gen, enable_ai_global, cache_ttl_hours } = req.body;
    const settings = await getOrCreateAiSettings();

    await pool.query(
      `UPDATE system_ai_settings
       SET daily_token_limit_per_user = $1,
           max_questions_per_gen = $2,
           enable_ai_global = $3,
           cache_ttl_hours = $4,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $5`,
      [
        Number(daily_token_limit_per_user) || 15000,
        Number(max_questions_per_gen) || 5,
        enable_ai_global !== false,
        Number(cache_ttl_hours) || 24,
        settings.id
      ]
    );

    res.json({ success: true, message: 'Đã cập nhật chính sách hạn mức AI thành công!' });
  } catch (err) {
    console.error("Lỗi cập nhật settings AI:", err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.post(['/clear-cache', '/admin/clear-cache', '/admin/ai/clear-cache'], requireAdmin, async (req, res) => {
  try {
    const delRes = await pool.query(`UPDATE ai_tasks SET content_hash = NULL WHERE content_hash IS NOT NULL`);
    res.json({ success: true, message: `Đã dọn dẹp ${delRes.rowCount || 0} bản ghi bộ nhớ đệm AI!` });
  } catch (err) {
    console.error("Lỗi xóa cache:", err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// 2. APIS SINH NỘI DUNG VỚI CACHE TRỰC TIẾP TRÊN AI_TASKS
// =============================================================================

router.post('/generate', requireUser, aiLimiter, async (req, res) => {
  const { prompt, isJson, featureType = 'chat_assistant', docName = 'Yêu cầu trực tiếp' } = req.body;
  const userId = await resolveUserId(req);

  try {
    const limitCheck = await checkUserTokenLimit(userId);
    if (!limitCheck.allowed) {
      return res.status(403).json({ success: false, error: limitCheck.reason });
    }

    const ttlHours = limitCheck.settings?.cache_ttl_hours || 24;
    const contentHash = crypto.createHash('sha256').update((prompt || '').trim()).digest('hex');

    const cacheRes = await pool.query(
      `SELECT result_data AS payload 
       FROM ai_tasks 
       WHERE content_hash = $1 
         AND feature_id = $2
         AND created_at >= NOW() - INTERVAL '1 hour' * $3 
       LIMIT 1`,
      [contentHash, featureType, ttlHours]
    ).catch(() => ({ rows: [] }));

    if (cacheRes.rows.length > 0) {
      const cachedPayload = cacheRes.rows[0].payload;
      const textOutput = typeof cachedPayload === 'string' ? cachedPayload : JSON.stringify(cachedPayload);

      return res.json({ 
        success: true, 
        text: textOutput,
        cached: true 
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ success: false, error: 'Chưa cấu hình GEMINI_API_KEY!' });
    }

    const config = { temperature: 0.2, maxOutputTokens: 8192 };
    if (isJson) config.responseMimeType = 'application/json';

    const text = await generateContentWithFallback(prompt, config);

    const promptTokensEst = Math.round((prompt || '').length / 4);
    const compTokensEst = Math.round((text || '').length / 4);
    const totalTokensEst = promptTokensEst + compTokensEst;
    const costUsd = Number(((totalTokensEst / 1000000) * 0.35).toFixed(6));

    if (userId) {
      await pool.query(
        `INSERT INTO ai_token_logs (user_id, feature_type, prompt_tokens, completion_tokens, total_tokens, cost_usd)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, featureType, promptTokensEst, compTokensEst, totalTokensEst, costUsd]
      ).catch(() => {});
    }

    let payloadToSave = text;
    if (isJson) {
      try { payloadToSave = JSON.parse(text); } catch (e) { payloadToSave = text; }
    }

    await pool.query(
      `INSERT INTO ai_tasks (id, user_id, feature_id, content_hash, doc_name, status, result_data, created_at)
       VALUES ($1, $2, $3, $4, $5, 'done', $6, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE SET content_hash = EXCLUDED.content_hash, result_data = EXCLUDED.result_data`,
      [
        `task_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId,
        featureType,
        contentHash,
        docName,
        JSON.stringify(payloadToSave)
      ]
    ).catch(() => {});

    res.json({ success: true, text, cached: false });
  } catch (error) {
    console.error('❌ Lỗi Gemini API:', error.message);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// =============================================================================
// 3. APIS NGÂN HÀNG CÂU HỎI CHUNG (QUICK RETRIEVAL CHO CẢ A VÀ B)
// =============================================================================

// GET /api/ai/bank-questions - Rút trực tiếp câu hỏi trắc nghiệm của môn từ CSDL
router.get('/bank-questions', async (req, res) => {
  const { subject, count = 5, difficulty } = req.query;
  const num = Math.max(1, parseInt(count, 10) || 5);

  if (!subject || !subject.trim()) {
    return res.status(400).json({ success: false, message: 'Vui lòng cung cấp tên môn học!' });
  }

  try {
    let query = `
      SELECT id, subject, question, options, answer, explain, flashcard_data AS "flashcardData"
      FROM questions q
      WHERE ${SUBJECT_MATCH} AND q.kind = 'quiz' AND ${HAS_ANSWER} AND ${PUBLIC_BANK_SQL('q')}
    `;
    const params = [await equivalentSubjects(subject)];

    if (difficulty && difficulty !== 'all') {
      params.push(difficulty);
      query += ` AND difficulty = $${params.length}`;
    }

    query += ` ORDER BY RANDOM() LIMIT $${params.length + 1}`;
    params.push(num);

    const { rows } = await pool.query(query, params);

    const formattedQuestions = rows.map((q) => ({
      id: q.id,
      question: q.question,
      options: typeof q.options === 'string' ? JSON.parse(q.options) : q.options,
      answer: q.answer,
      explain: q.explain,
    }));

    res.json({
      success: true,
      totalFound: rows.length,
      fromBank: true,
      questions: formattedQuestions,
    });
  } catch (err) {
    console.error("Lỗi lấy câu hỏi từ ngân hàng CSDL:", err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err) });
  }
});

// POST /daily-quiz/generate - Rút từ bảng questions (CSDL), nếu thiếu mới gọi Gemini
router.post(['/daily-quiz/generate', '/ai/daily-quiz/generate'], requireUser, aiLimiter, async (req, res) => {
  let { subject, targetGoal = 'KhaGioi', dailyPace = 15 } = req.body;
  const userId = await resolveUserId(req);

  if (!subject || subject === 'undefined' || subject.trim() === '') {
    subject = 'Hệ cơ sở dữ liệu đa phương tiện';
  }
  const cleanSubject = subject.trim();

  try {
    const limitCheck = await checkUserTokenLimit(userId);
    const maxQuestions = limitCheck.settings?.max_questions_per_gen || 5;
    const numQuestions = Math.min(dailyPace >= 30 ? 5 : 4, maxQuestions);
    const difficulty = targetGoal === 'HocBong' ? 'Nâng cao' : 'Căn bản';

    let questions = [];
    let flashcards = [];

    // TẦNG 1: ƯU TIÊN KIỂM TRA BỘ NHỚ CACHE 24H TRONG AI_TASKS
    const cacheKey = `daily_${cleanSubject}_${difficulty}_${numQuestions}`;
    const contentHash = crypto.createHash('sha256').update(cacheKey).digest('hex');
    const ttlHours = limitCheck.settings?.cache_ttl_hours || 24;

    const cacheRes = await pool.query(
      `SELECT result_data AS payload 
       FROM ai_tasks 
       WHERE content_hash = $1 
         AND feature_id = 'daily_quiz'
         AND created_at >= NOW() - INTERVAL '1 hour' * $2 
       LIMIT 1`,
      [contentHash, ttlHours]
    ).catch(() => ({ rows: [] }));

    if (cacheRes.rows.length > 0) {
      const data = typeof cacheRes.rows[0].payload === 'string' 
        ? JSON.parse(cacheRes.rows[0].payload) 
        : cacheRes.rows[0].payload;

      return res.json({
        success: true,
        source: 'cache_24h',
        subject: cleanSubject,
        questions: data.questions || [],
        flashcards: data.flashcards || [],
      });
    }

    // TẦNG 2: KIỂM TRA NGÂN HÀNG CÂU HỎI TẬP TRUNG (bảng questions)
    // Người A tạo câu hỏi trước đó thì người B sẽ lấy thẳng tại đây
    const sameSubjects = await equivalentSubjects(cleanSubject).catch(() => [cleanSubject]);
    const dbQuiz = await pool.query(
      `SELECT id, question, options, answer, explain 
       FROM questions q
       WHERE ${SUBJECT_MATCH} AND q.kind = 'quiz' AND ${HAS_ANSWER} AND ${PUBLIC_BANK_SQL('q')}
       ORDER BY RANDOM() LIMIT $2`,
      [sameSubjects, numQuestions]
    ).catch(() => ({ rows: [] }));

    if (dbQuiz.rows && dbQuiz.rows.length >= numQuestions) {
      questions = dbQuiz.rows.map(q => ({
        id: q.id,
        question: q.question,
        options: normalizeOptions(typeof q.options === 'string' ? JSON.parse(q.options) : q.options),
        answer: q.answer,
        explain: q.explain
      }));

      // Cập nhật số lần dùng câu hỏi
      const questionIds = dbQuiz.rows.map(r => r.id);
      pool.query(
        `UPDATE questions SET usage_count = usage_count + 1 WHERE id = ANY($1::int[])`,
        [questionIds]
      ).catch(() => {});
    }

    // Lấy thẻ flashcard có sẵn từ CSDL
    const dbFlash = await pool.query(
      `SELECT flashcard_data->>'front' AS front, flashcard_data->>'back' AS back 
       FROM questions q
       WHERE ${SUBJECT_MATCH}
         AND flashcard_data IS NOT NULL AND ${PUBLIC_BANK_SQL('q')}
       ORDER BY RANDOM() LIMIT 4`,
      [sameSubjects]
    ).catch(() => ({ rows: [] }));

    if (dbFlash.rows && dbFlash.rows.length >= 2) {
      flashcards = dbFlash.rows.filter(f => f.front && f.back);
    }

    // Nếu CSDL đã có đủ câu hỏi và thẻ nhớ do người A/người trước tạo
    if (questions.length >= numQuestions && flashcards.length >= 2) {
      return res.json({
        success: true,
        source: 'database_bank',
        subject: cleanSubject,
        questions,
        flashcards,
      });
    }

    // TẦNG 3: GỌI GEMINI NẾU CSDL THIẾU HOẶC CHƯA CÓ
    if (limitCheck.allowed && process.env.GEMINI_API_KEY) {
      try {
        const neededQuizCount = Math.max(1, numQuestions - questions.length);
        const prompt = `Bạn là giảng viên đại học. Hãy tạo đúng ${neededQuizCount} câu hỏi trắc nghiệm 4 lựa chọn và 4 thẻ ghi nhớ (flashcards) cho môn học "${cleanSubject}" ở mức độ [${difficulty}].
YÊU CẦU: Trả về duy nhất một chuỗi JSON hợp lệ không bọc trong markdown:
{
  "questions": [
    {
      "question": "Nội dung câu hỏi?",
      "options": ["A. Lựa chọn A", "B. Lựa chọn B", "C. Lựa chọn C", "D. Lựa chọn D"],
      "answer": "A",
      "explain": "Giải thích ngắn gọn lý do chọn A"
    }
  ],
  "flashcards": [
    {
      "front": "Thuật ngữ chính",
      "back": "Định nghĩa chi tiết"
    }
  ]
}`;

        const textOutput = await generateContentWithFallback(prompt, { responseMimeType: 'application/json' });
        const cleanJson = textOutput.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleanJson || '{}');

        if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          const newQuizNormalized = parsed.questions.map((q) => ({
            question: q.question,
            options: normalizeOptions(q.options),
            answer: (q.answer || 'A').trim().charAt(0).toUpperCase(),
            explain: q.explain || ''
          }));

          const newFlashcards = Array.isArray(parsed.flashcards) ? parsed.flashcards : [];

          // Nạp đồng thời câu hỏi và flashcard vào bảng questions dùng chung
          for (let i = 0; i < newQuizNormalized.length; i++) {
            const q = newQuizNormalized[i];
            const matchingFlash = newFlashcards[i] || null;

            // [RB-4] Chờ ghi xong để trả kèm id: app ghi kết quả làm bài theo từng câu
            const ins = await pool.query(
              // [Q1] Câu AI sinh theo môn (không từ tài liệu riêng): công khai nhưng CHƯA duyệt
              `INSERT INTO questions (subject, difficulty, question, options, answer, explain, flashcard_data, is_verified, usage_count, origin, visibility)
               VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, 1, 'ai', 'public')
               ON CONFLICT (school_id, subject, question) DO NOTHING
               RETURNING id`,
              [
                cleanSubject, 
                difficulty, 
                q.question, 
                JSON.stringify(q.options), 
                q.answer, 
                q.explain,
                matchingFlash ? JSON.stringify(matchingFlash) : null
              ]
            ).catch(() => ({ rows: [] }));
            if (ins.rows[0]) q.id = ins.rows[0].id;
          }

          // Ghép phần có sẵn và phần mới tạo
          questions = [...questions, ...newQuizNormalized].slice(0, numQuestions);
          flashcards = [...flashcards, ...newFlashcards].slice(0, 4);

          // Lưu cache vào ai_tasks
          pool.query(
            `INSERT INTO ai_tasks (id, user_id, feature_id, content_hash, doc_name, status, result_data, created_at)
             VALUES ($1, $2, 'daily_quiz', $3, $4, 'done', $5, CURRENT_TIMESTAMP)`,
            [
              `quiz_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              userId,
              contentHash,
              cleanSubject,
              JSON.stringify({ questions, flashcards })
            ]
          ).catch(() => {});

          if (userId) {
            const totalTokensEst = Math.round((prompt.length + textOutput.length) / 4);
            const costUsd = Number(((totalTokensEst / 1000000) * 0.35).toFixed(6));
            pool.query(
              `INSERT INTO ai_token_logs (user_id, feature_type, prompt_tokens, completion_tokens, total_tokens, cost_usd)
               VALUES ($1, 'daily_quiz', $2, $3, $4, $5)`,
              [userId, Math.round(prompt.length / 4), Math.round(textOutput.length / 4), totalTokensEst, costUsd]
            ).catch(() => {});
          }

          return res.json({
            success: true,
            source: 'gemini_ai',
            subject: cleanSubject,
            questions,
            flashcards,
          });
        }
      } catch (aiErr) {
        console.warn("Lỗi gọi Gemini, fallback sang CSDL:", aiErr.message);
      }
    }

    // TẦNG 4: NẾU GEMINI THẤT BẠI, LẤY BẤT KỲ CÂU NÀO CÓ TRONG QUESTIONS
    const fallbackDb = await pool.query(
      `SELECT id, question, options, answer, explain 
       FROM questions q
       WHERE q.kind = 'quiz' AND ${HAS_ANSWER} AND ${PUBLIC_BANK_SQL('q')}
       ORDER BY RANDOM() LIMIT $1`,
      [numQuestions]
    ).catch(() => ({ rows: [] }));

    if (fallbackDb.rows.length > 0) {
      questions = fallbackDb.rows.map(q => ({
        id: q.id,
        question: q.question,
        options: normalizeOptions(typeof q.options === 'string' ? JSON.parse(q.options) : q.options),
        answer: q.answer,
        explain: q.explain
      }));

      flashcards = [
        { front: `Thuật ngữ ${cleanSubject}`, back: `Nguyên lý và cấu trúc dữ liệu cốt lõi của môn ${cleanSubject}.` },
        { front: `Khái niệm trọng tâm ${cleanSubject}`, back: `Phương pháp tư duy và áp dụng thực tế trong học phần ${cleanSubject}.` }
      ];

      return res.json({
        success: true,
        source: 'database_fallback',
        subject: cleanSubject,
        questions,
        flashcards,
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Không tìm thấy câu hỏi trong CSDL và không thể kết nối tới dịch vụ AI.'
    });

  } catch (err) {
    console.error("Lỗi controller daily-quiz:", err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err) });
  }
});

module.exports = router;