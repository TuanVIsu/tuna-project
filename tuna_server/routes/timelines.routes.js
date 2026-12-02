// routes/timelines.routes.js
// [D2] API lịch tự học cá nhân (bảng learning_timelines) cho TimelinePage & HomeSection của Mini App.
// Việc tạo lịch tự động bằng thuật toán WRR vẫn nằm ở schedules.routes.js (POST /timelines/generate-wrr-plan).
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { requireUser, getAuthUserId } = require('../middlewares/auth');

const { isValidDate } = require('../utils/validate'); // [P7] kiểm tra ngày có thật, không chỉ đúng định dạng
const TASK_TYPES = ['doc_study', 'quiz', 'flashcard', 'review', 'custom'];
const MAX_RANGE_DAYS = 120;

const RETURNING_COLUMNS = `
  id, subject, goal_level AS "goalLevel", TO_CHAR(timeline_date, 'YYYY-MM-DD') AS "timelineDate",
  time_slot AS "timeSlot", task_type AS "taskType", title, description,
  duration_minutes AS "durationMinutes", is_completed AS "isCompleted", action_target AS "actionTarget"`;

const cleanText = (v, max) => (v === undefined || v === null ? null : String(v).trim().slice(0, max));
const normalizeTaskType = (v) => (TASK_TYPES.includes(v) ? v : 'quiz');
const actionTargetOf = (taskType) => (taskType === 'doc_study' ? 'docs' : 'tasks');
const clampDuration = (v) => Math.min(240, Math.max(5, Number(v) || 15));

// Mọi API lịch tự học đều yêu cầu đăng nhập; định danh lấy từ JWT (bỏ qua userId / x-user-id do client gửi)
router.use(requireUser);

// 1. LẤY LỊCH TỰ HỌC TRONG KHOẢNG NGÀY
router.get('/', async (req, res) => {
  const userId = getAuthUserId(req);
  const { startDate, endDate } = req.query;

  try {
    const params = [userId];
    let where = 'user_id = $1';

    if (startDate && isValidDate(startDate)) {
      params.push(startDate);
      where += ` AND timeline_date >= $${params.length}::date`;
    }
    if (endDate && isValidDate(endDate)) {
      params.push(endDate);
      where += ` AND timeline_date <= $${params.length}::date`;
    }
    if (!startDate && !endDate) {
      // Mặc định: từ hôm nay đến tối đa MAX_RANGE_DAYS ngày tới
      where += ` AND timeline_date BETWEEN CURRENT_DATE AND CURRENT_DATE + ${MAX_RANGE_DAYS}`;
    }

    const { rows } = await pool.query(
      `SELECT ${RETURNING_COLUMNS}
       FROM learning_timelines
       WHERE ${where}
       ORDER BY timeline_date ASC, time_slot ASC, id ASC
       LIMIT 500`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Lỗi GET /timelines:', err.message);
    res.status(500).json({ success: false, message: 'Không thể tải lịch tự học!' });
  }
});

// 2. THÊM CA TỰ HỌC THỦ CÔNG
router.post('/', async (req, res) => {
  const userId = getAuthUserId(req);
  const { title, timelineDate, timeSlot, taskType, description, durationMinutes, subject, goalLevel } = req.body;

  if (!title || !String(title).trim()) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập tiêu đề ca học!' });
  }
  if (!timelineDate || !isValidDate(timelineDate)) {
    return res.status(400).json({ success: false, message: 'Ngày học không hợp lệ (định dạng YYYY-MM-DD)!' });
  }

  // [P9] Bấm "Thêm" nhiều lần cùng lúc chỉ tạo 1 bản ghi: khóa theo user trong transaction rồi kiểm tra trùng
  // (cùng ngày, khung giờ, tiêu đề). Trùng thì trả lại bản ghi đã có.
  const type = normalizeTaskType(taskType);
  const values = [
    userId,
    cleanText(subject, 255) || 'Tự học',
    cleanText(goalLevel, 50) || 'KhaGioi',
    timelineDate,
    cleanText(timeSlot, 50) || '19:30 - 20:15',
    type,
    cleanText(title, 255),
    cleanText(description, 2000) || '',
    clampDuration(durationMinutes),
    actionTargetOf(type),
  ];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('learning_timelines'), $1)`, [userId]);
    const dup = await client.query(
      `SELECT ${RETURNING_COLUMNS} FROM learning_timelines
       WHERE user_id = $1 AND timeline_date = $2 AND time_slot = $3 AND title = $4
       LIMIT 1`,
      [userId, timelineDate, values[4], values[6]]
    );
    if (dup.rows.length > 0) {
      await client.query('COMMIT');
      return res.json({ success: true, duplicate: true, message: 'Ca tự học này đã có trong lịch!', data: dup.rows[0] });
    }
    const { rows } = await client.query(
      `INSERT INTO learning_timelines
         (user_id, subject, goal_level, timeline_date, time_slot, task_type, title, description, duration_minutes, is_completed, action_target)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10)
       RETURNING ${RETURNING_COLUMNS}`,
      values
    );
    await client.query('COMMIT');
    res.json({ success: true, message: 'Đã thêm ca tự học!', data: rows[0] });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Lỗi POST /timelines:', err.message);
    res.status(500).json({ success: false, message: 'Không thể thêm ca tự học!' });
  } finally {
    client.release();
  }
});

// 3. CẬP NHẬT CA TỰ HỌC (chỉ của chính mình)
router.put('/:id', async (req, res) => {
  const userId = getAuthUserId(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Mã ca học không hợp lệ!' });
  }

  const { title, timeSlot, taskType, description, durationMinutes, subject, isCompleted, timelineDate } = req.body;
  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({ success: false, message: 'Tiêu đề không được để trống!' });
  }
  if (timelineDate !== undefined && !isValidDate(String(timelineDate))) {
    return res.status(400).json({ success: false, message: 'Ngày học không hợp lệ!' });
  }

  try {
    const type = taskType !== undefined ? normalizeTaskType(taskType) : null;
    const { rows } = await pool.query(
      `UPDATE learning_timelines SET
         title = COALESCE($1, title),
         time_slot = COALESCE($2, time_slot),
         task_type = COALESCE($3, task_type),
         action_target = COALESCE($4, action_target),
         description = COALESCE($5, description),
         duration_minutes = COALESCE($6, duration_minutes),
         subject = COALESCE($7, subject),
         is_completed = COALESCE($8, is_completed),
         timeline_date = COALESCE($9::date, timeline_date)
       WHERE id = $10 AND user_id = $11
       RETURNING ${RETURNING_COLUMNS}`,
      [
        cleanText(title, 255),
        cleanText(timeSlot, 50),
        type,
        type ? actionTargetOf(type) : null,
        description !== undefined ? cleanText(description, 2000) : null,
        durationMinutes !== undefined ? clampDuration(durationMinutes) : null,
        cleanText(subject, 255),
        typeof isCompleted === 'boolean' ? isCompleted : null,
        timelineDate || null,
        id,
        userId,
      ]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ca học!' });
    }
    res.json({ success: true, message: 'Cập nhật thành công!', data: rows[0] });
  } catch (err) {
    console.error('Lỗi PUT /timelines/:id:', err.message);
    res.status(500).json({ success: false, message: 'Không thể cập nhật ca học!' });
  }
});

// 4. XÓA CA TỰ HỌC (chỉ của chính mình)
router.delete('/:id', async (req, res) => {
  const userId = getAuthUserId(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Mã ca học không hợp lệ!' });
  }

  try {
    const result = await pool.query(
      `DELETE FROM learning_timelines WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ca học!' });
    }
    res.json({ success: true, message: 'Đã xóa khỏi lịch trình!' });
  } catch (err) {
    console.error('Lỗi DELETE /timelines/:id:', err.message);
    res.status(500).json({ success: false, message: 'Không thể xóa ca học!' });
  }
});

module.exports = router;
