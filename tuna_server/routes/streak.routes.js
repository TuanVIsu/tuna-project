// routes/streak.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { requireUser, getAuthUserId, isAdminToken } = require('../middlewares/auth');

const DAILY_CHECKIN_XP = 10;

// [H1] "Hôm nay" theo giờ Việt Nam (UTC+7). Server/DB chạy UTC nên CURRENT_DATE lệch 1 ngày từ 0h–7h sáng.
const TODAY_VN = `(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;

// Helper: Phân giải chính xác id nguyên số của user
const resolveDbUserId = async (rawId) => {
  if (!rawId || rawId === 'undefined' || rawId === 'null') return null;
  const cleanId = String(rawId).trim();
  if (/^\d+$/.test(cleanId)) return parseInt(cleanId, 10);
  try {
    const res = await pool.query(
      `SELECT id FROM users 
       WHERE student_code = $1 OR zalo_id = $1 OR LOWER(email) = LOWER($1)
       LIMIT 1`,
      [cleanId]
    );
    if (res.rows.length > 0) return res.rows[0].id;
  } catch (err) {
    console.warn("Lỗi resolveDbUserId:", err.message);
  }
  return null;
};

// [Sửa lỗi D1] Route bảng xếp hạng phải khai báo TRƯỚC '/:userId'; nếu không, khi router
// được gắn ở '/api', GET /api/leaderboard bị '/:userId' bắt mất (userId = 'leaderboard').
// 3. GET /api/leaderboard - BẢNG XẾP HẠNG TOP SINH VIÊN (LỌC CHUẨN, ĐẦY ĐỦ THÔNG TIN)
router.get(['/leaderboard', '/top/ranks'], async (req, res) => {
  try {
    const query = `
      SELECT 
        u.id AS user_id,
        COALESCE(u.name, 'Sinh viên TUNA') AS user_name,
        COALESCE(u.student_code, '') AS student_code,
        u.avatar,
        u.avatar_version AS "avatarVersion",
        COALESCE(u.class_name, 'Chưa xếp lớp') AS class_name,
        COALESCE(u.xp_points, 0) AS xp,
        COALESCE(u.current_streak, 0) AS streak,
        COALESCE(u.longest_streak, 0) AS longest_streak
      FROM users u
      WHERE u.role = 'student' 
        AND COALESCE(u.is_active, true) = TRUE
        AND (COALESCE(u.xp_points, 0) > 0 OR COALESCE(u.current_streak, 0) > 0)
      ORDER BY COALESCE(u.xp_points, 0) DESC, COALESCE(u.current_streak, 0) DESC, u.id ASC
      LIMIT 50
    `;
    const { rows } = await pool.query(query);

    // [H3] Hạng của chính người đang xem (kể cả khi ngoài top 50 hoặc chưa có XP).
    // optionalAuth đã gắn req.user nếu request có JWT hợp lệ.
    let me = null;
    const viewerId = getAuthUserId(req);
    if (viewerId) {
      const meRes = await pool.query(
        `WITH ranked AS (
           SELECT u.id,
                  ROW_NUMBER() OVER (
                    ORDER BY COALESCE(u.xp_points, 0) DESC, COALESCE(u.current_streak, 0) DESC, u.id ASC
                  ) AS rank
           FROM users u
           WHERE u.role = 'student'
             AND COALESCE(u.is_active, true) = TRUE
             AND (COALESCE(u.xp_points, 0) > 0 OR COALESCE(u.current_streak, 0) > 0)
         )
         SELECT COALESCE(u.xp_points, 0) AS xp, COALESCE(u.current_streak, 0) AS streak,
                r.rank, (SELECT COUNT(*) FROM ranked) AS total
         FROM users u
         LEFT JOIN ranked r ON r.id = u.id
         WHERE u.id = $1`,
        [viewerId]
      );
      const m = meRes.rows[0];
      if (m) {
        me = {
          user_id: viewerId,
          rank: m.rank ? Number(m.rank) : null, // null = chưa có XP nên chưa được xếp hạng
          total: Number(m.total) || 0,
          xp: Number(m.xp) || 0,
          streak: Number(m.streak) || 0,
        };
      }
    }

    // [P6] Bảng xếp hạng ai cũng xem được: MSSV của người khác được che bớt (SV**01), chỉ chính chủ/admin thấy đủ
    const viewerIsAdmin = isAdminToken(req);
    const maskCode = (code) => (code.length <= 4 ? '*'.repeat(code.length) : `${code.slice(0, 2)}${'*'.repeat(code.length - 4)}${code.slice(-2)}`);
    const leaderboard = rows.map((r) => {
      const isMe = viewerId != null && Number(r.user_id) === viewerId;
      return { ...r, is_me: isMe, student_code: isMe || viewerIsAdmin || !r.student_code ? r.student_code : maskCode(r.student_code) };
    });

    res.json({ success: true, leaderboard, me });
  } catch (err) {
    console.error("Lỗi GET /api/leaderboard:", err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err), leaderboard: [] });
  }
});

// 1. GET /api/streak/:userId - LẤY THÔNG TIN STREAK VÀ LỊCH SỬ HỌC 14 NGÀY
router.get('/:userId', async (req, res) => {
  try {
    const finalUserId = await resolveDbUserId(req.params.userId);

    if (!finalUserId) {
      return res.json({
        success: true,
        current_streak: 0,
        longest_streak: 0,
        xp_points: 0,
        streak_freeze: 0,
        activeDays: []
      });
    }

    // Tự động kiểm tra nếu bỏ lỡ quá 1 ngày thì reset streak về 0 trong DB
    await pool.query(
      `UPDATE users 
       SET current_streak = 0 
       WHERE id = $1 
         AND last_active_date IS NOT NULL 
         AND (${TODAY_VN} - last_active_date) > 1`,
      [finalUserId]
    ).catch(() => {});

    const [userRes, logsRes] = await Promise.all([
      pool.query(
        `SELECT id, current_streak, longest_streak, xp_points, streak_freeze_count, 
                TO_CHAR(last_active_date, 'YYYY-MM-DD') AS last_active_date
         FROM users 
         WHERE id = $1`,
        [finalUserId]
      ),
      pool.query(
        `SELECT TO_CHAR(activity_date, 'YYYY-MM-DD') AS act_date 
         FROM streak_logs 
         WHERE user_id = $1 
           AND activity_date >= ${TODAY_VN} - 14
         ORDER BY activity_date ASC`,
        [finalUserId]
      ).catch(() => ({ rows: [] }))
    ]);

    const s = userRes.rows[0] || {
      current_streak: 0,
      longest_streak: 0,
      xp_points: 0,
      streak_freeze_count: 0
    };

    const activeDays = logsRes.rows.map((r) => r.act_date);

    res.json({
      success: true,
      user_id: finalUserId,
      current_streak: Number(s.current_streak) || 0,
      longest_streak: Number(s.longest_streak) || Number(s.current_streak) || 0,
      xp_points: Number(s.xp_points) || 0,
      streak_freeze: Number(s.streak_freeze_count) || 0,
      last_completed_date: s.last_active_date,
      activeDays
    });
  } catch (err) {
    console.error("Lỗi GET /api/streak/:userId:", err);
    res.status(errorStatus(err)).json({ success: false, error: publicError(err) });
  }
});

// 2. POST /api/streak/check-in - ĐIỂM DANH, CỘNG XP VÀ TÍNH CHUỖI STREAK CHUẨN XÁC
router.post('/check-in', requireUser, async (req, res) => {
  // [Bảo mật] Định danh từ JWT; XP cố định phía server (không nhận xpBonus từ client)
  const finalUserId = getAuthUserId(req);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // [H1] Căn cứ "đã điểm danh hôm nay" là bản ghi streak_logs (UNIQUE user_id + activity_date),
    // KHÔNG dùng users.last_active_date: cột này có DEFAULT CURRENT_DATE nên tài khoản mới tạo
    // bị coi là "đã điểm danh" ngay ngày đầu -> không được cộng XP, không lên bảng xếp hạng.
    const logRes = await client.query(
      `INSERT INTO streak_logs (user_id, activity_date, xp_earned, created_at)
       VALUES ($1, ${TODAY_VN}, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id, activity_date) DO NOTHING
       RETURNING id`,
      [finalUserId, DAILY_CHECKIN_XP]
    );

    if (logRes.rows.length === 0) {
      await client.query('COMMIT');
      const r = (await pool.query(
        `SELECT current_streak, longest_streak, xp_points FROM users WHERE id = $1`,
        [finalUserId]
      )).rows[0] || {};
      return res.json({
        success: true,
        alreadyCheckedIn: true,
        xp_added: 0,
        message: 'Hôm nay bạn đã nhận XP rồi (mỗi ngày 1 lần).',
        current_streak: Number(r.current_streak) || 0,
        longest_streak: Number(r.longest_streak) || 0,
        xp_points: Number(r.xp_points) || 0,
      });
    }

    // Chuỗi ngày: liên tiếp nếu có bản ghi của NGÀY HÔM QUA (giờ VN) trong streak_logs
    const userRes = await client.query(
      `SELECT u.current_streak, u.longest_streak,
              EXISTS (
                SELECT 1 FROM streak_logs l
                WHERE l.user_id = u.id AND l.activity_date = ${TODAY_VN} - 1
              ) AS has_yesterday
       FROM users u
       WHERE u.id = $1
       FOR UPDATE`,
      [finalUserId]
    );

    if (userRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Người dùng không tồn tại' });
    }

    const row = userRes.rows[0];
    const nextStreak = row.has_yesterday ? (Number(row.current_streak) || 0) + 1 : 1;
    const nextLongest = Math.max(Number(row.longest_streak) || 0, nextStreak);

    const updated = await client.query(
      `UPDATE users
       SET current_streak = $1,
           longest_streak = $2,
           xp_points = COALESCE(xp_points, 0) + $3,
           last_active_date = ${TODAY_VN}
       WHERE id = $4
       RETURNING xp_points`,
      [nextStreak, nextLongest, DAILY_CHECKIN_XP, finalUserId]
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      alreadyCheckedIn: false,
      xp_added: DAILY_CHECKIN_XP,
      message: `Điểm danh thành công! Nhận +${DAILY_CHECKIN_XP} XP!`,
      current_streak: nextStreak,
      longest_streak: nextLongest,
      xp_points: Number(updated.rows[0].xp_points) || 0,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error("Lỗi POST /api/streak/check-in:", err);
    res.status(500).json({ success: false, message: 'Chưa ghi nhận được điểm danh, vui lòng thử lại.' });
  } finally {
    client.release();
  }
});

module.exports = router;