// utils/profileRequest.js — [HS1] Yêu cầu sửa hồ sơ của sinh viên ĐÃ DUYỆT.
// Hồ sơ đã duyệt (thường do admin nhập từ danh sách) là dữ liệu gốc: sinh viên chỉ gửi yêu cầu, admin duyệt thì hồ sơ mới đổi.
// Yêu cầu nằm trong cột users.profile_request: { status: 'pending' | 'rejected', at, changes: { <trường>: <giá trị mới> } }.
// Mỗi sinh viên có tối đa một yêu cầu, gửi lại thì thay yêu cầu cũ. Chỉ lưu trường khác hồ sơ hiện tại, nên khi duyệt
// không ghi đè những trường admin đã sửa trong lúc chờ. Cột chỉ có giá trị khi hồ sơ đang ở trạng thái Đã duyệt.
const pool = require('../config/db');
const { cleanText } = require('./validate');
const { normalizeCohort } = require('../rules/facts');

// trường trong yêu cầu -> [cột trong bảng users, nhãn, cách chuẩn hóa trước khi lưu]
const FIELDS = {
  name: ['name', 'Họ tên', (v) => cleanText(v, 100)],
  studentCode: ['student_code', 'MSSV', (v) => cleanText(v, 30).toUpperCase()],
  className: ['class_name', 'Lớp', (v) => cleanText(v, 50).toUpperCase()],
  faculty: ['faculty', 'Ngành', (v) => cleanText(v, 100)],
  cohort: ['cohort', 'Khóa', (v) => normalizeCohort(v) || ''],
};
const KEYS = Object.keys(FIELDS);

const isApproved = (u) => u?.is_verified === true && u.verification_status === 'approved';

// "2023" và "K23" là cùng một khóa; ngành không phân biệt hoa thường; họ tên thì có ("nguyễn an" -> "Nguyễn An" là sửa thật)
const same = (key, a, b) => (key === 'faculty' ? a.toUpperCase() === b.toUpperCase() : a === b);

/** Những trường thật sự khác hồ sơ hiện tại. Trường không gửi hoặc để trống thì coi như không xin đổi. */
const diffProfile = (user, next) => {
  const changes = {};
  for (const key of KEYS) {
    const [column, , clean] = FIELDS[key];
    const value = clean(next[key] ?? '');
    if (value && !same(key, value, clean(user[column] ?? ''))) changes[key] = value;
  }
  return Object.keys(changes).length ? changes : null;
};

const describeChanges = (user, changes) =>
  KEYS.filter((k) => changes[k]).map((k) => `${FIELDS[k][1]}: ${user[FIELDS[k][0]] || '—'} → ${changes[k]}`).join(' | ');

/** Lưu yêu cầu của sinh viên đã duyệt. Không khác gì hồ sơ thì xóa yêu cầu đang có (nếu có). Trả về dòng users mới, null nếu hồ sơ vừa đổi trạng thái. */
const saveRequest = async (user, next) => {
  const changes = diffProfile(user, next);
  const request = changes ? { status: 'pending', at: new Date().toISOString(), changes } : null;
  const { rows } = await pool.query(
    `UPDATE users SET profile_request = $1::jsonb
     WHERE id = $2 AND role = 'student' AND is_verified = TRUE AND verification_status = 'approved' RETURNING *`,
    [request && JSON.stringify(request), user.id]
  );
  return rows[0] || null;
};

const fail = (status, message) => Object.assign(new Error(message), { status });

/**
 * Admin duyệt hoặc từ chối. `at` là mốc của yêu cầu admin đang nhìn thấy: sinh viên vừa gửi lại thì báo để xem lại,
 * không duyệt nhầm nội dung chưa đọc. Khóa dòng nên bấm hai lần hay hai admin cùng bấm chỉ có một lần được tính.
 */
const decideRequest = async (id, action, at) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`SELECT * FROM users WHERE id = $1 AND role = 'student' FOR UPDATE`, [id]);
    const user = rows[0];
    if (!user) throw fail(404, 'Không tìm thấy sinh viên!');
    const request = user.profile_request;
    if (!isApproved(user) || request?.status !== 'pending') throw fail(409, 'Yêu cầu này đã được xử lý!');
    if (request.at !== at) throw fail(409, 'Sinh viên vừa gửi lại yêu cầu, vui lòng xem lại nội dung mới!');

    const summary = describeChanges(user, request.changes);
    if (action === 'reject') {
      await client.query(`UPDATE users SET profile_request = $1::jsonb WHERE id = $2`, [JSON.stringify({ ...request, status: 'rejected' }), id]);
    } else {
      const c = request.changes;
      // Kiểm tra lại lúc duyệt: MSSV có thể đã được cấp cho người khác trong lúc chờ
      if (c.studentCode) {
        const taken = await client.query(`SELECT name FROM users WHERE UPPER(TRIM(student_code)) = $1 AND id <> $2 LIMIT 1`, [c.studentCode, id]);
        if (taken.rows[0]) throw fail(409, `MSSV ${c.studentCode} đang là của sinh viên ${taken.rows[0].name}, chưa duyệt được!`);
      }
      await client.query(
        `UPDATE users SET name = COALESCE($1, name), student_code = COALESCE($2, student_code), class_name = COALESCE($3, class_name),
                faculty = COALESCE($4, faculty), cohort = COALESCE($5, cohort), profile_request = NULL WHERE id = $6`,
        [...KEYS.map((k) => c[k] || null), id]
      );
    }
    await client.query('COMMIT');
    return { name: user.name, summary, studentCode: (action === 'approve' && request.changes.studentCode) || user.student_code };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') throw fail(409, 'MSSV này đang là của sinh viên khác, chưa duyệt được!');
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { isApproved, diffProfile, saveRequest, decideRequest };
