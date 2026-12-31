// sockets/chat.socket.js
const pool = require('../config/db');
const { verifyToken, ADMIN_ROLES } = require('../middlewares/auth');

const MAX_CONTENT_LENGTH = 4000;
const MAX_IMAGE_LENGTH = 3 * 1024 * 1024;
const SEND_WINDOW_MS = 60 * 1000;
const SEND_MAX_PER_WINDOW = 20;

// Tra id người dùng MỤC TIÊU (chỉ dùng cho thao tác của quản trị viên đã được kiểm tra quyền)
const resolveTargetUserId = async (rawId) => {
  if (!rawId || rawId === 'guest_user') return null;
  const cleanId = String(rawId).trim();
  if (/^\d+$/.test(cleanId)) return parseInt(cleanId, 10);
  const uRes = await pool.query(
    `SELECT id FROM users
     WHERE zalo_id = $1 OR student_code = $1 OR LOWER(email) = LOWER($1)
     ORDER BY id DESC LIMIT 1`,
    [cleanId]
  ).catch(() => ({ rows: [] }));
  return uRes.rows[0]?.id || null;
};

// Lấy id người dùng đã xác thực của socket (từ JWT trong handshake)
const getSocketUserId = (socket) => {
  const id = Number(socket.data?.user?.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// [CHAT-PRIV1] Phòng nội bộ do server xếp (phòng client tự chọn luôn có tiền tố "chat:" nên không vào được phòng này)
// [MT-A3] Phòng tách theo trường; mã trường do server tra từ tài khoản
const membersRoom = (schoolId) => `sys:members:${schoolId}`;
const adminsRoom = (schoolId) => `sys:admins:${schoolId}`;
const chatRoom = (schoolId, category) => `chat:${schoolId}:${category}`;
const userRoom = (id) => `sys:user:${id}`;
const ANONYMOUS_NAME = 'Sinh viên ẩn danh';

// Bản tin gửi cho sinh viên: tin ẩn danh bỏ mọi trường truy ngược được người gửi.
// isMine để app nhận ra tin của chính mình khi không còn user_id.
const toPublicMessage = (msg, viewerId = null) => {
  const isMine = viewerId !== null && Number(msg.user_id) === Number(viewerId);
  if (!msg.is_anonymous) return { ...msg, isMine };
  const { client_user_id, warning_count, is_currently_locked, ...rest } = msg;
  return { ...rest, user_id: null, user_name: ANONYMOUS_NAME, student_code: null, class_name: null, avatar: '', isMine };
};

// Phát tin mới: chỉ tới người đã đăng nhập; tác giả nhận bản isMine, quản trị viên nhận bản đầy đủ
const broadcastMessage = async (io, msg) => {
  const schoolId = await pool.currentSchoolId();
  if (!schoolId) return;
  io.to(membersRoom(schoolId)).except(userRoom(msg.user_id)).emit('receive_message', toPublicMessage(msg));
  io.to(userRoom(msg.user_id)).emit('receive_message', toPublicMessage(msg, msg.user_id));
  io.to(adminsRoom(schoolId)).emit('admin_new_message', msg);
};

// [MT-A3] Sự kiện chung của chat (thu hồi, xóa tin): chỉ người cùng trường
const notifyMembers = async (io, event, data) => {
  const schoolId = await pool.currentSchoolId();
  if (schoolId) io.to(membersRoom(schoolId)).emit(event, data);
};

// [CHAT-PRIV3] Trạng thái duyệt hồ sơ: chỉ tới chính sinh viên đó; quản trị viên cùng trường được báo tải lại danh sách
// (trước đây phát cho mọi máy đang kết nối, có khi kèm MSSV)
const notifyProfile = async (io, userId, data) => {
  const schoolId = await pool.currentSchoolId();
  if (!schoolId) return;
  io.to(userRoom(userId)).emit(`user_verify_status_${userId}`, data);
  io.to(adminsRoom(schoolId)).emit('student_profile_updated');
};

// [HS1] Sinh viên gửi hoặc hủy yêu cầu sửa hồ sơ: chỉ trang quản trị của trường cần tải lại
const notifyAdmins = async (io) => {
  const schoolId = await pool.currentSchoolId();
  if (io && schoolId) io.to(adminsRoom(schoolId)).emit('student_profile_updated');
};

// [DS1] Duyệt một lượt từ danh sách: báo từng sinh viên, trang quản trị chỉ tải lại một lần
const notifyApproved = async (io, students) => {
  const schoolId = await pool.currentSchoolId();
  if (!io || !schoolId) return;
  students.forEach((s) => io.to(userRoom(s.id)).emit(`user_verify_status_${s.id}`, { status: 'approved', isVerified: true, studentCode: s.studentCode || undefined }));
  io.to(adminsRoom(schoolId)).emit('student_profile_updated');
};

// [NGHI1] Tin báo nghỉ / học bù: chỉ tới đúng các sinh viên của buổi học (phòng riêng của từng tài khoản)
const notifyStudents = (io, userIds, data) => {
  if (io && userIds.length) io.to(userIds.map(userRoom)).emit('student_notice', data);
};

// [CHAT-PRIV2] Cảnh cáo / khóa / mở khóa chỉ gửi tới đúng người bị xử lý (trước đây phát cho mọi máy đang kết nối).
// App so userId với MSSV của mình nên gửi MSSV nếu có, thiếu thì gửi id.
const notifyPenalty = async (io, targetId, events, payload) => {
  const { rows } = await pool.query('SELECT student_code FROM users WHERE id = $1', [targetId]).catch(() => ({ rows: [] }));
  if (!rows[0]) return; // không có, hoặc thuộc trường khác
  const data = { ...payload, userId: String(rows[0].student_code || targetId).trim() };
  events.forEach((event) => io.to(userRoom(targetId)).emit(event, data));
};

module.exports = (io) => {
  // [Bảo mật] Xác thực JWT khi kết nối: client gửi { auth: { token } }.
  // Kết nối không có token vẫn được giữ nhưng không vào phòng nào nên không nhận sự kiện.
  io.use(async (socket, next) => {
    const token = socket.handshake?.auth?.token;
    if (token) {
      const decoded = verifyToken(token);
      try {
        const schoolId = decoded ? await pool.schoolOfUser(decoded.id) : 0;
        if (schoolId) {
          socket.data.user = decoded;
          socket.data.schoolId = schoolId;
        }
      } catch (err) {
        console.error('Lỗi tra trường khi kết nối socket:', err.message);
        return socket.conn.close(); // CSDL tạm lỗi: ngắt để app tự kết nối lại
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    let sendCount = 0;
    let sendWindowStart = Date.now();
    const connectedUserId = getSocketUserId(socket);
    const { schoolId } = socket.data;
    // Mọi xử lý sự kiện chạy trong phạm vi trường của người gửi
    const on = (event, handler) => socket.on(event, (...args) => pool.runAsUser(connectedUserId, () => handler(...args)));
    if (connectedUserId) {
      socket.join([membersRoom(schoolId), userRoom(connectedUserId)]);
      if (ADMIN_ROLES.includes(socket.data.user.role)) socket.join(adminsRoom(schoolId));
    }
    // 1. Tham gia phòng
    on('join_room', async (payload) => {
      if (!connectedUserId) return;
      const category = String(typeof payload === 'string' ? payload : (payload?.category || 'all'));
      socket.join([chatRoom(schoolId, category), chatRoom(schoolId, 'all')]);

      const userId = getSocketUserId(socket);

      if (userId) {
        try {
          const numericUserId = userId;
          if (numericUserId) {
            const checkRes = await pool.query(
              `SELECT id, is_locked, lock_until, lock_reason, warning_reason, warning_count 
               FROM users WHERE id = $1`,
              [numericUserId]
            );

            if (checkRes.rows.length > 0) {
              const u = checkRes.rows[0];
              
              if (u.warning_reason && u.warning_count > 0) {
                socket.emit('admin_warning_received', {
                  userId: String(userId),
                  warningCount: u.warning_count,
                  reason: u.warning_reason,
                  warnedBy: 'Ban Quản Trị'
                });
              }

              // CHỈ XỬ LÝ NẾU ĐANG BỊ KHÓA
              if (u.is_locked) {
                if (u.lock_until && new Date() > new Date(u.lock_until)) {
                  // Đã hết hạn khóa -> Gỡ khóa & Thông báo CÓ CHỦ ĐÍCH
                  await pool.query(
                    `UPDATE users SET is_locked = FALSE, lock_until = NULL, lock_reason = NULL WHERE id = $1`,
                    [u.id]
                  );
                  socket.emit('user_unlocked', { userId: String(userId), isLocked: false, showToast: true });
                } else {
                  // Vẫn đang trong thời gian bị khóa
                  socket.emit('user_locked', {
                    userId: String(userId),
                    isLocked: true,
                    lockUntil: u.lock_until,
                    reason: u.lock_reason || 'Tài khoản đang bị tạm khóa quyền nhắn tin',
                    durationText: u.lock_until ? new Date(u.lock_until).toLocaleString('vi-VN') : 'Vĩnh viễn',
                  });
                }
              }
              // KHÔNG GỬI user_unlocked CHO NGƯỜI DÙNG BÌNH THƯỜNG Ở ĐÂY NỮA
            }
          }
        } catch (e) {
          console.error("Lỗi kiểm tra join_room:", e.message);
        }
      }
    });

    // 2. Sự kiện Admin gửi cảnh báo qua Socket
    on('admin_warn_user', async ({ targetUserId, reason, adminName } = {}) => {
      try {
        const actorId = getSocketUserId(socket);
        if (!actorId) return;
        const actorRes = await pool.query(
          `SELECT role, COALESCE(is_active, true) AS is_active FROM users WHERE id = $1`,
          [actorId]
        );
        const actor = actorRes.rows[0];
        if (!actor || !actor.is_active || !ADMIN_ROLES.includes(actor.role)) return;

        const numericUserId = await resolveTargetUserId(targetUserId);
        if (!numericUserId) return;
        await pool.query(
          `UPDATE users 
           SET warning_reason = $1, last_warning_reason = $1, warning_count = COALESCE(warning_count, 0) + 1 
           WHERE id = $2`,
          [reason, numericUserId]
        ).catch(() => {});

        await notifyPenalty(io, numericUserId, ['admin_warning_received'], {
          reason: reason || 'Vi phạm nội quy thảo luận cộng đồng',
          warnedBy: adminName || 'Ban Quản Trị',
          timestamp: new Date().toISOString()
        });
      } catch (err) {
        console.error("Lỗi socket admin_warn_user:", err.message);
      }
    });

    on('leave_room', (payload) => {
      const category = String(typeof payload === 'string' ? payload : (payload?.category || 'all'));
      if (!connectedUserId) return;
      socket.leave(chatRoom(schoolId, category));
    });

    // 3. Nhận và phát tin nhắn
    on('send_message', async (data) => {
      const { category = 'all', userId, userName, avatar, content, imageUrl, replyTo, isAnonymous } = data || {};
      if ((!content || !String(content).trim()) && !imageUrl) return;
      if (content && String(content).length > MAX_CONTENT_LENGTH) return;
      if (imageUrl && (typeof imageUrl !== 'string' || imageUrl.length > MAX_IMAGE_LENGTH)) return;

      // [Bảo mật] Bắt buộc đăng nhập; người gửi lấy từ JWT, không tự tạo user mới từ userId tùy ý
      const numericUserId = getSocketUserId(socket);
      if (!numericUserId) {
        return socket.emit('auth_required', { message: 'Vui lòng đăng nhập để gửi tin nhắn!' });
      }

      // Chống spam
      const now = Date.now();
      if (now - sendWindowStart > SEND_WINDOW_MS) {
        sendWindowStart = now;
        sendCount = 0;
      }
      sendCount += 1;
      if (sendCount > SEND_MAX_PER_WINDOW) {
        return socket.emit('rate_limited', { message: 'Bạn gửi tin nhắn quá nhanh, vui lòng chậm lại!' });
      }

      try {

        const checkRes = await pool.query(
          `SELECT id, is_locked, lock_until, lock_reason, student_code, class_name, warning_count FROM users WHERE id = $1`,
          [numericUserId]
        );

        const uInfo = checkRes.rows[0] || {};
        if (uInfo.is_locked) {
          if (uInfo.lock_until && new Date() > new Date(uInfo.lock_until)) {
            await pool.query(`UPDATE users SET is_locked = FALSE, lock_until = NULL, lock_reason = NULL WHERE id = $1`, [uInfo.id]);
            // Gửi mở khóa (kèm showToast: true vì mới được gỡ)
            socket.emit('user_unlocked', { userId: String(userId), isLocked: false, showToast: true });
          } else {
            return socket.emit('user_locked', {
              userId: String(userId),
              isLocked: true,
              lockUntil: uInfo.lock_until,
              reason: uInfo.lock_reason || 'Tài khoản của bạn đang bị khóa quyền nhắn tin!',
              durationText: uInfo.lock_until ? new Date(uInfo.lock_until).toLocaleString('vi-VN') : 'Vĩnh viễn',
            });
          }
        }

        const displayName = isAnonymous ? ANONYMOUS_NAME : (userName || 'Sinh viên');
        const targetCategory = category || 'all';
        const replyJson = replyTo ? (typeof replyTo === 'string' ? replyTo : JSON.stringify(replyTo)) : null;

        const insertQuery = `
          INSERT INTO community_messages (category, user_id, content, image_url, reply_to, is_anonymous, is_ai, is_recalled)
          VALUES ($1, $2, $3, $4, $5, $6, FALSE, FALSE)
          RETURNING id, category, user_id, content, image_url, is_ai, is_anonymous,
                    reply_to AS "replyTo", is_recalled, created_at,
                    TO_CHAR(created_at, 'HH24:MI') as time,
                    TO_CHAR(created_at, 'YYYY-MM-DD') as date,
                    TO_CHAR(created_at, 'DD/MM/YYYY HH24:MI:SS') as "createdAt";
        `;
        const res = await pool.query(insertQuery, [
          targetCategory, numericUserId, String(content || '').trim(), imageUrl || null, replyJson, Boolean(isAnonymous)
        ]);

        const savedMsg = {
          ...res.rows[0],
          user_id: numericUserId,
          client_user_id: userId,
          user_name: displayName,
          student_code: uInfo.student_code || null,
          class_name: uInfo.class_name || null,
          warning_count: uInfo.warning_count || 0,
          is_currently_locked: false,
          avatar: isAnonymous ? '' : (avatar || '')
        };

        await broadcastMessage(io, savedMsg);
      } catch (err) {
        console.error('❌ Lỗi socket send_message:', err);
      }
    });

    // 4. Soạn tin
    // [CHAT-PRIV1] Chỉ gửi mã kết nối tạm: MSSV kèm biệt danh ở đây từng làm lộ người đang nhắn ẩn danh
    const relayTyping = (event) => ({ category } = {}) => {
      if (!connectedUserId) return;
      const room = String(category || 'all');
      socket.to([...new Set([room, 'all'])].map((r) => chatRoom(schoolId, r))).emit(event, { userId: socket.id, category: room });
    };
    on('typing', relayTyping('user_typing'));
    on('stop_typing', relayTyping('user_stop_typing'));

    // 5. Thu hồi tin nhắn
    on('recall_message', async ({ messageId } = {}) => {
      try {
        const numericUserId = getSocketUserId(socket);
        if (!numericUserId) return;
        const checkRes = await pool.query(
          `SELECT id, user_id, created_at FROM community_messages WHERE id = $1`,
          [Number(messageId)]
        );
        if (checkRes.rows.length === 0) return;
        const msg = checkRes.rows[0];

        if (msg.user_id === numericUserId) {
          const diffMinutes = (Date.now() - new Date(msg.created_at).getTime()) / (1000 * 60);
          if (diffMinutes <= 60) {
            await pool.query(
              `UPDATE community_messages 
               SET content = 'Tin nhắn đã được thu hồi', image_url = NULL, is_recalled = TRUE 
               WHERE id = $1`,
              [Number(messageId)]
            );
            await notifyMembers(io, 'message_recalled', { messageId: Number(messageId) });
          }
        }
      } catch (e) {
        console.error("Lỗi socket recall_message:", e.message);
      }
    });
  });
};

module.exports.toPublicMessage = toPublicMessage;
module.exports.broadcastMessage = broadcastMessage;
module.exports.notifyPenalty = notifyPenalty;
module.exports.notifyMembers = notifyMembers;
module.exports.notifyProfile = notifyProfile;
module.exports.notifyApproved = notifyApproved;
module.exports.notifyAdmins = notifyAdmins;
module.exports.notifyStudents = notifyStudents;
