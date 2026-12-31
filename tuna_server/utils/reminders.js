// utils/reminders.js — [NHAC1] Nhắc theo giờ (giờ Việt Nam), server tự chạy 10 phút một lần:
//  - lịch thi: 18h–22h tối hôm trước; máy chủ ngủ đêm đó thì nhắc bù sáng ngày thi, trước giờ thi;
//  - giữ chuỗi học: 20h–22h, chỉ người đang có chuỗi, hôm nay chưa học và đã bật thông báo trên máy.
// Không gửi trùng: đánh dấu trong CSDL TRƯỚC khi gửi (chỉ mục student_notifications_exam_once, cột streak_reminded_on).
const pool = require('../config/db');
const { TODAY_VN } = require('../config/streak');
const { studentsOfSession } = require('../rules/facts');
const { describeSlot } = require('./classNotices');
const { publicKey, sendPush } = require('./push');
const { notifyStudents } = require('../sockets/chat.socket');

const EVERY_MS = 10 * 60 * 1000;
const EXAM_TTL = 10 * 60 * 60; // máy tắt mạng: giữ tin tới sáng ngày thi
const STREAK_TTL = 3 * 60 * 60; // qua ngày thì nhắc chuỗi không còn ý nghĩa
const AFTERNOON_PERIOD = 6; // tiết 6 bắt đầu lúc 13:00

const hourVN = () => (new Date().getUTCHours() + 7) % 24;
// Buổi thi nào cần nhắc vào giờ này: { day: 0 hôm nay | 1 ngày mai, fromPeriod }
const examWindow = (hour) => {
  if (hour >= 18 && hour < 22) return { day: 1, fromPeriod: 1 };
  if (hour >= 5 && hour < 7) return { day: 0, fromPeriod: 1 };
  if (hour >= 7 && hour < 12) return { day: 0, fromPeriod: AFTERNOON_PERIOD };
  return null;
};

const remindExams = async (io, { day, fromPeriod }) => {
  const { rows: exams } = await pool.query(
    `SELECT s.id, s.user_id, s.schedule_scope AS scope, COALESCE(p.subject_name, s.title) AS name,
            TO_CHAR(s.specific_date, 'YYYY-MM-DD') AS date, s.start_period AS start, s.end_period AS end, s.room
     FROM schedules s LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id
     WHERE s.schedule_type = 'exam' AND s.cancelled_at IS NULL AND s.specific_date = ${TODAY_VN} + $1::int AND s.start_period >= $2`,
    [day, fromPeriod]
  );
  let sent = 0;
  for (const e of exams) {
    const receivers = e.scope === 'personal' ? [e.user_id].filter(Boolean) : await studentsOfSession(e.id);
    if (!receivers.length) continue;
    const title = `${day ? 'Ngày mai' : 'Hôm nay'} thi: ${e.name}`.slice(0, 200);
    const body = describeSlot(e).slice(0, 600);
    const { rows } = await pool.query(
      `INSERT INTO student_notifications (user_id, schedule_id, type, title, body)
       SELECT id, $2::int, 'exam', $3::varchar, $4::varchar FROM unnest($1::int[]) AS id
       ON CONFLICT (user_id, schedule_id) WHERE type = 'exam' DO NOTHING RETURNING user_id`,
      [receivers, e.id, title, body]
    );
    const fresh = rows.map((r) => r.user_id);
    if (!fresh.length) continue;
    sent += fresh.length;
    notifyStudents(io, fresh, { type: 'exam', title, body });
    await sendPush(fresh, { title, body, tab: 'schedule', tag: `thi-${e.id}` }, { ttl: EXAM_TTL });
  }
  return sent;
};

const remindStreaks = async () => {
  if (!publicKey()) return 0; // chưa bật thông báo đẩy: chuông trong app đã có tin giữ chuỗi
  const { rows } = await pool.query(
    `UPDATE push_subscriptions d SET streak_reminded_on = ${TODAY_VN}
     FROM users u
     WHERE u.id = d.user_id AND d.streak_reminded_on IS DISTINCT FROM ${TODAY_VN}
       AND u.role = 'student' AND COALESCE(u.is_active, TRUE) AND u.current_streak > 0
       AND EXISTS (SELECT 1 FROM streak_logs l WHERE l.user_id = u.id AND l.activity_date = ${TODAY_VN} - 1)
       AND NOT EXISTS (SELECT 1 FROM streak_logs l WHERE l.user_id = u.id AND l.activity_date = ${TODAY_VN})
     RETURNING d.user_id, u.current_streak AS streak`
  );
  const byStreak = new Map();
  rows.forEach((r) => byStreak.set(r.streak, (byStreak.get(r.streak) || new Set()).add(r.user_id)));
  for (const [streak, ids] of byStreak) {
    await sendPush([...ids], { title: `Giữ chuỗi ${streak} ngày`, body: 'Hôm nay bạn chưa học. Làm một bài ngắn là giữ được chuỗi.', tab: 'tasks', tag: 'chuoi-hoc' }, { ttl: STREAK_TTL });
  }
  return new Set(rows.map((r) => r.user_id)).size;
};

/** Chạy một lượt cho mọi trường đang hoạt động. hour: chỉ để kiểm thử. */
const runReminders = async (io, hour = hourVN()) => {
  const total = { exams: 0, streaks: 0 };
  const exam = examWindow(hour);
  const streak = hour >= 20 && hour < 22;
  if (!exam && !streak) return total;
  const { rows: schools } = await pool.runAsPlatform(() => pool.query('SELECT id FROM public.schools WHERE is_active ORDER BY id'));
  for (const s of schools) {
    // Một trường lỗi không được làm trường khác mất tin
    await pool.runAsSchool(s.id, async () => {
      if (exam) total.exams += await remindExams(io, exam);
      if (streak) total.streaks += await remindStreaks();
    }).catch((err) => console.error(`[NHAC1] Lỗi nhắc lịch của trường ${s.id}:`, err.message));
  }
  return total;
};

const startReminders = (io) => {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const t = await runReminders(io);
      if (t.exams || t.streaks) console.log(`🔔 [NHAC1] Đã nhắc ${t.exams} lượt thi, ${t.streaks} người giữ chuỗi`);
    } catch (err) {
      console.error('[NHAC1] Lỗi nhắc lịch:', err.message);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 20 * 1000).unref(); // máy chủ vừa thức dậy: nhắc bù ngay
  setInterval(tick, EVERY_MS).unref();
};

module.exports = { runReminders, startReminders };
