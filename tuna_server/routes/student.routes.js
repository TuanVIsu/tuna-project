// routes/student.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { requireUser, getAuthUserId, isAdminToken } = require('../middlewares/auth');
const { DAILY_CHECKIN_XP, TODAY_VN } = require('../config/streak');
const { buildFacts, currentSubjects, subjectKey } = require('../rules/facts');
const { LOW_ACCURACY, MIN_ATTEMPTS } = require('../rules/studyRules');
const { isStudying, isRelevant } = require('../utils/subjectScope'); // [APP1]
const { run: runRules } = require('../rules/engine');
const { isApproved, saveRequest } = require('../utils/profileRequest'); // [HS1]

// 1. LIÊN KẾT & CẬP NHẬT HỒ SƠ SINH VIÊN
router.post('/link', requireUser, async (req, res) => {
  const { name, studentCode, className, totalCredits, faculty } = req.body;

  if (!studentCode || !name) {
    return res.status(400).json({ success: false, message: 'Thiếu MSSV hoặc Họ tên sinh viên.' });
  }

  const cleanStudentCode = studentCode.trim().toUpperCase();
  const cleanName = name.trim();
  const cleanFaculty = faculty?.trim() || 'Hệ Thống Thông Tin';
  // [Bảo mật] Chỉ cập nhật hồ sơ của chính mình; không cho đổi zalo_id của tài khoản khác
  const authId = getAuthUserId(req);

  try {
    const conflict = await pool.query(
      `SELECT id FROM users WHERE UPPER(TRIM(student_code)) = $1 AND id != $2 LIMIT 1`,
      [cleanStudentCode, authId]
    );
    if (conflict.rows.length > 0) {
      return res.status(409).json({ success: false, message: `MSSV ${cleanStudentCode} đã được đăng ký bởi tài khoản khác!` });
    }

    // [HS1] Hồ sơ đã duyệt: chỉ ghi yêu cầu sửa, giống /users/sync
    const current = (await pool.query(`SELECT * FROM users WHERE id = $1 AND role = 'student'`, [authId])).rows[0];
    if (isApproved(current)) {
      const saved = await saveRequest(current, { name: cleanName, studentCode: cleanStudentCode, className, faculty });
      if (!saved) return res.status(409).json({ success: false, message: 'Hồ sơ vừa được thay đổi, vui lòng tải lại rồi thử lại!' });
      const { id, name: n, student_code, class_name, faculty: f, is_verified, verification_status, profile_request } = saved;
      return res.json({
        success: true,
        message: profile_request ? 'Đã gửi yêu cầu sửa hồ sơ, chờ Admin duyệt.' : 'Hồ sơ không có gì thay đổi.',
        data: { id, name: n, student_code, class_name, faculty: f, is_verified, verification_status, profile_request },
      });
    }

    const updateRes = await pool.query(
      `UPDATE users
       SET name = $1::TEXT,
           faculty = $2::TEXT,
           class_name = COALESCE($3::TEXT, class_name),
           total_credits = COALESCE($4, total_credits),
           student_code = $5::TEXT,
           -- [LOGIN1] Đổi họ tên/MSSV/ngành/lớp thì về Chờ duyệt (giống /users/sync); vế phải dùng giá trị cũ của dòng
           is_verified = CASE WHEN name IS DISTINCT FROM $1::TEXT OR faculty IS DISTINCT FROM $2::TEXT
                                OR student_code IS DISTINCT FROM $5::TEXT
                                OR ($3::TEXT IS NOT NULL AND class_name IS DISTINCT FROM $3::TEXT)
                              THEN FALSE ELSE is_verified END,
           verification_status = CASE WHEN name IS DISTINCT FROM $1::TEXT OR faculty IS DISTINCT FROM $2::TEXT
                                        OR student_code IS DISTINCT FROM $5::TEXT
                                        OR ($3::TEXT IS NOT NULL AND class_name IS DISTINCT FROM $3::TEXT)
                                      THEN 'pending' ELSE verification_status END
       WHERE id = $6 AND role = 'student'
       RETURNING id, name, student_code, class_name, faculty, is_verified, verification_status`,
      [cleanName, cleanFaculty, className?.trim() || null, Number(totalCredits) || 0, cleanStudentCode, authId]
    );

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ sinh viên của bạn!' });
    }

    res.json({
      success: true,
      message: 'Cập nhật hồ sơ sinh viên thành công!',
      data: updateRes.rows[0]
    });
  } catch (error) {
    console.error('Lỗi student/link:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// 2. LẤY HỒ SƠ VÀ THỐNG KÊ (STREAK, XP, RANK TỪ BẢNG USERS)
// [P4] Bắt buộc đăng nhập. Người khác (không phải chủ tài khoản/admin) chỉ thấy tên, vai trò và thống kê,
// không thấy email, MSSV, lớp, khoa; và chỉ tra theo id số (không dò được theo email/MSSV).
router.get('/profile/:userId', requireUser, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!userId || userId === 'undefined') {
      return res.status(400).json({ success: false, message: 'Thiếu userId' });
    }

    const cleanId = String(userId).trim();

    const userRes = await pool.query(
      `SELECT id, name, email, student_code, class_name, cohort, faculty, role, is_verified, verification_status, profile_request, avatar_version,
              COALESCE(current_streak, 0) AS current_streak,
              COALESCE(xp_points, 0) AS xp_points
       FROM users 
       WHERE student_code = $1 OR zalo_id = $1 OR id::TEXT = $1 OR LOWER(COALESCE(email, '')) = LOWER($1) 
       LIMIT 1`,
      [cleanId]
    );

    let user = userRes.rows[0] || null;
    const isSelfOrAdmin = user && (Number(user.id) === getAuthUserId(req) || isAdminToken(req));
    if (user && !isSelfOrAdmin) {
      user = /^\d+$/.test(cleanId) && String(user.id) === cleanId
        ? { id: user.id, name: user.name, role: user.role, avatar_version: user.avatar_version, current_streak: user.current_streak, xp_points: user.xp_points }
        : null;
    }
    const streak = user?.current_streak || 0;
    const xp = user?.xp_points || 0;

    const rankRes = await pool.query(
      `SELECT COUNT(*) + 1 AS rank 
       FROM users 
       WHERE role = 'student' AND (xp_points > $1 OR (xp_points = $1 AND current_streak > $2))`,
      [xp, streak]
    );
    const rank = parseInt(rankRes.rows[0]?.rank || 1, 10);

    return res.json({
      success: true,
      data: {
        user,
        stats: {
          streak,
          xp,
          rank: rank > 0 ? rank : 1
        }
      }
    });
  } catch (err) {
    console.error('Lỗi lấy hồ sơ sinh viên:', err.message);
    return res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 3. TỔNG HỢP THÔNG BÁO CHO MINI APP
// [R4] Người dùng lấy từ JWT (bỏ qua ?userId= do client gửi, trước đây xem được streak/XP của người khác)
router.get('/notifications', requireUser, async (req, res) => {
  try {
    const authId = getAuthUserId(req);
    const notifications = [];

    // [NGHI1] Tin báo nghỉ, học lại, học bù trong 14 ngày gần đây: xếp trên cùng vì gấp nhất
    const classNews = await pool.query(
      `SELECT id, type, title, body,
              CASE WHEN (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = ${TODAY_VN} THEN 'Hôm nay, ' || TO_CHAR(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI')
                   ELSE TO_CHAR(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM, HH24:MI') END AS time
       FROM student_notifications WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '14 days'
       ORDER BY created_at DESC, id DESC LIMIT 20`,
      [authId]
    );
    const NEWS_ICONS = { cancelled: 'bi-calendar-x-fill', restored: 'bi-calendar-check-fill', makeup: 'bi-calendar-plus-fill', moved: 'bi-calendar-event-fill', exam: 'bi-alarm-fill' };
    classNews.rows.forEach((n) => {
      notifications.push({
        id: `noti_class_${n.id}`,
        type: 'schedule',
        title: n.title,
        desc: n.body,
        time: n.time,
        isRead: false,
        targetTab: 'schedule',
        icon: NEWS_ICONS[n.type] || 'bi-calendar-x-fill',
      });
    });

    // [B2] "Đã giữ chuỗi hôm nay" lấy từ streak_logs theo ngày VN — cùng căn cứ với /streak/check-in.
    // Trước đây dùng users.last_active_date (mặc định CURRENT_DATE khi tạo tài khoản) và ngày UTC,
    // nên tài khoản mới bị báo "đã hoàn thành", còn 0h–7h sáng thì báo sai ngày.
    const userRes = await pool.query(
      `SELECT u.current_streak,
              TO_CHAR(${TODAY_VN}, 'YYYY-MM-DD') AS today_vn,
              EXISTS (SELECT 1 FROM streak_logs l WHERE l.user_id = u.id AND l.activity_date = ${TODAY_VN}) AS has_today,
              EXISTS (SELECT 1 FROM streak_logs l WHERE l.user_id = u.id AND l.activity_date = ${TODAY_VN} - 1) AS has_yesterday
       FROM users u
       WHERE u.id = $1
       LIMIT 1`,
      [authId]
    );
    const u = userRes.rows[0] || {};
    const today = u.today_vn || new Date().toISOString().slice(0, 10);
    const streak = Number(u.current_streak) || 0;

    if (u.has_today) {
      notifications.push({
        id: `noti_streak_done_${today}`,
        type: 'streak',
        title: 'Đã giữ chuỗi hôm nay',
        desc: `Bạn đang giữ chuỗi ${streak} ngày liên tiếp. Hẹn gặp lại ngày mai!`,
        time: 'Hôm nay',
        isRead: true,
        targetTab: 'streak',
        icon: 'bi-trophy-fill',
      });
    } else if (u.has_yesterday && streak > 0) {
      // [B3] Số XP lấy từ hằng số dùng chung (trước ghi cứng +20 trong khi thực tế cộng 10)
      notifications.push({
        id: `noti_streak_alert_${today}`,
        type: 'streak',
        title: 'Giữ chuỗi hôm nay',
        desc: `Chuỗi ${streak} ngày sẽ mất nếu hôm nay bạn chưa học. Hoàn thành 1 nhiệm vụ để giữ chuỗi và nhận +${DAILY_CHECKIN_XP} XP.`,
        time: 'Hôm nay',
        isRead: false,
        targetTab: 'tasks',
        icon: 'bi-fire',
      });
    } else {
      notifications.push({
        id: `noti_streak_alert_${today}`,
        type: 'streak',
        title: 'Bắt đầu chuỗi học hôm nay',
        desc: `Hoàn thành 1 nhiệm vụ học để bắt đầu chuỗi mới và nhận +${DAILY_CHECKIN_XP} XP.`,
        time: 'Hôm nay',
        isRead: false,
        targetTab: 'tasks',
        icon: 'bi-fire',
      });
    }

    // [B4] Chỉ báo học liệu đăng trong 14 ngày gần đây (trước đây luôn lấy 2 bài mới nhất
    // dù đã đăng từ lâu, nên tài khoản mới nào cũng có 2 tin "mới" chưa đọc).
    // [APP1] Chỉ báo học liệu của ngành hoặc môn SV đang học; môn đang học xếp trước.
    const libraryRes = await pool.query(
      `SELECT id, title, subject_name AS subject, faculty_majors AS "facultyMajors",
              curriculum_subject_code AS "curriculumSubjectCode", related_codes AS "relatedCodes",
              TO_CHAR(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM') AS formatted_date
       FROM admin_library_resources
       WHERE is_published = true
         AND created_at >= NOW() - INTERVAL '14 days'
       ORDER BY created_at DESC
       LIMIT 200`
    ).catch(() => ({ rows: [] }));
    const mine = libraryRes.rows.length ? await currentSubjects(authId) : null;
    const newDocs = libraryRes.rows.filter((d) => isRelevant(d, mine));

    [...newDocs.filter((d) => isStudying(d, mine)), ...newDocs.filter((d) => !isStudying(d, mine))].slice(0, 3).forEach((doc) => {
      notifications.push({
        id: `noti_lib_${doc.id}`,
        type: 'library',
        title: `Học liệu mới: ${doc.subject}`,
        desc: `"${doc.title}" vừa được đăng. Bấm để xem hoặc lưu về máy.`,
        time: doc.formatted_date || 'Gần đây',
        isRead: false,
        targetTab: 'library',
        icon: 'bi-journal-bookmark-fill',
      });
    });

    res.json({ success: true, data: notifications });
  } catch (err) {
    console.error('Lỗi lấy thông báo sinh viên:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err), data: [] });
  }
});

// [TD1] Tiến độ của chính sinh viên: tỉ lệ đúng theo môn trong 30 ngày, môn cần ôn xếp trước.
const PROGRESS_DAYS = 30;
router.get('/progress', requireUser, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT subject, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_correct)::int AS correct,
              COUNT(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date > ${TODAY_VN} - 7)::int AS week
       FROM quiz_answer_attempts
       WHERE user_id = $1 AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date > ${TODAY_VN} - ${PROGRESS_DAYS}
       GROUP BY subject ORDER BY total DESC`,
      [getAuthUserId(req)]
    );
    // Cùng một môn có thể ghi dưới vài tên ("[Hôm nay] CSDL", "CSDL.pdf"): gộp lại
    const bySubject = new Map();
    for (const r of rows) {
      const key = subjectKey(r.subject);
      if (!key) continue;
      const s = bySubject.get(key) || { name: r.subject.replace(/^\s*\[[^\]]*\]\s*/, '').replace(/\.(pdf|docx?|pptx?|txt)$/i, '').trim(), total: 0, correct: 0 };
      s.total += r.total;
      s.correct += r.correct;
      bySubject.set(key, s);
    }
    const subjects = [...bySubject.values()]
      .map((s) => ({ ...s, rate: Math.round((s.correct / s.total) * 100), weak: s.total >= MIN_ATTEMPTS && s.correct / s.total < LOW_ACCURACY }))
      .sort((a, b) => b.weak - a.weak || (a.weak ? a.rate - b.rate : b.total - a.total));
    const sum = (f) => rows.reduce((n, r) => n + r[f], 0);
    const total = sum('total');
    res.json({ success: true, days: PROGRESS_DAYS, total, week: sum('week'), rate: total ? Math.round((sum('correct') / total) * 100) : null, subjects });
  } catch (err) {
    console.error('Lỗi tiến độ học tập:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// [RB-3] Cố vấn học tập dựa trên luật: gợi ý hôm nay học gì, kèm "Vì sao".
// body: { subjects: [tên môn trong hồ sơ học tập], targetGoal }
router.post('/recommendations', requireUser, async (req, res) => {
  try {
    const subjects = (Array.isArray(req.body?.subjects) ? req.body.subjects : [])
      .map((x) => String(x || '').trim().slice(0, 150))
      .filter((x) => x && x !== 'undefined')
      .slice(0, 12);
    const targetGoal = ['HocBong', 'KhaGioi', 'QuaMon'].includes(req.body?.targetGoal) ? req.body.targetGoal : 'KhaGioi';
    const facts = await buildFacts(getAuthUserId(req), { subjects, targetGoal });
    const result = runRules(facts);
    res.json({ success: true, today: facts.today, ...result });
  } catch (err) {
    console.error('Lỗi /student/recommendations:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;