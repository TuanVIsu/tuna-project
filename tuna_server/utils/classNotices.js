// utils/classNotices.js — [NGHI1] Soạn và gửi tin báo nghỉ / học lại / học bù tới sinh viên của một buổi học.
//  1. saveNotices: ghi vào student_notifications TRONG giao dịch của thao tác chính (không báo nghỉ mà thiếu tin).
//  2. sendNotices: sau khi đã COMMIT mới báo máy đang mở web (socket) và đẩy ra điện thoại; chạy nền, lỗi không ảnh hưởng.
const { sendPush } = require('./push');
const { notifyStudents } = require('../sockets/chat.socket');

const KEEP_DAYS = 60;
const DAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

// { date: '2027-01-04', start: 1, end: 3, room: 'C201' } -> "Thứ 2, 04/01/2027, tiết 1–3, phòng C201"
const describeSlot = ({ date, start, end, room }) => {
  const day = DAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const place = !room ? '' : /^\s*phòng/i.test(room) ? `, ${room}` : `, phòng ${room}`;
  return `${day}, ${date.split('-').reverse().join('/')}${start ? `, tiết ${start}–${end}` : ''}${place}`;
};

const saveNotices = async (client, userIds, { type, scheduleId, title, body }) => {
  // Dọn tin cũ của trường (chuông chỉ hiện 14 ngày gần đây) để bảng không phình mãi
  await client.query(`DELETE FROM student_notifications WHERE created_at < NOW() - INTERVAL '${KEEP_DAYS} days'`);
  if (!userIds.length) return;
  await client.query(
    `INSERT INTO student_notifications (user_id, schedule_id, type, title, body)
     SELECT id, $2::int, $3::varchar, $4::varchar, $5::varchar FROM unnest($1::int[]) AS id`,
    [userIds, scheduleId, type, title.slice(0, 200), body.slice(0, 600)]
  );
};

const sendNotices = (req, userIds, { type, scheduleId, title, body }) => {
  if (!userIds.length) return;
  notifyStudents(req.app.get('io'), userIds, { type, title, body });
  sendPush(userIds, { title, body, tab: 'schedule', tag: `buoi-${scheduleId}` }).catch(() => {});
};

module.exports = { describeSlot, saveNotices, sendNotices };
