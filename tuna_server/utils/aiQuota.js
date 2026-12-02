// utils/aiQuota.js
// [Q1] Tách từ routes/ai.routes.js để API ngân hàng câu hỏi (routes/questions.routes.js) dùng chung
// cấu hình AI, hạn mức token theo ngày và chuẩn hóa đáp án.
const pool = require('../config/db');

// Helper: Tự động khởi tạo hoặc lấy cấu hình AI từ CSDL
const getOrCreateAiSettings = async () => {
  try {
    const settingsRes = await pool.query(
      `SELECT id, daily_token_limit_per_user, enable_ai_global, cache_ttl_hours, max_questions_per_gen 
       FROM system_ai_settings 
       ORDER BY id DESC LIMIT 1`
    );
    if (settingsRes.rows.length > 0) {
      return settingsRes.rows[0];
    }

    const insertRes = await pool.query(
      `INSERT INTO system_ai_settings (enable_ai_global, daily_token_limit_per_user, cache_ttl_hours, max_questions_per_gen)
       VALUES (TRUE, 15000, 24, 5)
       RETURNING id, daily_token_limit_per_user, enable_ai_global, cache_ttl_hours, max_questions_per_gen`
    );
    return insertRes.rows[0];
  } catch (err) {
    console.error("Lỗi khởi tạo cấu hình AI:", err.message);
    return {
      id: 1,
      daily_token_limit_per_user: 15000,
      enable_ai_global: true,
      cache_ttl_hours: 24,
      max_questions_per_gen: 5,
    };
  }
};

// Helper: Kiểm tra Gateway & Hạn mức token
const checkUserTokenLimit = async (userId) => {
  try {
    const settings = await getOrCreateAiSettings();

    if (!settings.enable_ai_global) {
      return { 
        allowed: false, 
        reason: 'Gateway Gemini AI đang tạm dừng bởi Quản trị viên để bảo trì hệ thống!' 
      };
    }

    if (!userId) {
      // [Bảo mật] Không xác định được người dùng thì không cấp quyền gọi AI (chống lạm dụng quota)
      return { allowed: false, reason: 'Vui lòng đăng nhập để sử dụng tính năng AI!' };
    }

    const todayUsageRes = await pool.query(
      `SELECT COALESCE(SUM(total_tokens), 0)::BIGINT AS used_today 
       FROM ai_token_logs 
       WHERE user_id = $1 
         AND created_at >= CURRENT_DATE`,
      [userId]
    );

    const usedToday = parseInt(todayUsageRes.rows[0]?.used_today || 0, 10);
    const limit = parseInt(settings.daily_token_limit_per_user || 15000, 10);

    if (usedToday >= limit) {
      return { 
        allowed: false, 
        reason: `Bạn đã sử dụng hết định mức AI trong ngày (${usedToday.toLocaleString()} / ${limit.toLocaleString()} tokens). Vui lòng quay lại vào ngày mai!` 
      };
    }

    return { allowed: true, settings, usedToday };
  } catch (err) {
    console.error("Lỗi kiểm tra hạn mức AI:", err.message);
    return { allowed: true, settings: { cache_ttl_hours: 24, max_questions_per_gen: 5 } };
  }
};

// Helper: Chuẩn hóa options thành dạng mảng chuỗi ["A. ...", "B. ...", "C. ...", "D. ..."]
const normalizeOptions = (rawOptions) => {
  if (!Array.isArray(rawOptions)) return [];
  return rawOptions.map((opt, idx) => {
    const letter = String.fromCharCode(65 + idx);
    if (typeof opt === 'string') {
      const match = opt.trim().match(/^[A-D][\.\:\s]+(.*)/i);
      return match ? `${letter}. ${match[1].trim()}` : `${letter}. ${opt.trim()}`;
    }
    if (typeof opt === 'object' && opt !== null) {
      const text = opt.text || opt.value || opt.label || Object.values(opt)[0] || '';
      return `${letter}. ${String(text).trim()}`;
    }
    return `${letter}. ${String(opt).trim()}`;
  });
};

// Ghi nhận token ước tính (4 ký tự ~ 1 token) cho hạn mức theo ngày
const logAiTokens = (userId, featureType, promptText, outputText) => {
  if (!userId) return Promise.resolve();
  const promptTokens = Math.round(String(promptText || '').length / 4);
  const completionTokens = Math.round(String(outputText || '').length / 4);
  const total = promptTokens + completionTokens;
  const costUsd = Number(((total / 1000000) * 0.35).toFixed(6));
  return pool
    .query(
      `INSERT INTO ai_token_logs (user_id, feature_type, prompt_tokens, completion_tokens, total_tokens, cost_usd)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, featureType, promptTokens, completionTokens, total, costUsd]
    )
    .catch(() => {});
};

module.exports = { getOrCreateAiSettings, checkUserTokenLimit, normalizeOptions, logAiTokens };
