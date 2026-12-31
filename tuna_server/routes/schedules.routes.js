// routes/schedules.routes.js
const express = require('express');
const router = express.Router();
const { CLASS_SESSIONS_SQL, buildFacts, sameSubject, ownScheduleFilter, studentsOfSession, splitCohorts, isAllCohorts, cohortKey, resolveClassInfo } = require('../rules/facts'); // [RB-4] [SC4] [KH2]
const { run: runRules } = require('../rules/engine');
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { requireAdmin, requireUser, getAuthUserId } = require('../middlewares/auth');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimit');
const { cleanText, isValidDate } = require('../utils/validate');
const { TODAY_VN } = require('../config/streak');
const { logAdmin } = require('../utils/audit');
const { describeSlot, saveNotices, sendNotices } = require('../utils/classNotices'); // [NGHI1]
const { MAX_SHARED, classKey, splitClasses, planForClass, describeClasses, attachClasses, applyToSiblings, scopeParams, countScope, clearScope } = require('../utils/sharedClasses'); // [LC1]

// Giới hạn quét OCR bằng Gemini (tốn chi phí)
const ocrLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 10, keyFn: byUserOrIp, message: 'Bạn quét ảnh quá nhiều lần, vui lòng thử lại sau ít phút!' });
const MAX_OCR_IMAGES = 6;
const MAX_BULK_SCHEDULES = 200;
const { generateContentWithFallback } = require('../utils/gemini');
const multer = require('multer');
const xlsx = require('xlsx');

// [R2] Giới hạn 10MB và chỉ nhận file Excel
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(xlsx|xls)$/i.test(file.originalname || '');
    cb(ok ? null : new Error('Chỉ chấp nhận file Excel (.xlsx, .xls)!'), ok);
  },
});
const WRR_SERVICE_URL = process.env.WRR_SERVICE_URL || 'https://tuna-wrr-service.onrender.com';

// [Bảo mật] Định danh người dùng CHỈ lấy từ JWT (không tin x-user-id / userId / email do client gửi)
const resolveUserId = async (req) => getAuthUserId(req);

// Helper: Chuẩn hóa ngày tháng địa phương YYYY-MM-DD (chống lỗi timezone UTC trên server)
const formatLocalDate = (d = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper: Chuẩn hóa ngày từ Excel
const parseExcelDate = (val) => {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    return formatLocalDate(val);
  }
  if (typeof val === 'number') {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    return formatLocalDate(date);
  }
  const str = String(val).trim();
  if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}$/.test(str)) {
    const [d, m, y] = str.split(/[\/\-]/);
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(str)) {
    const [y, m, d] = str.split(/[\/\-]/);
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return formatLocalDate(parsed);
  }
  return null;
};

// Helper: Tính chỉ số học kỳ từ chữ (VD: "Học kỳ 1 (2025-2026)" -> 1 + số kỳ của các năm trước)
const parseSemesterFromText = (text, baseYear = 2025, spy = 3) => {
  if (!text) return null;
  const str = String(text).trim();
  const mYear = str.match(/(\d{4})-\d{4}/);
  const mSem = str.match(/(?:Học kỳ|Kỳ|HK)\s*(\d+)/i);
  if (!mSem) return null;
  const sem = parseInt(mSem[1], 10);
  if (!mYear) return sem;
  return Math.max(0, parseInt(mYear[1], 10) - baseYear) * spy + sem;
};

// Helper: Chuẩn hóa schedule_type tương thích với CHECK constraint của DB
const normalizeScheduleType = (type) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('exam') || t.includes('thi')) return 'exam';
  if (t.includes('practice') || t.includes('thực hành') || t.includes('lab')) return 'practice';
  if (t.includes('custom') || t.includes('cá nhân')) return 'custom';
  return 'study';
};

// [TKB-TRUNG1] Hai buổi là một khi cùng môn, cùng ngày, chồng tiết và cùng loại (học / thi). AI đọc cùng một ảnh hai lần
// có thể khác hoa thường hoặc lệch một tiết, nên không so y nguyên. Ca sáng và ca chiều không chồng tiết: vẫn là hai buổi.
const NO_TEACHER = 'Giảng viên bộ môn';
const lessonOf = (s) => {
  const start = Number(s.startPeriod) || 1;
  const end = Number(s.endPeriod) || start + 2;
  return {
    title: s.title,
    date: (s.specificDate && (parseExcelDate(s.specificDate) || s.specificDate)) || `thứ ${s.dayOfWeek || ''}`,
    from: Math.min(start, end),
    to: Math.max(start, end),
    exam: normalizeScheduleType(s.scheduleType) === 'exam',
  };
};
const sameLesson = (a, b) => {
  const x = lessonOf(a), y = lessonOf(b);
  return x.date === y.date && x.from <= y.to && y.from <= x.to && x.exam === y.exam && sameSubject(a.title, b.title);
};
const readRoom = (s) => String(s.room || '').trim();
const readTeacher = (s) => {
  const t = String(s.teacherName || '').trim();
  return t === NO_TEACHER ? '' : t;
};
// Gộp các buổi trùng trong một danh sách, giữ bản đầu; bản đầu thiếu phòng hay giảng viên thì lấy của bản sau
const mergeSameLessons = (list) => {
  const out = [];
  for (const s of list) {
    const seen = out.find((x) => sameLesson(x, s));
    if (!seen) { out.push({ ...s }); continue; }
    if (!readRoom(seen) && readRoom(s)) seen.room = s.room;
    if (!readTeacher(seen) && readTeacher(s)) seen.teacherName = s.teacherName;
  }
  return out;
};

// Helper: Kiểm tra tính hợp lệ của Ngành và Khóa từ bảng faculty_majors
const validateMajorAndCohort = async (majorName, cohort) => {
  if (!majorName || !cohort) {
    return { valid: false, message: 'Vui lòng chọn đầy đủ Ngành đào tạo và Khóa tuyển sinh!' };
  }

  const majorRes = await pool.query(
    `SELECT major_code, major_name, applied_cohort, semesters_per_year 
     FROM faculty_majors 
     WHERE major_name ILIKE $1 AND is_active = TRUE 
     LIMIT 1`,
    [majorName.trim()]
  );

  if (majorRes.rows.length === 0) {
    return { 
      valid: false, 
      message: `Ngành "${majorName}" chưa được khởi tạo hoặc đang bị khóa bên Quản Lý Ngành!` 
    };
  }

  const major = majorRes.rows[0];
  // [KH2] Ngành có thể áp dụng cho nhiều khóa ("K22, K23"): khớp khi trùng một khóa bất kỳ (nguyên văn hoặc 2 chữ số)
  const inputCohort = cohort.trim().toUpperCase();
  const numInput = cohortKey(inputCohort);
  const isMatched = isAllCohorts(major.applied_cohort) ||
    splitCohorts(major.applied_cohort).some((c) => c.toUpperCase() === inputCohort || (numInput.length === 2 && cohortKey(c) === numInput));

  if (!isMatched) {
    return { 
      valid: false, 
      message: `Ngành "${major.major_name}" trong hệ thống hiện chỉ áp dụng cho "${major.applied_cohort}". Khóa "${cohort}" chưa được thiết lập!` 
    };
  }

  return { valid: true, major };
};

// =============================================================================
// 1. QUÉT ẢNH THỜI KHÓA BIỂU BẰNG GEMINI VISION (HỖ TRỢ ĐA ẢNH ĐỘC LẬP - BÓC TÁCH TOÀN BỘ CÁC MÔN)
// =============================================================================
router.post('/ocr-parse', requireUser, ocrLimiter, async (req, res) => {
  const { imageBase64, images } = req.body;
  const rawList = Array.isArray(images) && images.length > 0 ? images : (imageBase64 ? [imageBase64] : []);

  const validImages = rawList.filter(Boolean);
  if (validImages.length === 0) {
    return res.status(400).json({ success: false, message: 'Vui lòng cung cấp ít nhất một hình ảnh thời khóa biểu!' });
  }
  if (validImages.length > MAX_OCR_IMAGES) {
    return res.status(400).json({ success: false, message: `Chỉ hỗ trợ tối đa ${MAX_OCR_IMAGES} ảnh mỗi lần quét!` });
  }

  try {
    const promptSingleImage = `Bạn là chuyên gia phân tích dữ liệu học tập từ ảnh chụp màn hình thời khóa biểu trường đại học.
Nhiệm vụ: Hãy quan sát kỹ toàn bộ ảnh và trích xuất TẤT CẢ các tiết học/môn học có trong ảnh thành một mảng JSON.

HƯỚNG DẪN BÓC TÁCH:
- title: Tên môn học chính xác (Nằm ngay dưới dòng "Lịch học" hoặc "Lịch thi").
- startPeriod: Tiết bắt đầu (số nguyên từ 1 đến 13).
- endPeriod: Tiết kết thúc (số nguyên từ 1 đến 13).
- room: Phòng học (VD: "Phòng máy 4", "C401", "Phòng máy 3", "C305", "C202").
- teacherName: Tên giảng viên nếu có (VD: "Võ Thanh Vinh", "Nguyễn Đình Tứ", "Nguyễn Thị Hồng Hạnh"). Nếu không có thì ghi "Giảng viên bộ môn".
- specificDate: Đọc khối tiêu đề ngày màu xanh phía trên thẻ môn (VD: "Th 3, 03/11", "Th 4, 04/11", "Th 5, 05/11", "Th 6, 06/11", "Th 4, 11/11", "Th 5, 12/11") kết hợp với Năm (2026) hiển thị ở góc trên cùng bên trái để chuyển thành định dạng YYYY-MM-DD (Ví dụ: "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-11", "2026-11-12").
- dayOfWeek: Thứ 2 là 2, Thứ 3 là 3, ..., Thứ 7 là 7, Chủ nhật là 8.
- scheduleType: "study" (học lý thuyết/thực hành), "exam" (nếu là lịch thi), hoặc "online" (nếu ghi học trực tuyến).

QUY TẮC BẮT BUỘC:
- Nếu cùng một môn học nhưng diễn ra vào 2 ngày khác nhau, hoặc 2 ca khác nhau trong cùng một ngày (ví dụ ca sáng và ca chiều), thì BẮT BUỘC ghi nhận là các phần tử riêng biệt trong mảng kết quả, KHÔNG ĐƯỢC BỎ QUA.

YÊU CẦU: Trả về DUY NHẤT một chuỗi JSON hợp lệ không bọc trong markdown code block:
[
  {
    "title": "Tên môn",
    "dayOfWeek": 3,
    "specificDate": "2026-11-03",
    "startPeriod": 4,
    "endPeriod": 4,
    "room": "C202",
    "teacherName": "Giảng viên",
    "scheduleType": "study"
  }
]`;

    let allExtracted = [];

    // Quét độc lập từng bức ảnh qua Gemini Vision để đảm bảo không bị quá tải payload hoặc sót môn
    for (let i = 0; i < validImages.length; i++) {
      const b64 = validImages[i];
      const matches = b64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      const mimeType = matches ? matches[1] : 'image/jpeg';
      const base64Data = matches ? matches[2] : b64;

      const imagePart = {
        inlineData: {
          data: base64Data,
          mimeType: mimeType,
        },
      };

      try {
        const textOutput = await generateContentWithFallback([promptSingleImage, imagePart], {
          responseMimeType: 'application/json',
          temperature: 0.1,
        });

        const cleanJson = textOutput.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleanJson || '[]');
        if (Array.isArray(parsed)) {
          allExtracted.push(...parsed);
        } else if (parsed && Array.isArray(parsed.schedules)) {
          allExtracted.push(...parsed.schedules);
        }
      } catch (subErr) {
        console.warn(`Lỗi bóc tách ảnh thứ ${i + 1}:`, subErr.message);
      }
    }

    // [TKB-TRUNG1] Hai ảnh chụp chồng lên nhau: gộp buổi trùng
    const finalSchedules = mergeSameLessons(allExtracted.filter((item) => item && item.title));

    res.json({
      success: true,
      totalScanned: finalSchedules.length,
      data: finalSchedules,
      message: `Đã bóc tách thành công ${finalSchedules.length} buổi học từ ${validImages.length} ảnh thời khóa biểu!`,
    });
  } catch (error) {
    console.error("Lỗi OCR nhiều ảnh:", error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error, 'Không thể phân tích ảnh, vui lòng thử lại!') });
  }
});

// =============================================================================
// 2. LƯU HÀNG LOẠT TIẾT HỌC VÀO CSDL SAU KHI QUÉT ẢNH OCR
// =============================================================================
router.post('/bulk-import', requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  const { schedules } = req.body;

  if (!Array.isArray(schedules) || schedules.length === 0) {
    return res.status(400).json({ success: false, message: 'Danh sách môn học rỗng!' });
  }
  if (schedules.length > MAX_BULK_SCHEDULES) {
    return res.status(400).json({ success: false, message: `Tối đa ${MAX_BULK_SCHEDULES} tiết học mỗi lần nhập!` });
  }

  // Bọc toàn bộ trong transaction: lỗi giữa chừng sẽ không để lại dữ liệu nửa vời
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // [TKB-TRUNG1] Khóa theo sinh viên: bấm lưu hai lần cùng lúc thì lần sau chờ lần trước rồi mới so trùng
    await client.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);

    const incoming = mergeSameLessons(schedules.map((s) => ({
      ...s,
      title: s.title?.trim() || 'Học phần',
      specificDate: s.specificDate ? (parseExcelDate(s.specificDate) || s.specificDate) : formatLocalDate(),
    })));
    const { rows: saved } = await client.query(
      `SELECT id, title, TO_CHAR(specific_date, 'YYYY-MM-DD') AS "specificDate", start_period AS "startPeriod", end_period AS "endPeriod",
              schedule_type AS "scheduleType", room, teacher_name AS "teacherName"
       FROM schedules
       WHERE user_id = $1 AND schedule_scope = 'personal' AND specific_date = ANY($2::date[])`,
      [userId, [...new Set(incoming.map((s) => s.specificDate))]]
    );

    let added = 0, updated = 0, skipped = 0;
    for (const s of incoming) {
      const twins = saved.filter((x) => sameLesson(x, s));
      if (twins.length) {
        // Buổi đã có: chỉ cập nhật phòng, giảng viên khi ảnh đọc được và khác bản đang lưu
        const room = readRoom(s), teacher = readTeacher(s);
        const stale = twins.filter((x) => (room && room !== x.room) || (teacher && teacher !== x.teacherName));
        if (stale.length) {
          await client.query(
            `UPDATE schedules SET room = COALESCE(NULLIF($2::text, ''), room), teacher_name = COALESCE(NULLIF($3::text, ''), teacher_name)
             WHERE id = ANY($1::int[])`,
            [stale.map((x) => x.id), room, teacher]
          );
          updated += 1;
        } else {
          skipped += 1;
        }
        continue;
      }

      const startP = Number(s.startPeriod) || 1;
      const endP = Number(s.endPeriod) || (startP + 2);
      await client.query(
        `INSERT INTO schedules 
          (schedule_scope, user_id, title, specific_date, day_of_week, 
           start_period, end_period, time_slot, room, teacher_name, schedule_type)
         VALUES ('personal', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          userId,
          s.title,
          s.specificDate,
          Number(s.dayOfWeek) || 2,
          startP,
          endP,
          s.timeSlot || `Tiết ${startP} - ${endP}`,
          readRoom(s) || 'C201',
          readTeacher(s) || NO_TEACHER,
          normalizeScheduleType(s.scheduleType),
        ]
      );
      added += 1;
    }

    await client.query('COMMIT');
    const parts = [
      added && `đã thêm ${added} buổi`,
      updated && `cập nhật phòng, giảng viên ${updated} buổi`,
      skipped && `bỏ qua ${skipped} buổi đã có`,
    ].filter(Boolean).join(', ');
    res.json({
      success: true,
      added,
      updated,
      skipped,
      message: added || updated
        ? `${parts[0].toUpperCase()}${parts.slice(1)}.`
        : 'Các buổi này đã có trong thời khóa biểu, không thêm lại.',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error("Lỗi bulk-import:", err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  } finally {
    client.release();
  }
});

// =============================================================================
// 3. LẤY DANH MỤC NGÀNH VÀ KHÓA CHUẨN TỪ FACULTY_MAJORS (Admin)
// =============================================================================
router.get('/admin/meta-options', requireAdmin, async (req, res) => {
  try {
    const [majorsRes, classesRes, cohortsRes] = await Promise.all([
      pool.query(`
        SELECT major_code AS "majorCode", major_name AS "majorName", 
               applied_cohort AS "appliedCohort", COALESCE(semesters_per_year, 3) AS "semestersPerYear"
        FROM faculty_majors 
        WHERE is_active = TRUE
        ORDER BY id ASC
      `),
      // [SC6] kèm ngành + khóa của từng lớp để ô Lớp chỉ hiện lớp thuộc ngành/khóa đang chọn
      pool.query(`
        SELECT DISTINCT class_name AS "className", major_name AS "major",
               RIGHT(regexp_replace(COALESCE(cohort, ''), '[^0-9]', '', 'g'), 2) AS "cohortKey"
        FROM curriculum_plans 
        WHERE class_name IS NOT NULL AND class_name <> ''
        ORDER BY "className" ASC
      `),
      pool.query(`SELECT cohort_code AS "code", admission_year AS "year" FROM academic_cohorts WHERE is_active = TRUE ORDER BY admission_year ASC`)
    ]);

    // [SC5] Năm nhập học theo khóa (K23 -> 2023) để trang Admin tự mở đúng năm/kỳ đang học
    const cohortYears = {};
    cohortsRes.rows.forEach((c) => { if (cohortKey(c.code)) cohortYears[cohortKey(c.code)] = Number(c.year) || null; });
    const activeCohortCodes = cohortsRes.rows.map((c) => c.code);

    const majorMap = {};
    const allCohorts = new Set();

    majorsRes.rows.forEach(r => {
      const mName = r.majorName.trim();
      if (!majorMap[mName]) {
        majorMap[mName] = {
          code: r.majorCode,
          semestersPerYear: r.semestersPerYear,
          cohorts: []
        };
      }
      // [SC5] "K23, K24" là 2 khóa (tách như KH2); ALL = mọi khóa đang mở trong Quản lý khóa
      const list = isAllCohorts(r.appliedCohort) ? activeCohortCodes : splitCohorts(r.appliedCohort);
      list.forEach((c) => {
        if (!majorMap[mName].cohorts.includes(c)) majorMap[mName].cohorts.push(c);
        allCohorts.add(c);
      });
    });

    res.json({
      success: true,
      data: {
        majors: majorsRes.rows,
        majorMap,
        cohortYears,
        cohorts: Array.from(allCohorts),
        classes: [...new Set(classesRes.rows.map(r => r.className).filter(Boolean))],
        classInfo: classesRes.rows.filter((r) => r.className)
      }
    });
  } catch (err) {
    console.error("Lỗi lấy meta options:", err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// 4. LẤY LỊCH HỌC CHO PHÍA SINH VIÊN (KẾT HỢP CẢ LỊCH CHÍNH KHÓA & LỊCH CÁ NHÂN)
// =============================================================================
router.get('/student-schedule', requireUser, async (req, res) => {
  const { month, year } = req.query;
  // [Bảo mật] Chỉ xem được lịch của chính mình (định danh từ JWT)
  const currentIdentity = String(getAuthUserId(req) || '');

  try {
    if (!currentIdentity || currentIdentity === 'guest_user') {
      return res.json({
        success: true,
        data: [],
        isPending: true,
        verificationStatus: 'pending',
        message: 'Vui lòng hoàn tất xác thực email để truy cập thời khóa biểu!',
      });
    }

    const userRes = await pool.query(
      `SELECT id, zalo_id, faculty, class_name, student_code, email,
              COALESCE(is_verified, false) AS "isVerified",
              COALESCE(verification_status, 'pending') AS "verificationStatus"
       FROM users 
       WHERE id::TEXT = $1 
       LIMIT 1`,
      [currentIdentity]
    );

    if (userRes.rows.length === 0) {
      return res.json({
        success: true,
        data: [],
        isPending: true,
        verificationStatus: 'pending',
        message: 'Hồ sơ của bạn đang chờ hệ thống phê duyệt để xem thời khóa biểu chính thức.',
      });
    }

    const user = userRes.rows[0];

    // [LCN1] Chưa duyệt chỉ mất quyền xem lịch TRƯỜNG: ownScheduleFilter tự bỏ phần đó, lịch tự thêm hay tự quét vẫn trả về
    const rejected = user.verificationStatus === 'rejected';
    const isPending = rejected || user.verificationStatus === 'pending' || !user.isVerified;

    // [CL1] Lớp là gốc: lịch đúng lớp + lịch chung của đúng ngành/khóa mà lớp thuộc về (điều kiện dùng chung, rules/facts.js)
    const own = await ownScheduleFilter(user.id);
    let scheduleQuery = `
      SELECT
        sch.id,
        ${own.titleSql} AS title,
        TO_CHAR(sch.specific_date, 'YYYY-MM-DD') AS date,
        'Tiết ' || sch.start_period || ' - ' || sch.end_period AS time,
        sch.start_period AS "startPeriod",
        sch.end_period AS "endPeriod",
        COALESCE(sch.time_slot, 'Theo tiết học') AS "timeSlot",
        sch.room,
        sch.teacher_name AS teacher,
        CASE
          WHEN sch.room ILIKE '%truc tuyen%' THEN 'Lịch trực tuyến'
          WHEN sch.schedule_type = 'exam' THEN 'Lịch thi'
          ELSE 'Lịch học'
        END AS category,
        sch.schedule_scope AS "scheduleScope",
        sch.schedule_type AS "scheduleType",
        (sch.cancelled_at IS NOT NULL) AS cancelled,
        sch.cancel_reason AS "cancelReason",
        (SELECT json_build_object('date', TO_CHAR(m.specific_date, 'YYYY-MM-DD'), 'time', 'Tiết ' || m.start_period || ' - ' || m.end_period, 'room', m.room)
         FROM schedules m WHERE m.makeup_of = sch.id AND m.cancelled_at IS NULL) AS makeup,
        (SELECT TO_CHAR(o.specific_date, 'YYYY-MM-DD') FROM schedules o WHERE o.id = sch.makeup_of) AS "makeupFor"
      FROM schedules sch
      LEFT JOIN curriculum_plans cp ON sch.curriculum_plan_id = cp.id
      WHERE ${own.sql}
      AND sch.specific_date IS NOT NULL
    `;
    const scheduleParams = [...own.params];

    if (month && year) {
      scheduleParams.push(Number(month), Number(year));
      scheduleQuery += ` AND EXTRACT(MONTH FROM sch.specific_date) = $${scheduleParams.length - 1} AND EXTRACT(YEAR FROM sch.specific_date) = $${scheduleParams.length}`;
    }

    scheduleQuery += ` ORDER BY sch.specific_date ASC, sch.start_period ASC, sch.id ASC`;

    const { rows } = await pool.query(scheduleQuery, scheduleParams); // [NGHI1] lỗi CSDL thì báo lỗi, không trả rỗng (app sẽ xóa lịch đang lưu)

    // [GHEP1] Buổi của môn học ghép: hiện đúng tên môn SV đăng ký và lớp học cùng
    rows.forEach((r) => {
      const c = own.attend.get(r.id);
      if (c) { r.title = c.name; r.withClass = c.className; }
    });

    // [LCN1] Buổi tự quét trùng buổi của trường (cùng môn, cùng ngày, chồng tiết): chỉ hiện buổi của trường, vì buổi đó
    // mới có báo nghỉ và đổi phòng. Chỉ ẩn khi hiển thị, không xóa dữ liệu của sinh viên.
    const official = rows.filter((r) => r.scheduleScope === 'academic');
    const visible = rows.filter((r) => r.scheduleScope === 'academic' || !official.some((o) =>
      o.date === r.date && o.startPeriod <= r.endPeriod && r.startPeriod <= o.endPeriod && sameSubject(o.title, r.title)));

    // [TKB-TRUNG1] Lịch cá nhân đã lỡ lưu trùng từ trước: chỉ hiện bản thêm sau cùng. Các bản kia mất theo khi sinh viên xóa buổi đó.
    const asSlot = (r) => ({ title: r.title, specificDate: r.date, startPeriod: r.startPeriod, endPeriod: r.endPeriod, scheduleType: r.scheduleType });
    const shown = [];
    visible.filter((r) => r.scheduleScope === 'personal').sort((x, y) => y.id - x.id)
      .forEach((r) => { if (!shown.some((x) => sameLesson(asSlot(x), asSlot(r)))) shown.push(r); });
    const data = visible.filter((r) => r.scheduleScope !== 'personal' || shown.includes(r));

    res.json({
      success: true,
      data,
      isPending,
      verificationStatus: rejected ? 'rejected' : isPending ? 'pending' : 'approved',
      ...(isPending && {
        message: rejected
          ? 'Yêu cầu vào lớp bị từ chối. Bạn kiểm tra lại hồ sơ rồi gửi lại nhé.'
          : 'Đang chờ duyệt lớp. Lịch trường sẽ hiện sau khi duyệt.',
      }),
      studentInfo: {
        studentCode: user.student_code,
        faculty: (own.user.cohort ? own.user.faculty : own.classInfo.majors[0] || own.user.faculty) || null,
        cohort: own.user.cohort || own.classInfo.cohorts[0] || null,
        className: user.class_name,
        classKnown: own.classInfo.known,
      },
    });
  } catch (err) {
    // [OFF1] Phải báo lỗi: trả danh sách rỗng thì app tưởng hết lịch và xóa mất lịch đang lưu trong máy
    console.error("Lỗi GET /student-schedule:", err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// 5. THÊM / XÓA LỊCH CÁ NHÂN (HỖ TRỢ LINH HOẠT CẢ JWT TOKEN & X-USER-ID)
// =============================================================================
router.post(['/', '/schedules'], requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  const {
    title,
    specificDate,
    date,
    timeSlot,
    time,
    startPeriod,
    endPeriod,
    room,
    location,
    teacherName,
    scheduleType,
    category,
  } = req.body;

  try {
    const finalDate = specificDate || date || formatLocalDate();
    const finalRoom = room || location || 'C201';
    const finalType = normalizeScheduleType(scheduleType || category);

    let startP = Number(startPeriod);
    let endP = Number(endPeriod);

    if (!startP && time) {
      const match = String(time).match(/(\d+)\s*[-–—tođến]+\s*(\d+)/);
      if (match) {
        startP = parseInt(match[1], 10);
        endP = parseInt(match[2], 10);
      }
    }
    startP = startP || 1;
    endP = endP || (startP + 2);

    const computedSlot = timeSlot || time || `Tiết ${startP} - ${endP}`;

    const dateObj = new Date(finalDate);
    const jsDay = dateObj.getDay();
    const dayOfWeek = jsDay === 0 ? 8 : jsDay + 1;

    const result = await pool.query(
      `INSERT INTO schedules 
        (schedule_scope, user_id, title, specific_date, day_of_week, 
         start_period, end_period, time_slot, room, teacher_name, schedule_type)
       VALUES ('personal', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10) 
       RETURNING id, title, TO_CHAR(specific_date, 'YYYY-MM-DD') AS date, 
                 time_slot AS time, room, schedule_type AS category`,
      [
        userId,
        title?.trim() || 'Lịch cá nhân',
        finalDate,
        dayOfWeek,
        startP,
        endP,
        computedSlot,
        finalRoom,
        teacherName?.trim() || 'Giảng viên bộ môn',
        finalType,
      ]
    );

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Lỗi POST /schedules:", error.message);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

router.delete(['/:id', '/schedules/:id'], requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  const { id } = req.params;

  try {
    // [Bảo mật] Chỉ xóa được lịch cá nhân của chính mình
    const { rows } = await pool.query(
      `SELECT t.id, (t.id = s.id) AS "isTarget", t.title, TO_CHAR(t.specific_date, 'YYYY-MM-DD') AS "specificDate",
              t.start_period AS "startPeriod", t.end_period AS "endPeriod", t.schedule_type AS "scheduleType"
       FROM schedules s
       JOIN schedules t ON t.user_id = s.user_id AND t.schedule_scope = 'personal' AND t.specific_date IS NOT DISTINCT FROM s.specific_date
       WHERE s.id = $1 AND s.user_id = $2 AND s.schedule_scope = 'personal'`,
      [id, userId]
    );
    const target = rows.find((x) => x.isTarget);
    // [TKB-TRUNG1] Xóa luôn các bản trùng đang bị ẩn, nếu không buổi vừa xóa sẽ hiện lại
    const ids = target ? rows.filter((x) => x.isTarget || sameLesson(x, target)).map((x) => x.id) : [];
    const { rowCount } = await pool.query(
      `DELETE FROM schedules WHERE id = ANY($1::int[]) AND user_id = $2 AND schedule_scope = 'personal'`,
      [ids, userId]
    );
    // [APP1] Không xóa dòng nào (lịch trường, lịch người khác) thì không được báo "đã xóa"
    if (!rowCount) return res.status(404).json({ success: false, message: 'Chỉ xóa được lịch do bạn tự thêm.' });

    res.json({ success: true, message: 'Đã xóa lịch học thành công!' });
  } catch (error) {
    console.error('Lỗi schedules.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// =============================================================================
// 6. APIS ADMIN QUẢN LÝ THỜI KHÓA BIỂU CHÍNH KHÓA
// =============================================================================
router.get('/admin/list', requireAdmin, async (req, res) => {
  const { major, cohort, year, semester, type, className } = req.query;
  try {
    let query = `
      SELECT 
        sch.id, 
        sch.faculty_major AS "facultyMajor", 
        sch.cohort, 
        sch.class_name AS "className",
        sch.curriculum_plan_id AS "curriculumPlanId", 
        COALESCE(cp.credits, sch.credits, 3) AS "credits",
        COALESCE(cp.subject_code, sch.subject_code) AS "subjectCode", 
        COALESCE(cp.subject_name, sch.title) AS "subjectName",
        sch.schedule_type AS "scheduleType", 
        sch.day_of_week AS "dayOfWeek",
        TO_CHAR(sch.specific_date, 'YYYY-MM-DD') AS "specificDate",
        sch.start_period AS "startPeriod", 
        sch.end_period AS "endPeriod",
        sch.room, 
        sch.teacher_name AS "teacherName", 
        sch.note,
        TO_CHAR(sch.created_at, 'DD/MM/YYYY HH24:MI') AS "createdAt",
        COALESCE(cp.semester_index, 0) AS "semesterIndex",
        ARRAY(SELECT sc.class_name::text FROM schedule_classes sc WHERE sc.schedule_id = sch.id ORDER BY sc.class_name) AS "sharedClasses",
        (sch.cancelled_at IS NOT NULL) AS cancelled,
        sch.cancel_reason AS "cancelReason",
        TO_CHAR(sch.cancelled_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI') AS "cancelledAt",
        (SELECT COALESCE(cu.name, cu.email) FROM users cu WHERE cu.id = sch.cancelled_by) AS "cancelledBy",
        (SELECT json_build_object('id', m.id, 'specificDate', TO_CHAR(m.specific_date, 'YYYY-MM-DD'), 'startPeriod', m.start_period, 'endPeriod', m.end_period, 'room', m.room, 'cancelled', m.cancelled_at IS NOT NULL)
         FROM schedules m WHERE m.makeup_of = sch.id) AS makeup,
        (SELECT TO_CHAR(o.specific_date, 'YYYY-MM-DD') FROM schedules o WHERE o.id = sch.makeup_of) AS "makeupFor",
        COALESCE(sch.specific_date < ${TODAY_VN}, FALSE) AS "isPast"
      FROM schedules sch
      LEFT JOIN curriculum_plans cp ON sch.curriculum_plan_id = cp.id
      WHERE sch.schedule_scope = 'academic'
    `;
    const params = [];

    // [LC1] Buổi học chung hiện ở cả bộ lọc của lớp chính lẫn từng lớp học cùng: mỗi điều kiện viết cho hai nguồn
    const base = [];
    const shared = [];
    if (major && major !== 'all') {
      params.push(major.trim());
      base.push(`sch.faculty_major ILIKE $${params.length}`);
      shared.push(`sc.faculty_major ILIKE $${params.length}`);
    }
    if (cohort && cohort !== 'all') {
      // [SC5] So đúng khóa theo 2 số cuối ("K23" = "2023" = "Khóa 2023"), không dùng ILIKE '%23%'
      params.push(cohortKey(cohort));
      const same = (col) => `RIGHT(REGEXP_REPLACE(COALESCE(${col}, ''), '[^0-9]', '', 'g'), 2) = $${params.length}`;
      base.push(same('sch.cohort'));
      shared.push(same('sc.cohort'));
    }
    if (className && className !== 'all') {
      params.push(className.trim());
      base.push(`sch.class_name = $${params.length}`);
      shared.push(`sc.class_name = $${params.length}`);
    }

    if (year && year !== 'all' && semester && semester !== 'all') {
      const y = parseInt(year, 10);
      const s = parseInt(semester, 10);

      let spy = 3;
      if (major && major !== 'all') {
        const mRes = await pool.query(
          `SELECT COALESCE(semesters_per_year, 3) as spy FROM faculty_majors WHERE major_name ILIKE $1 LIMIT 1`,
          [`%${major.trim()}%`]
        ).catch(() => ({ rows: [] }));
        if (mRes.rows.length > 0) spy = mRes.rows[0].spy;
      }

      params.push((y - 1) * spy + s);
      const n = `$${params.length}`;
      const byNote = `sch.note ~* ('HK\\s*' || ${n}::int || '(\\D|$)')`; // [CT5] HK1 không khớp nhầm HK10–12
      base.push(`(cp.semester_index = ${n} OR ${byNote})`);
      shared.push(`(COALESCE(sp.semester_index, cp.semester_index) = ${n} OR ${byNote})`);
    }
    if (base.length) {
      query += ` AND ((${base.join(' AND ')}) OR EXISTS (
        SELECT 1 FROM schedule_classes sc LEFT JOIN curriculum_plans sp ON sp.id = sc.curriculum_plan_id
        WHERE sc.schedule_id = sch.id AND ${shared.join(' AND ')}))`;
    }
    if (type && type !== 'all') {
      params.push(type.trim());
      query += ` AND sch.schedule_type = $${params.length}`;
    }

    query += ` ORDER BY sch.day_of_week ASC NULLS LAST, sch.specific_date ASC NULLS LAST, sch.start_period ASC`;
    const { rows } = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Lỗi schedules.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// [S4] Kiểm tra dữ liệu xếp lịch (tạo & sửa) — trả { error } hoặc { value } đã làm sạch
const SCHEDULE_TYPES = ['study', 'practice', 'exam'];
const MAX_PERIOD = 12;
const DEFAULT_TEACHER = 'Giảng viên';
const dayOfWeekOf = (dateStr) => {
  const jsDay = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // tính theo UTC để không lệch ngày theo múi giờ máy chủ
  return jsDay === 0 ? 8 : jsDay + 1;
};
const validateScheduleInput = (body) => {
  const specificDate = String(body.specificDate || '').trim();
  if (!isValidDate(specificDate)) return { error: 'Ngày học không hợp lệ!' };
  const startPeriod = Number(body.startPeriod);
  const endPeriod = Number(body.endPeriod);
  if (!Number.isInteger(startPeriod) || !Number.isInteger(endPeriod) || startPeriod < 1 || endPeriod > MAX_PERIOD) {
    return { error: `Tiết học phải nằm trong khoảng 1 - ${MAX_PERIOD}!` };
  }
  if (startPeriod > endPeriod) return { error: 'Tiết bắt đầu phải nhỏ hơn hoặc bằng tiết kết thúc!' };
  const room = cleanText(body.room, 50);
  if (!room) return { error: 'Vui lòng nhập phòng học!' };
  const scheduleType = body.scheduleType || 'study';
  if (!SCHEDULE_TYPES.includes(scheduleType)) return { error: 'Loại lịch không hợp lệ!' };
  return {
    value: {
      specificDate, startPeriod, endPeriod, room, scheduleType,
      dayOfWeek: dayOfWeekOf(specificDate),
      teacherName: cleanText(body.teacherName, 100) || DEFAULT_TEACHER,
      note: cleanText(body.note, 500) || null,
    },
  };
};

// [S5] Trùng lịch: cùng ngày, tiết chồng nhau và trùng phòng hoặc trùng giảng viên (bỏ qua lịch đang sửa)
const formatViDate = (d) => d.split('-').reverse().join('/');
// excludeIds: các buổi không tính (buổi đang sửa). [NGHI1] Buổi đã báo nghỉ không chiếm phòng, không chiếm giờ giảng viên.
const findScheduleConflict = async (v, excludeIds = [], withHint = true) => {
  const { rows } = await pool.query(
    `SELECT id, title, room, teacher_name, start_period, end_period, class_name,
            (LOWER(TRIM(room)) = LOWER($4)) AS same_room
     FROM schedules
     WHERE schedule_scope = 'academic' AND cancelled_at IS NULL
       AND specific_date = $1
       AND start_period <= $3 AND end_period >= $2
       AND id <> ALL($6::int[])
       AND (LOWER(TRIM(room)) = LOWER($4)
            OR ($5::text <> '${DEFAULT_TEACHER}' AND LOWER(TRIM(teacher_name)) = LOWER($5)))
     ORDER BY same_room DESC
     LIMIT 1`,
    [v.specificDate, v.startPeriod, v.endPeriod, v.room, v.teacherName, excludeIds]
  );
  const c = rows[0];
  if (!c) return null;
  const when = `tiết ${c.start_period}–${c.end_period} ngày ${formatViDate(v.specificDate)}`;
  // [LC1] Nhiều khi đây chính là buổi học chung: chỉ cho admin cách thêm lớp vào buổi có sẵn
  const hint = !withHint ? '' : ` Nếu hai lớp học chung buổi này, hãy mở lịch đó${c.class_name ? ` (lớp ${c.class_name})` : ''} và thêm lớp ở ô "Các lớp học cùng".`;
  return (c.same_room
    ? `Phòng ${c.room} đã có lịch "${c.title}" ${when}!`
    : `Giảng viên ${c.teacher_name} đã có lịch "${c.title}" ${when}!`) + hint;
};

// Lớp nào trong danh sách đang có buổi khác trùng giờ (bỏ qua buổi đã báo nghỉ) -> câu báo lỗi, không có -> null
const findBusyClass = async (v, classNames, excludeIds = []) => {
  const busy = (await pool.query(
    `SELECT cs.class_name, cs.name FROM ${CLASS_SESSIONS_SQL} cs
     WHERE cs.specific_date = $1 AND cs.start_period <= $3 AND cs.end_period >= $2 AND NOT cs.cancelled
       AND cs.schedule_id <> ALL($5::int[]) AND UPPER(TRIM(cs.class_name)) = ANY($4::text[]) LIMIT 1`,
    [v.specificDate, v.startPeriod, v.endPeriod, classNames.map(classKey), excludeIds]
  )).rows[0];
  return busy ? `Lớp ${busy.class_name} đã có lịch "${busy.name}" trùng giờ ngày ${formatViDate(v.specificDate)}!` : null;
};

// [LC1] Đọc ô "Các lớp học cùng": { rows } để ghi, hoặc { status, error }. Lớp học cùng không được có buổi khác trùng giờ.
const readSharedClasses = async (body, v, { className, code, name }, excludeIds = []) => {
  if (body.sharedClasses === undefined) return { rows: null }; // app cũ không gửi -> giữ nguyên
  const names = splitClasses(body.sharedClasses).filter((c) => classKey(c) !== classKey(className));
  if (names.length > MAX_SHARED) return { status: 400, error: `Một buổi học tối đa ${MAX_SHARED} lớp học cùng!` };
  if (!names.length) return { rows: [] };
  const { rows, unknown } = await describeClasses(pool, names, { code, name });
  if (unknown.length) return { status: 400, error: `Lớp ${unknown.join(', ')} chưa có trong Khung CTĐT hoặc Thời khóa biểu!` };
  const busy = await findBusyClass(v, names, excludeIds);
  if (busy) return { status: 409, error: busy };
  return { rows };
};

// =============================================================================
// [R1] MÔN HỌC TRONG KHUNG CTĐT THEO NGÀNH / KHÓA / KỲ (cho hộp thoại "Xếp Lịch Mới")
// (route bị mất ở commit 89f1a43, khôi phục và chỉ cho quản trị viên)
// =============================================================================
router.get('/available-subjects', requireAdmin, async (req, res) => {
  const { major, cohort, className } = req.query;
  const semesterIndex = Number(req.query.semesterIndex);
  if (!major || !Number.isInteger(semesterIndex) || semesterIndex < 1) {
    return res.status(400).json({ success: false, message: 'Thiếu thông tin ngành hoặc học kỳ!' });
  }
  try {
    const params = [`%${String(major).trim()}%`, semesterIndex, className && className !== 'all' ? String(className).trim() : null];
    let where = `cp.major_name ILIKE $1 AND cp.semester_index = $2`;
    if (cohort && cohort !== 'all') {
      params.push(`%${String(cohort).replace(/\D/g, '').slice(-2)}%`);
      where += ` AND cp.cohort ILIKE $${params.length}`;
    }
    // [LC1] Các lớp cùng khóa có chung môn: mỗi môn chỉ hiện một lần (trước đây lặp theo số lớp), "đã có lịch" khi có
    // ít nhất một lớp đã xếp. Chọn lớp thì lấy dòng của đúng lớp đó.
    const { rows } = await pool.query(
      `SELECT curriculum_plan_id, subject_code, subject_name, credits, credits_structure, subject_type, prerequisite, is_scheduled
       FROM (
         SELECT DISTINCT ON (code_key) x.*, BOOL_OR(x.scheduled) OVER (PARTITION BY code_key) AS is_scheduled
         FROM (
           SELECT cp.id AS curriculum_plan_id, cp.subject_code, cp.subject_name, cp.credits,
                  cp.credits_structure, cp.subject_type, cp.prerequisite,
                  UPPER(TRIM(cp.subject_code)) AS code_key,
                  (cp.class_name = $3::text) IS TRUE AS own_class,
                  (EXISTS (SELECT 1 FROM schedules sch
                           WHERE sch.schedule_scope = 'academic' AND sch.curriculum_plan_id = cp.id AND ($3::text IS NULL OR sch.class_name = $3))
                   OR EXISTS (SELECT 1 FROM schedule_classes sc
                              WHERE sc.curriculum_plan_id = cp.id AND ($3::text IS NULL OR sc.class_name = $3))) AS scheduled
           FROM curriculum_plans cp WHERE ${where}
         ) x
         ORDER BY code_key, own_class DESC, curriculum_plan_id
       ) d
       ORDER BY subject_type DESC, subject_code ASC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Lỗi available-subjects:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// [R2] NHẬP THỜI KHÓA BIỂU TỪ EXCEL (khôi phục route bị mất ở commit 89f1a43)
// Đọc & kiểm tra toàn bộ file TRƯỚC, rồi xóa dữ liệu cũ (nếu ghi đè) và nạp mới trong CÙNG MỘT transaction:
// file lỗi giữa chừng thì dữ liệu cũ vẫn còn nguyên.
// =============================================================================
const HEADER_RULES = [
  ['sem', (c) => c.includes('học kỳ') || c.includes('hoc ky') || c === 'hk'],
  ['subCode', (c) => c.includes('mã hp') || c.includes('mã môn') || c === 'ma_hp' || c === 'code'],
  ['subName', (c) => c.includes('tên hp') || c.includes('ten hp') || c.includes('tên học phần') || c.includes('tên môn') || c.includes('học phần')],
  ['className', (c) => c.includes('mã lớp') || c.includes('lớp') || c === 'lop'],
  ['date', (c) => c.includes('ngày') || c === 'date'],
  ['startPeriod', (c) => c.includes('tiết bd') || c.includes('bắt đầu')],
  ['endPeriod', (c) => c.includes('tiết kt') || c.includes('kết thúc')],
  ['periods', (c) => c.includes('tiết')],
  ['room', (c) => c.includes('phòng') || c === 'room'],
  ['teacher', (c) => c.includes('giảng viên') || c.includes('cbgd') || c.includes('giáo viên')],
  ['type', (c) => c.includes('loại') || c.includes('hình thức') || c.includes('phân loại')],
  ['credits', (c) => c.includes('tín chỉ') || c.includes('số tc') || c === 'tc'],
  ['note', (c) => c.includes('ghi chú') || c === 'note'],
];

const findHeader = (rawData) => {
  for (let r = 0; r < Math.min(15, rawData.length); r++) {
    const row = rawData[r] || [];
    const rowStr = row.map((c) => String(c || '').toLowerCase()).join(' ');
    if (!/mã hp|tên hp|học phần|phòng/.test(rowStr)) continue;
    const colMap = {};
    row.forEach((cell, idx) => {
      const c = String(cell || '').trim().toLowerCase();
      const hit = HEADER_RULES.find(([key, test]) => colMap[key] === undefined && test(c));
      if (hit) colMap[hit[0]] = idx;
    });
    return { headerRowIdx: r, colMap };
  }
  return null;
};

router.post('/admin/upload-excel', requireAdmin, pool.keepScope(upload.single('file')), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Vui lòng chọn file Excel thời khóa biểu!' });
  }
  const { targetMajor, targetCohort, targetClass, isOverwrite } = req.body;
  const overwrite = String(isOverwrite) === 'true';

  try {
    const checkCohort = await validateMajorAndCohort(targetMajor, targetCohort);
    if (!checkCohort.valid) return res.status(400).json({ success: false, message: checkCohort.message });

    const major = String(targetMajor).trim();
    const cohort = String(targetCohort).trim();
    const shortCohort = cohort.replace(/\D/g, '').slice(-2);
    const fixedClass = targetClass && targetClass !== 'all' ? cleanText(targetClass, 50) : null;

    // 1. Đọc file
    let rawData;
    try {
      const workbook = xlsx.read(req.file.buffer, { type: 'buffer', cellDates: true });
      rawData = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
    } catch {
      return res.status(400).json({ success: false, message: 'Không đọc được file Excel, hãy kiểm tra lại định dạng!' });
    }
    const header = rawData && rawData.length >= 2 ? findHeader(rawData) : null;
    if (!header) {
      return res.status(400).json({ success: false, message: 'File không có dòng tiêu đề (Mã HP / Tên HP / Phòng...) hoặc không có dữ liệu!' });
    }
    const { headerRowIdx, colMap } = header;
    const cell = (row, key) => (colMap[key] !== undefined ? row[colMap[key]] : undefined);

    // 2. Khung CTĐT của ngành/khóa để đồng bộ mã, tên, tín chỉ
    const curRes = await pool.query(
      `SELECT id, subject_code, subject_name, credits, class_name FROM curriculum_plans WHERE major_name ILIKE $1 AND cohort ILIKE $2`,
      [`%${major}%`, `%${shortCohort}%`]
    );
    // [LC1] Ưu tiên môn trong khung của đúng lớp (trước đây lấy đại một lớp cùng khóa)
    const findPlan = (code, name, cls) => {
      const pick = (hits) => hits.find((p) => cls && classKey(p.class_name) === classKey(cls)) || hits[hits.length - 1];
      return pick(code ? curRes.rows.filter((p) => classKey(p.subject_code) === classKey(code)) : [])
        || pick(name ? curRes.rows.filter((p) => String(p.subject_name).trim().toLowerCase() === name.trim().toLowerCase()) : []);
    };
    // Ô lớp ghi nhiều lớp ("HTTT2311, CNTT2311"): lớp thuộc ngành đang nạp là lớp chính, các lớp còn lại học cùng
    const infoCache = new Map();
    const belongsHere = async (cls) => {
      const k = classKey(cls);
      if (!infoCache.has(k)) infoCache.set(k, await resolveClassInfo(cls));
      return infoCache.get(k).pairs.some((p) => p.major.toLowerCase() === major.toLowerCase() && (!p.cohortKey || p.cohortKey === shortCohort));
    };
    const spyRes = await pool.query(
      `SELECT COALESCE(semesters_per_year, 3) AS spy FROM faculty_majors WHERE major_name ILIKE $1 LIMIT 1`,
      [`%${major}%`]
    );
    const spy = spyRes.rows[0]?.spy || 3;
    const baseYear = 2000 + (parseInt(shortCohort, 10) || 25);

    // 3. Bóc tách + kiểm tra từng dòng (dòng sai được bỏ qua và báo lại, không tự bịa phòng/ngày)
    const parsed = [];
    const skipped = [];
    for (let r = headerRowIdx + 1; r < rawData.length; r++) {
      const row = rawData[r];
      if (!row || row.length === 0) continue;
      const rawCode = String(cell(row, 'subCode') || '').trim();
      const rawName = String(cell(row, 'subName') || '').trim();
      if (!rawCode && !rawName) continue;
      const excelRow = r + 1;

      let startPeriod = parseInt(String(cell(row, 'startPeriod') ?? '').replace(/\D/g, ''), 10);
      let endPeriod = parseInt(String(cell(row, 'endPeriod') ?? '').replace(/\D/g, ''), 10);
      if (!Number.isInteger(startPeriod) && cell(row, 'periods')) {
        const m = String(cell(row, 'periods')).match(/(\d+)\s*(?:-|–|—|to|đến)\s*(\d+)/i);
        if (m) { startPeriod = parseInt(m[1], 10); endPeriod = parseInt(m[2], 10); }
      }
      const rawType = String(cell(row, 'type') || '').toLowerCase();
      const scheduleType = /thi|exam/.test(rawType) ? 'exam' : /thực hành|lab|practice/.test(rawType) ? 'practice' : 'study';

      const checked = validateScheduleInput({
        specificDate: parseExcelDate(cell(row, 'date')),
        startPeriod,
        endPeriod,
        room: cell(row, 'room'),
        teacherName: cell(row, 'teacher'),
        scheduleType,
        note: cell(row, 'note'),
      });
      if (checked.error) {
        skipped.push(`Dòng ${excelRow}: ${checked.error.replace(/!$/, '')}`);
        continue;
      }
      const v = checked.value;

      const cellClasses = splitClasses(cell(row, 'className'));
      let mainClass = fixedClass || cellClasses[0] || null;
      if (!fixedClass && cellClasses.length > 1) {
        for (const c of cellClasses) if (await belongsHere(c)) { mainClass = c; break; }
      }
      const withClasses = cellClasses.length > 1 ? cellClasses.filter((c) => classKey(c) !== classKey(mainClass)) : [];
      if (withClasses.length > MAX_SHARED) {
        skipped.push(`Dòng ${excelRow}: quá ${MAX_SHARED + 1} lớp trong một buổi`);
        continue;
      }
      const plan = findPlan(rawCode, rawName, mainClass);
      let credits = plan ? plan.credits : parseInt(cell(row, 'credits'), 10);
      if (!Number.isInteger(credits) || credits <= 0) credits = 3;
      let note = v.note;
      const semIdx = plan ? null : parseSemesterFromText(cell(row, 'sem'), baseYear, spy);
      if (semIdx) note = note ? `[HK${semIdx}] ${note}` : `[HK${semIdx}]`;

      parsed.push({ excelRow, withClasses, values: [
        major, cohort, mainClass, plan ? plan.id : null, credits,
        plan ? plan.subject_code : cleanText(rawCode, 30) || null, plan ? plan.subject_name : cleanText(rawName, 255),
        v.scheduleType, v.dayOfWeek, v.specificDate, v.startPeriod, v.endPeriod, v.room, v.teacherName, note,
      ] });
    }

    if (parsed.length === 0) {
      return res.status(400).json({
        success: false,
        message: `Không có dòng hợp lệ nào để nạp.${skipped.length ? `\n${skipped.slice(0, 10).join('\n')}` : ''}`,
      });
    }

    // 4. Đã có dữ liệu cũ thì hỏi xác nhận ghi đè
    const scope = scopeParams(major, shortCohort, fixedClass);
    const { n: existingCount, off: offCount } = await countScope(pool, scope);
    if (existingCount > 0 && !overwrite) {
      return res.status(409).json({
        success: false,
        requireConfirmation: true,
        existingCount,
        message: `Hệ thống đã có ${existingCount} tiết học của ngành ${major} (${cohort}${fixedClass ? ` - ${fixedClass}` : ''}).\n\nBạn có muốn XÓA DỮ LIỆU CŨ và thay bằng ${parsed.length} tiết trong file không?${
          offCount ? `\n\nLưu ý: ${offCount} buổi sắp tới đang báo nghỉ hoặc học bù cũng bị thay, bạn sẽ phải báo lại.` : ''}`,
      });
    }

    // 5. Xóa (nếu ghi đè) + nạp mới trong một transaction
    // [LC1] Buổi học chung với lớp khác không bị xóa: chuyển cho lớp kia. Dòng trong file trùng buổi đã có của lớp khác
    // (cùng ngày, tiết, phòng và cùng giảng viên hoặc cùng môn) thì ghép lớp vào buổi đó, không tạo buổi thứ hai.
    const client = await pool.connect();
    let merged = 0;
    let imported = 0;
    const unknownClasses = new Set();
    try {
      await client.query('BEGIN');
      if (overwrite && existingCount > 0) await clearScope(client, scope);
      for (const { excelRow, withClasses, values } of parsed) {
        const [, , mainClass, , , code, name, , , date, startP, endP, room, teacher] = values;
        const same = mainClass ? (await client.query(
          `SELECT s.id, ARRAY(SELECT UPPER(TRIM(x)) FROM unnest(ARRAY[s.class_name::text] || ARRAY(SELECT c.class_name::text FROM schedule_classes c WHERE c.schedule_id = s.id)) x) AS classes
           FROM schedules s LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id
           WHERE s.schedule_scope = 'academic' AND s.specific_date = $1 AND s.start_period = $2 AND s.end_period = $3
             AND LOWER(TRIM(s.room)) = LOWER($4) AND COALESCE(TRIM(s.class_name), '') <> ''
             AND (($5::text <> '${DEFAULT_TEACHER}' AND LOWER(TRIM(s.teacher_name)) = LOWER($5))
                  OR (($5::text = '${DEFAULT_TEACHER}' OR s.teacher_name = '${DEFAULT_TEACHER}')
                      AND (UPPER(TRIM(COALESCE(p.subject_code, s.subject_code))) = UPPER($6) OR LOWER(TRIM(COALESCE(p.subject_name, s.title))) = LOWER($7))))
           ORDER BY (s.cancelled_at IS NOT NULL), s.id LIMIT 1`,
          [date, startP, endP, room, teacher, code, name]
        )).rows[0] : null;

        if (same) {
          const missing = [mainClass, ...withClasses].filter((c) => !same.classes.includes(classKey(c)));
          if (!missing.length) {
            skipped.push(`Dòng ${excelRow}: trùng với buổi đã có`);
            continue;
          }
          const d = await describeClasses(client, missing, { code, name });
          d.unknown.forEach((c) => unknownClasses.add(c));
          await attachClasses(client, same.id, d.rows);
          merged += 1;
          imported += 1;
          continue;
        }
        const ins = await client.query(
          `INSERT INTO schedules
             (schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, credits,
              subject_code, title, schedule_type, day_of_week, specific_date,
              start_period, end_period, room, teacher_name, note)
           VALUES ('academic', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
          values
        );
        imported += 1;
        if (withClasses.length) {
          const d = await describeClasses(client, withClasses, { code, name });
          d.unknown.forEach((c) => unknownClasses.add(c));
          await attachClasses(client, ins.rows[0].id, d.rows);
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    const skippedText = skipped.length
      ? ` Bỏ qua ${skipped.length} dòng lỗi:\n${skipped.slice(0, 10).join('\n')}${skipped.length > 10 ? '\n…' : ''}`
      : '';
    res.json({
      success: true,
      imported,
      merged,
      skipped,
      message: `Đã nạp ${imported} tiết học cho ${major} (${cohort}).${merged ? ` ${merged} buổi học chung được ghép vào buổi đã có của lớp khác.` : ''}${
        unknownClasses.size ? ` Lớp chưa có trong Khung CTĐT, hãy kiểm tra lại: ${[...unknownClasses].join(', ')}.` : ''}${skippedText}`,
    });
  } catch (err) {
    console.error('Lỗi nạp Excel thời khóa biểu:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err, 'Không nạp được file thời khóa biểu, vui lòng thử lại!') });
  }
});

router.post('/admin/create', requireAdmin, async (req, res) => {
  const { facultyMajor, cohort, className, curriculumPlanId, subjectCode, subjectName, credits } = req.body;

  const checked = validateScheduleInput(req.body);
  if (checked.error) return res.status(400).json({ success: false, message: checked.error });
  const v = checked.value;

  try {
    const checkCohort = await validateMajorAndCohort(facultyMajor, cohort);
    if (!checkCohort.valid) {
      return res.status(400).json({ success: false, message: checkCohort.message });
    }

    let finalSubjectCode = subjectCode?.trim() || null;
    let finalSubjectName = subjectName?.trim() || '';
    let finalCredits = Number(credits) || 3;
    let finalPlanId = curriculumPlanId ? Number(curriculumPlanId) : null;

    if (finalPlanId) {
      const planRes = await pool.query(
        `SELECT subject_code, subject_name, credits FROM curriculum_plans WHERE id = $1`,
        [finalPlanId]
      );
      if (planRes.rows.length > 0) {
        finalSubjectCode = planRes.rows[0].subject_code;
        finalSubjectName = planRes.rows[0].subject_name;
        finalCredits = planRes.rows[0].credits;
      }
    }

    const conflict = await findScheduleConflict(v);
    if (conflict) return res.status(409).json({ success: false, message: conflict });

    // [LC1] Lịch của một lớp nối vào khung của đúng lớp đó (hộp chọn môn gộp các lớp nên có thể gửi mã của lớp khác)
    const finalClass = cleanText(className, 50) || null;
    const ownPlan = finalPlanId ? await planForClass(pool, finalClass, { code: finalSubjectCode, name: finalSubjectName }) : null;
    if (ownPlan) finalPlanId = ownPlan.id;
    const shared = await readSharedClasses(req.body, v, { className: finalClass, code: finalSubjectCode, name: finalSubjectName });
    if (shared.error) return res.status(shared.status).json({ success: false, message: shared.error });

    const client = await pool.connect();
    let insertRes;
    try {
      await client.query('BEGIN');
      insertRes = await client.query(
        `INSERT INTO schedules 
          (schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, credits, 
           subject_code, title, schedule_type, day_of_week, specific_date, 
           start_period, end_period, room, teacher_name, note)
         VALUES ('academic', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING id`,
        [
          String(facultyMajor).trim(), String(cohort).trim(), finalClass, finalPlanId, finalCredits,
          finalSubjectCode, finalSubjectName, v.scheduleType, v.dayOfWeek,
          v.specificDate, v.startPeriod, v.endPeriod, v.room,
          v.teacherName, v.note
        ]
      );
      await attachClasses(client, insertRes.rows[0].id, shared.rows || []);
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    const n = shared.rows?.length || 0;
    res.json({ success: true, message: n ? `Đã lưu lịch cho ${n + 1} lớp học chung!` : 'Đã lưu lịch vào hệ thống!', id: insertRes.rows[0].id });
  } catch (err) {
    console.error('Lỗi schedules.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

const MOVE_NOTICE_DAYS = 30;
router.put('/admin/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Mã lịch không hợp lệ!' });
  }
  const checked = validateScheduleInput(req.body);
  if (checked.error) return res.status(400).json({ success: false, message: checked.error });
  const v = checked.value;

  try {
    const current = (await pool.query(
      `SELECT s.class_name, COALESCE(p.subject_code, s.subject_code) AS code, COALESCE(p.subject_name, s.title) AS name,
              (s.cancelled_at IS NOT NULL) AS cancelled, s.makeup_of, TO_CHAR(s.specific_date, 'YYYY-MM-DD') AS date, s.start_period, s.end_period, s.room,
              s.schedule_type AS type, (GREATEST(s.specific_date, $2::date) >= ${TODAY_VN}) AS upcoming,
              (LEAST(s.specific_date, $2::date) <= ${TODAY_VN} + ${MOVE_NOTICE_DAYS}) AS soon
       FROM schedules s LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id WHERE s.id = $1 AND s.schedule_scope = 'academic'`,
      [id, v.specificDate]
    )).rows[0];
    if (!current) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch cần sửa (có thể đã bị xóa)!' });
    if (current.cancelled) return res.status(409).json({ success: false, message: 'Buổi này đang báo nghỉ. Hãy mở lại buổi học trước khi sửa!' });
    const conflict = await findScheduleConflict(v, [id]);
    if (conflict) return res.status(409).json({ success: false, message: conflict });
    const shared = await readSharedClasses(req.body, v, { className: current.class_name, code: current.code, name: current.name }, [id]);
    if (shared.error) return res.status(shared.status).json({ success: false, message: shared.error });

    // [NGHI1][NHAC1] Đổi ngày, tiết, phòng của buổi sắp tới thì báo cho sinh viên. Buổi bù luôn báo (đã hẹn ngày với SV);
    // buổi thường chỉ báo khi còn trong MOVE_NOTICE_DAYS ngày, để lúc sắp lịch cho học kỳ xa không làm phiền SV.
    const moved = current.upcoming && (current.makeup_of || current.soon)
      && (current.date !== v.specificDate || current.start_period !== v.startPeriod || current.end_period !== v.endPeriod || String(current.room || '').trim() !== String(v.room || '').trim());
    const kind = current.makeup_of ? 'học bù' : current.type === 'exam' ? 'thi' : 'học';
    const notice = moved ? {
      type: current.makeup_of ? 'makeup' : 'moved', scheduleId: id, title: `Đổi lịch ${kind}: ${current.name}`,
      body: `Lịch mới: ${describeSlot({ date: v.specificDate, start: v.startPeriod, end: v.endPeriod, room: v.room })}. Lịch cũ: ${describeSlot({ ...current, start: current.start_period, end: current.end_period })}.`,
    } : null;
    const receivers = notice ? await studentsOfSession(id) : [];

    let applied = null;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE schedules
         SET room = $1, teacher_name = $2, note = $3, start_period = $4, end_period = $5,
             schedule_type = $6, specific_date = $7, day_of_week = $8
         WHERE id = $9 AND schedule_scope = 'academic'`,
        [v.room, v.teacherName, v.note, v.startPeriod, v.endPeriod, v.scheduleType, v.specificDate, v.dayOfWeek, id]
      );
      if (shared.rows) {
        await client.query('DELETE FROM schedule_classes WHERE schedule_id = $1', [id]);
        await attachClasses(client, id, shared.rows);
        if (req.body.applyShared === true) applied = await applyToSiblings(client, id, shared.rows);
      }
      if (notice) await saveNotices(client, receivers, notice);
      // Buổi thi dời sang ngày khác: bỏ dấu "đã nhắc" để tối hôm trước ngày mới nhắc lại
      if (current.date !== v.specificDate) await client.query(`DELETE FROM student_notifications WHERE schedule_id = $1 AND type = 'exam'`, [id]);
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }
    if (notice) sendNotices(req, receivers, notice);
    res.json({
      success: true,
      message: (applied
        ? `Đã cập nhật lịch và lớp học cùng cho ${applied.sessions + 1} buổi của môn này!${applied.skipped ? ` ${applied.skipped} lượt bị bỏ qua vì lớp đó đã có lịch trùng giờ.` : ''}`
        : 'Đã cập nhật lịch!') + (receivers.length ? ` Đã báo cho ${receivers.length} sinh viên.` : ''),
    });
  } catch (err) {
    console.error('Lỗi schedules.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// [NGHI1] BÁO NGHỈ BUỔI HỌC, BUỔI HỌC BÙ
// Buổi nghỉ KHÔNG bị xóa: vẫn nằm trong lịch với nhãn "Nghỉ" để sinh viên thấy. Buổi bù là một buổi riêng (makeup_of = buổi đã nghỉ).
// =============================================================================
const SESSION_COLUMNS = `s.id, s.class_name AS "className", s.faculty_major AS major, s.cohort, s.schedule_type AS type, s.teacher_name AS teacher, s.room,
  TO_CHAR(s.specific_date, 'YYYY-MM-DD') AS date, s.start_period AS start, s.end_period AS end, COALESCE(p.subject_name, s.title) AS name,
  (s.cancelled_at IS NOT NULL) AS cancelled, COALESCE(s.specific_date < ${TODAY_VN}, TRUE) AS past`;

const inTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};
// Lỗi nghiệp vụ trong giao dịch: hủy giao dịch rồi trả đúng mã lỗi và câu báo cho quản trị viên
class Refused extends Error {
  constructor(status, message) { super(message); this.httpStatus = status; }
}
const adminAction = (label, fn) => async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return res.status(400).json({ success: false, message: 'Mã lịch không hợp lệ!' });
  try {
    await fn(req, res, id);
  } catch (err) {
    if (err instanceof Refused) return res.status(err.httpStatus).json({ success: false, message: err.message });
    // Hai người cùng thêm buổi bù cho một buổi nghỉ: chỉ mục schedules_makeup_once chặn người sau
    if (err.code === '23505') return res.status(409).json({ success: false, message: 'Buổi này đã có lịch học bù!' });
    console.error(`Lỗi ${label}:`, err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
};

const readSession = async (db, id, lock = false) => {
  const s = (await db.query(
    `SELECT ${SESSION_COLUMNS} FROM schedules s LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id
     WHERE s.id = $1 AND s.schedule_scope = 'academic'${lock ? ' FOR UPDATE OF s' : ''}`,
    [id]
  )).rows[0];
  if (!s) throw new Refused(404, 'Không tìm thấy buổi học (có thể đã bị xóa)!');
  return s;
};
// Mọi lớp học buổi này; buổi chung khóa (để trống lớp) thì lấy các lớp có lịch của ngành + khóa đó
const classesOf = async (s) => (await pool.query(
  s.className?.trim()
    ? 'SELECT $2::text AS c UNION SELECT class_name::text FROM schedule_classes WHERE schedule_id = $1'
    : `SELECT DISTINCT cs.class_name::text AS c FROM ${CLASS_SESSIONS_SQL} cs
       WHERE COALESCE(TRIM(cs.class_name), '') <> '' AND (cs.schedule_id = $1
         OR (LOWER(TRIM(cs.faculty_major)) = LOWER(TRIM($2::text)) AND RIGHT(REGEXP_REPLACE(COALESCE(cs.cohort, ''), '[^0-9]', '', 'g'), 2) = $3))`,
  s.className?.trim() ? [s.id, s.className] : [s.id, s.major || '', cohortKey(s.cohort)]
)).rows.map((r) => r.c);
const sameSlot = (v, s) => v.specificDate === s.date && v.startPeriod <= s.end && v.endPeriod >= s.start;

// Kiểm tra ngày, tiết, phòng của buổi bù; mọi lớp của buổi phải rảnh, phòng và giảng viên không trùng lịch khác
const readMakeup = async (raw, s) => {
  const checked = validateScheduleInput({ ...raw, scheduleType: 'study', teacherName: s.teacher });
  if (checked.error) throw new Refused(400, `Buổi học bù: ${checked.error}`);
  const v = checked.value;
  const { rows } = await pool.query(`SELECT ($1::date < ${TODAY_VN}) AS past`, [v.specificDate]);
  if (rows[0].past) throw new Refused(400, 'Ngày học bù phải từ hôm nay trở đi!');
  if (sameSlot(v, s)) throw new Refused(400, 'Buổi học bù đang trùng giờ với chính buổi nghỉ!');
  const conflict = (await findScheduleConflict(v, [s.id], false)) || (await findBusyClass(v, await classesOf(s), [s.id]));
  if (conflict) throw new Refused(409, `Chưa xếp được buổi học bù. ${conflict}`);
  return v;
};
// Buổi bù chép môn, lớp, giảng viên và các lớp học cùng của buổi nghỉ; giữ nhãn [HKn] trong ghi chú để lọc đúng học kỳ
const insertMakeup = async (client, s, v) => {
  const { rows } = await client.query(
    `INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, credits, subject_code, title, schedule_type,
                            teacher_name, campus_id, day_of_week, specific_date, start_period, end_period, room, note, makeup_of)
     SELECT schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, credits, subject_code, title, schedule_type,
            teacher_name, campus_id, $2::int, $3::date, $4::int, $5::int, $6::varchar,
            TRIM(COALESCE(SUBSTRING(note FROM '\\[HK\\s*\\d+\\]'), '') || ' Học bù buổi ' || TO_CHAR(specific_date, 'DD/MM/YYYY')), id
     FROM schedules WHERE id = $1 RETURNING id`,
    [s.id, v.dayOfWeek, v.specificDate, v.startPeriod, v.endPeriod, v.room]
  );
  await client.query(
    `INSERT INTO schedule_classes (schedule_id, class_name, faculty_major, cohort, curriculum_plan_id)
     SELECT $2::int, class_name, faculty_major, cohort, curriculum_plan_id FROM schedule_classes WHERE schedule_id = $1`,
    [s.id, rows[0].id]
  );
  return rows[0].id;
};
const slotOf = (v) => describeSlot({ date: v.specificDate, start: v.startPeriod, end: v.endPeriod, room: v.room });
const auditTarget = (s) => `${s.name} (#${s.id})`;
const auditDetails = (s, extra) => [`${s.className || `Chung khóa ${s.cohort || ''}`.trim()}, ${describeSlot(s)}`, extra].filter(Boolean).join(' | ');
const sentText = (n) => (n ? ` Đã gửi tin tới ${n} sinh viên.` : ' Buổi này chưa có sinh viên nào để báo.');

// body: { reason, makeup?: { specificDate, startPeriod, endPeriod, room } }
router.post('/admin/:id/cancel', requireAdmin, adminAction('báo nghỉ', async (req, res, id) => {
  const reason = cleanText(req.body?.reason, 300);
  if (!reason) throw new Refused(400, 'Vui lòng nhập lý do nghỉ!');
  const s = await readSession(pool, id);
  if (s.cancelled) throw new Refused(409, 'Buổi này đã được báo nghỉ rồi!');
  if (s.past) throw new Refused(400, 'Buổi này đã qua, không báo nghỉ được nữa!');
  const v = req.body.makeup ? await readMakeup(req.body.makeup, s) : null;
  const receivers = await studentsOfSession(id);
  const notice = {
    type: 'cancelled', scheduleId: id, title: `${s.type === 'exam' ? 'Hoãn thi' : 'Nghỉ học'}: ${s.name}`,
    body: `${describeSlot(s)}. Lý do: ${reason}. ${v ? `${s.type === 'exam' ? 'Thi lại lịch' : 'Học bù'}: ${slotOf(v)}.` : 'Lịch bù sẽ báo sau.'}`,
  };
  await inTransaction(async (client) => {
    // Khóa dòng: bấm trùng hoặc hai người cùng báo nghỉ thì chỉ một lần có hiệu lực, sinh viên chỉ nhận một tin
    if ((await readSession(client, id, true)).cancelled) throw new Refused(409, 'Buổi này đã được báo nghỉ rồi!');
    await client.query('UPDATE schedules SET cancelled_at = CURRENT_TIMESTAMP, cancel_reason = $2, cancelled_by = $3 WHERE id = $1', [id, reason, getAuthUserId(req)]);
    if (v) await insertMakeup(client, s, v);
    await saveNotices(client, receivers, notice);
  });
  sendNotices(req, receivers, notice);
  await logAdmin(req, 'BÁO NGHỈ BUỔI HỌC', auditTarget(s), auditDetails(s, `Lý do: ${reason}${v ? ` | Học bù: ${slotOf(v)}` : ''} | ${receivers.length} sinh viên`));
  res.json({ success: true, notified: receivers.length, message: `Đã báo nghỉ${v ? ' và xếp lịch bù' : ''}.${sentText(receivers.length)}` });
}));

// Thêm buổi bù cho buổi đã báo nghỉ (thường chốt ngày bù sau; buổi nghỉ đã qua vẫn thêm được)
router.post('/admin/:id/makeup', requireAdmin, adminAction('xếp lịch bù', async (req, res, id) => {
  const s = await readSession(pool, id);
  if (!s.cancelled) throw new Refused(409, 'Buổi này chưa báo nghỉ nên chưa cần học bù!');
  if ((await pool.query('SELECT 1 FROM schedules WHERE makeup_of = $1', [id])).rows.length) throw new Refused(409, 'Buổi này đã có lịch học bù!');
  const v = await readMakeup(req.body, s);
  const receivers = await studentsOfSession(id);
  const makeupId = await inTransaction(async (client) => {
    if (!(await readSession(client, id, true)).cancelled) throw new Refused(409, 'Buổi này vừa được mở lại, không cần học bù nữa!');
    const newId = await insertMakeup(client, s, v);
    await saveNotices(client, receivers, makeupNotice(s, v, newId));
    return newId;
  });
  sendNotices(req, receivers, makeupNotice(s, v, makeupId));
  await logAdmin(req, 'XẾP LỊCH HỌC BÙ', auditTarget(s), auditDetails(s, `Học bù: ${slotOf(v)} | ${receivers.length} sinh viên`));
  res.json({ success: true, id: makeupId, notified: receivers.length, message: `Đã xếp lịch bù.${sentText(receivers.length)}` });
}));
const makeupNotice = (s, v, scheduleId) => ({
  type: 'makeup', scheduleId, title: `${s.type === 'exam' ? 'Lịch thi mới' : 'Học bù'}: ${s.name}`, body: `${slotOf(v)}. Thay cho buổi nghỉ ngày ${formatViDate(s.date)}.`,
});

// Mở lại buổi đã báo nghỉ: buổi bù sắp tới không cần nữa nên bị gỡ; buổi bù đã dạy xong thì giữ
router.delete('/admin/:id/cancel', requireAdmin, adminAction('mở lại buổi học', async (req, res, id) => {
  const s = await readSession(pool, id);
  if (!s.cancelled) throw new Refused(409, 'Buổi này không ở trạng thái nghỉ!');
  if (s.past) throw new Refused(400, 'Buổi này đã qua, không mở lại được!');
  // Buổi bù lại bị nghỉ và có buổi bù khác -> gỡ cả chuỗi
  const chain = (await pool.query(
    `WITH RECURSIVE c AS (
       SELECT id, specific_date FROM schedules WHERE makeup_of = $1
       UNION ALL SELECT m.id, m.specific_date FROM schedules m JOIN c ON m.makeup_of = c.id
     ) SELECT id FROM c WHERE specific_date >= ${TODAY_VN}`,
    [id]
  )).rows.map((r) => r.id);
  const v = { specificDate: s.date, startPeriod: s.start, endPeriod: s.end, room: s.room, teacherName: s.teacher || DEFAULT_TEACHER };
  const conflict = (await findScheduleConflict(v, [id, ...chain], false)) || (await findBusyClass(v, await classesOf(s), [id, ...chain]));
  // Lịch nhập từ Excel có thể đã trùng sẵn từ trước khi báo nghỉ, nên chỉ hỏi lại chứ không chặn hẳn
  if (conflict && req.query.force !== '1') {
    return res.status(409).json({ success: false, requireConfirmation: true, message: `Giờ này đang có lịch khác. ${conflict}` });
  }
  const receivers = await studentsOfSession(id);
  const notice = {
    type: 'restored', scheduleId: id, title: `${s.type === 'exam' ? 'Vẫn thi như cũ' : 'Vẫn học như cũ'}: ${s.name}`,
    body: `${describeSlot(s)}. Tin báo nghỉ trước đó không còn hiệu lực${chain.length ? ', buổi học bù đã hủy' : ''}.`,
  };
  await inTransaction(async (client) => {
    if (!(await readSession(client, id, true)).cancelled) throw new Refused(409, 'Buổi này đã được mở lại rồi!');
    await client.query('DELETE FROM schedules WHERE id = ANY($1::int[])', [chain]);
    await client.query('UPDATE schedules SET makeup_of = NULL WHERE makeup_of = $1', [id]);
    await client.query('UPDATE schedules SET cancelled_at = NULL, cancel_reason = NULL, cancelled_by = NULL WHERE id = $1', [id]);
    await saveNotices(client, receivers, notice);
  });
  sendNotices(req, receivers, notice);
  await logAdmin(req, 'MỞ LẠI BUỔI HỌC', auditTarget(s), auditDetails(s, `${chain.length ? 'Đã gỡ buổi học bù | ' : ''}${receivers.length} sinh viên`));
  res.json({ success: true, notified: receivers.length, message: `Đã mở lại buổi học${chain.length ? ' và gỡ buổi học bù' : ''}.${sentText(receivers.length)}` });
}));

router.delete('/admin/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Mã lịch không hợp lệ!' });
  }
  try {
    // [NGHI1] Xóa buổi học bù sắp tới thì báo cho sinh viên (họ đã nhận tin học bù trước đó)
    const makeup = (await pool.query(
      `SELECT ${SESSION_COLUMNS} FROM schedules s LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id
       WHERE s.id = $1 AND s.schedule_scope = 'academic' AND s.makeup_of IS NOT NULL AND s.cancelled_at IS NULL AND s.specific_date >= ${TODAY_VN}`,
      [id]
    )).rows[0];
    const notice = makeup ? { type: 'makeup', scheduleId: null, title: `Hủy buổi học bù: ${makeup.name}`, body: `Buổi học bù ${describeSlot(makeup)} đã bị hủy.` } : null;
    const receivers = notice ? await studentsOfSession(id) : [];
    const rowCount = await inTransaction(async (client) => {
      const r = await client.query(`DELETE FROM schedules WHERE id = $1 AND schedule_scope = 'academic'`, [id]);
      if (r.rowCount && notice) await saveNotices(client, receivers, notice);
      return r.rowCount;
    });
    if (rowCount === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch (có thể đã bị xóa)!' });
    if (notice) sendNotices(req, receivers, { ...notice, scheduleId: id });
    res.json({ success: true, message: 'Đã xóa lịch khỏi hệ thống!' });
  } catch (err) {
    console.error('Lỗi schedules.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// =============================================================================
// 7. THUẬT TOÁN TỐI ƯU WRR (100% DỮ LIỆU ĐỘNG TỪ CSDL, KHÔNG FIX CỨNG)
// =============================================================================
// routes/schedules.routes.js - Mục 7: TỐI ƯU HÓA LỊCH WRR VÀ NÉ TRÙNG LỊCH CHÍNH KHÓA

// [TC1] Trả về hàm (tên môn) -> số tín chỉ. Hợp lệ: số nguyên 1..10, ngoài khoảng đó coi như không có.
const DEFAULT_CREDITS = 3;
const validCredits = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;
};
async function resolveSubjectCredits(rawSubjects, subjectNames, user) {
  // 1. Client gửi kèm số tín chỉ trong object môn học
  const fromClient = [];
  if (Array.isArray(rawSubjects)) {
    for (const s of rawSubjects) {
      if (!s || typeof s !== 'object') continue;
      const name = s.subject_name || s.name || s.subject;
      const c = validCredits(s.credits);
      if (name && c) fromClient.push({ name, credits: c });
    }
  }
  // 2. Khung CTĐT: lọc sơ bộ theo tên (không phân biệt hoa thường), xếp hạng theo độ khớp với lớp/ngành/khóa của SV
  let rows = [];
  const keys = [...new Set(subjectNames.map((n) => String(n).trim().toLowerCase()).filter(Boolean))];
  if (keys.length > 0) {
    rows = (await pool.query(
      `SELECT subject_name, credits, class_name, major_name, cohort FROM curriculum_plans
       WHERE LOWER(TRIM(subject_name)) = ANY($1::text[])`,
      [keys]
    ).catch(() => ({ rows: [] }))).rows;
  }
  const cls = String(user?.class_name || '').trim().toLowerCase();
  const major = String(user?.faculty || '').trim().toLowerCase();
  const ck = cohortKey(user?.cohort);
  const rank = (r) => {
    if (cls && String(r.class_name || '').trim().toLowerCase() === cls) return 0;
    const sameMajor = major && String(r.major_name || '').trim().toLowerCase() === major;
    if (sameMajor && ck && cohortKey(r.cohort) === ck) return 1;
    if (sameMajor) return 2;
    return 3;
  };
  return (sub) => {
    const c = fromClient.find((x) => sameSubject(x.name, sub));
    if (c) return c.credits;
    const best = rows
      .filter((r) => sameSubject(r.subject_name, sub) && validCredits(r.credits))
      .sort((a, b) => rank(a) - rank(b))[0];
    return best ? Number(best.credits) : DEFAULT_CREDITS;
  };
}

router.post(['/generate-wrr-plan', '/timelines/generate-wrr-plan'], requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Cần đăng nhập để tạo lịch trình!' });
  }

  try {
    // 1. LẤY HỒ SƠ SINH VIÊN
    const userRes = await pool.query(
      `SELECT id, student_code, faculty, class_name, cohort FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ người dùng!' });
    }

    // 2. GPA & MỤC TIÊU
    const gpaRes = await pool.query(
      `SELECT 
         COALESCE(ROUND(SUM(grade_number * credits) / NULLIF(SUM(credits), 0), 2), 3.0) AS current_gpa,
         COALESCE(MAX(semester_learned), 1) AS max_semester
       FROM student_course_grades 
       WHERE user_id = $1`,
      [userId]
    );

    const currentGpa = Number(gpaRes.rows[0]?.current_gpa || 3.0);
    const goalLevel = req.body.goalLevel || 'HocBong';
    const dailyPace = Number(req.body.dailyPace) || 15;

    // 3. DANH SÁCH MÔN CẦN TỰ HỌC / LÀM BÀI TẬP
    let targetSubjects = [];
    if (Array.isArray(req.body.subjects) && req.body.subjects.length > 0) {
      targetSubjects = req.body.subjects.map(s => typeof s === 'object' ? (s.subject_name || s.name || s.subject) : String(s)).filter(Boolean);
    }

    if (targetSubjects.length === 0) {
      // Ưu tiên lấy các môn đang có trong thời khóa biểu chính khóa của sinh viên
      // [SC4] Chỉ lịch của đúng lớp SV (đã duyệt) + lịch cá nhân, không lấy lịch mọi lớp cùng ngành
      const own = await ownScheduleFilter(userId);
      const scheduleSubs = await pool.query(
        `SELECT DISTINCT ${own.titleSql} AS title FROM schedules sch
         LEFT JOIN curriculum_plans cp ON cp.id = sch.curriculum_plan_id
         WHERE ${own.sql}
           AND sch.specific_date >= CURRENT_DATE - INTERVAL '14 days' 
         LIMIT 4`,
        own.params
      ).catch(() => ({ rows: [] }));

      if (scheduleSubs.rows.length > 0) {
        targetSubjects = scheduleSubs.rows.map(r => r.title);
      } else {
        targetSubjects = ["Blockchain căn bản", "Cơ sở dữ liệu", "Phân tích và thiết kế HTTT"];
      }
    }

    // 4. CHUẨN BỊ PAYLOAD CHO THUẬT TOÁN SWRR
    // [RB-4] Trước đây gửi cố định quiz_total = 0, quiz_correct = 0, is_near_exam = false: WRR không nhận dữ liệu thật.
    // Nay lấy từ bộ nhớ làm việc của cố vấn (kết quả làm bài 14 ngày, lịch thi 7 ngày tới) và trọng số do luật tính.
    let ruleFacts = null;
    let ruleResult = null;
    try {
      ruleFacts = await buildFacts(userId, { subjects: targetSubjects, targetGoal: goalLevel });
      ruleResult = runRules(ruleFacts);
    } catch (e) {
      console.warn('[RB-4] Không tính được sự kiện học tập:', e.message);
    }
    const factOf = (sub) => ruleFacts?.subjects.find((x) => sameSubject(x.name, sub)) || null;
    const weightOf = (sub) => ruleResult?.weights.find((w) => sameSubject(w.subject, sub))?.weight || 1;
    // [TC1] Số tín chỉ thật của từng môn (2/3/4…) cho thành phần 0,7·C của trọng số WRR.
    // Trước đây gửi cố định credits = 3 cho mọi môn. Thứ tự lấy: số tín chỉ client gửi kèm môn (nếu hợp lệ)
    // -> khung CTĐT (ưu tiên đúng lớp, rồi đúng ngành + khóa, rồi bất kỳ) -> mặc định 3.
    const creditsOf = await resolveSubjectCredits(req.body.subjects, targetSubjects, userRes.rows[0]);
    const payloadSubjects = targetSubjects.map(sub => {
      const f = factOf(sub);
      return {
        subject_name: sub,
        credits: creditsOf(sub),
        quiz_total: f ? f.attempts14 : 0,
        quiz_correct: f ? f.correct14 : 0,
        is_near_exam: Boolean(f && f.daysToExam !== null && f.daysToExam <= 7),
        user_level: req.body.subjectLevels?.[sub] || 'medium'
      };
    });

    // 5. GỌI PYTHON MICROSERVICE
    let pyData = null;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const pyResponse = await fetch(`${WRR_SERVICE_URL}/api/schedule/wrr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjects: payloadSubjects,
          total_days: 28,
          goal_level: goalLevel,
          current_gpa: currentGpa,
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (pyResponse.ok) {
        pyData = await pyResponse.json();
      }
    } catch (e) {
      console.warn("Lỗi kết nối Python WRR, chuyển sang xếp lịch dự phòng:", e.message);
    }

    // Fallback nếu Python microservice chưa kịp hồi đáp
    // [RB-4] Xoay vòng CÓ TRỌNG SỐ (smooth weighted round-robin) theo trọng số của luật thay vì chia đều:
    // môn sắp thi / làm sai nhiều được xếp nhiều ca hơn, nhưng các môn vẫn đan xen nhau.
    if (!pyData || !pyData.schedule_plan) {
      const slotsPerDay = goalLevel === 'HocBong' ? 3 : 2;
      const flatList = [];
      const w = payloadSubjects.map((p) => weightOf(p.subject_name));
      const totalW = w.reduce((a, b) => a + b, 0);
      const cur = w.map(() => 0);
      const nextSubject = () => {
        let best = 0;
        for (let i = 0; i < w.length; i++) {
          cur[i] += w[i];
          if (cur[i] > cur[best]) best = i;
        }
        cur[best] -= totalW;
        return payloadSubjects[best].subject_name;
      };

      for (let day = 0; day < 28; day++) {
        for (let slot = 0; slot < slotsPerDay; slot++) {
          const sub = nextSubject();
          const task_type = slot === 0 ? 'doc_study' : slot === 1 ? 'quiz' : 'flashcard';
          const title = slot === 0 ? `Nghiên cứu giáo trình: ${sub}` : slot === 1 ? `Luyện đề trắc nghiệm: ${sub}` : `Ôn thuật ngữ then chốt: ${sub}`;
          flatList.push({
            day_offset: day,
            subject: sub,
            task_type,
            title,
            slot_index: slot
          });
        }
      }

      pyData = {
        success: true,
        weights: payloadSubjects.map(s => ({ subject: s.subject_name, weight: weightOf(s.subject_name) })),
        schedule_plan: flatList
      };
    }

    // 6. XÁC ĐỊNH MỐC NGÀY BẮT ĐẦU CHÍNH XÁC (KHỚP VỚI THỨ 2 TUẦN NÀY)
    let startDateObj;
    if (req.body.startDate && /^\d{4}-\d{2}-\d{2}$/.test(req.body.startDate)) {
      const [y, m, d] = req.body.startDate.split('-').map(Number);
      startDateObj = new Date(y, m - 1, d);
    } else {
      const now = new Date();
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      startDateObj = new Date(now.setDate(diff));
    }

    // Xóa lịch cũ của chu kỳ này để nạp lịch mới tối ưu
    await pool.query(`DELETE FROM learning_timelines WHERE user_id = $1`, [userId]).catch(() => {});

    // 7. LẤY TOÀN BỘ LỊCH HỌC CHÍNH KHÓA ĐỂ NÉ TRÙNG GIỜ
    // [SC4] Né trùng giờ theo lịch của đúng lớp SV, không né lịch của lớp khác cùng ngành
    const ownSch = await ownScheduleFilter(userId);
    const classSchedulesRes = await pool.query(
      `SELECT TO_CHAR(sch.specific_date, 'YYYY-MM-DD') AS date, sch.start_period, sch.end_period 
       FROM schedules sch
       WHERE ${ownSch.sql}
         AND sch.cancelled_at IS NULL -- [NGHI1] buổi nghỉ thì giờ đó rảnh để tự học
         AND sch.specific_date IS NOT NULL`,
      ownSch.params
    ).catch(() => ({ rows: [] }));

    const classScheduleMap = new Set();
    classSchedulesRes.rows.forEach(r => {
      classScheduleMap.add(`${r.date}_morning`);
      classScheduleMap.add(`${r.date}_afternoon`);
    });

    // Các khung giờ tự học rèn luyện
    const eveningSlots = ['19:30 - 20:15', '20:30 - 21:15', '21:30 - 22:15'];
    const freeDaySlots = ['08:00 - 08:45', '14:30 - 15:15', '19:30 - 20:15'];

    let tasksToProcess = Array.isArray(pyData.schedule_plan) ? pyData.schedule_plan : [];
    if (tasksToProcess.length > 0 && Array.isArray(tasksToProcess[0])) {
      tasksToProcess = tasksToProcess.flat();
    }

    const insertedRows = [];

    for (const task of tasksToProcess) {
      const offset = Number(task.day_offset) || 0;
      const slotIdx = Number(task.slot_index) || 0;

      const targetDate = new Date(startDateObj);
      targetDate.setDate(startDateObj.getDate() + offset);

      const y = targetDate.getFullYear();
      const m = String(targetDate.getMonth() + 1).padStart(2, '0');
      const d = String(targetDate.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;

      // Né lịch học: Nếu ngày đó có lịch chính khóa thì xếp ca tự học vào buổi tối
      const hasClassToday = classScheduleMap.has(`${dateStr}_morning`) || classScheduleMap.has(`${dateStr}_afternoon`);
      const assignedTimeSlot = hasClassToday 
        ? eveningSlots[slotIdx % eveningSlots.length] 
        : freeDaySlots[slotIdx % freeDaySlots.length];

      const description =
        task.task_type === 'doc_study'
          ? `Đọc hiểu kiến thức nền tảng & slide lý thuyết`
          : task.task_type === 'quiz'
          ? `Thực hành làm đề trắc nghiệm củng cố kiến thức`
          : `Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi`;

      const actionTarget = task.task_type === 'doc_study' ? 'docs' : 'tasks';

      const insertRes = await pool.query(
        `INSERT INTO learning_timelines 
         (user_id, subject, goal_level, timeline_date, time_slot, task_type, title, description, duration_minutes, is_completed, action_target)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10)
         RETURNING id, subject, goal_level AS "goalLevel", TO_CHAR(timeline_date, 'YYYY-MM-DD') AS "timelineDate",
                   time_slot AS "timeSlot", task_type AS "taskType", title, description,
                   duration_minutes AS "durationMinutes", is_completed AS "isCompleted", action_target AS "actionTarget"`,
        [
          userId,
          task.subject,
          goalLevel,
          dateStr,
          assignedTimeSlot,
          task.task_type,
          task.title,
          description,
          dailyPace,
          actionTarget,
        ]
      );

      if (insertRes.rows && insertRes.rows[0]) {
        insertedRows.push(insertRes.rows[0]);
      }
    }

    res.json({
      success: true,
      algorithm: 'Smooth Weighted Round Robin (SWRR)',
      totalInserted: insertedRows.length,
      data: insertedRows,
    });
  } catch (err) {
    console.error('Lỗi controller /generate-wrr-plan:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err, 'Lỗi máy chủ, vui lòng thử lại!') });
  }
});

// =============================================================================
// 8. ĐIỂM DANH STREAK & LEADERBOARD
// =============================================================================
router.get('/streak/:userId', async (req, res) => {
  const userId = await resolveUserId(req);
  if (!userId) return res.json({ success: true, current_streak: 1, longest_streak: 1, xp_points: 20 });

  try {
    const query = `SELECT current_streak, longest_streak, xp_points, last_active_date FROM users WHERE id = $1`;
    const result = await pool.query(query, [userId]).catch(() => ({ rows: [] }));

    if (result.rows.length === 0) {
      return res.json({ success: true, current_streak: 1, longest_streak: 1, xp_points: 20, last_completed_date: null });
    }

    const userData = result.rows[0];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (userData.last_active_date) {
      const lastDate = new Date(userData.last_active_date);
      lastDate.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((today - lastDate) / (1000 * 60 * 60 * 24));

      if (diffDays > 1) {
        await pool.query(`UPDATE users SET current_streak = 0 WHERE id = $1`, [userId]).catch(() => {});
        userData.current_streak = 0;
      }
    }

    res.json({
      success: true,
      current_streak: userData.current_streak || 1,
      longest_streak: userData.longest_streak || 1,
      xp_points: userData.xp_points || 20,
      last_completed_date: userData.last_active_date,
    });
  } catch (error) {
    res.json({ success: true, current_streak: 1, longest_streak: 1, xp_points: 20 });
  }
});

router.post('/streak/complete', requireUser, async (req, res) => {
  const userId = await resolveUserId(req);
  if (!userId) return res.status(401).json({ success: false, message: 'Cần đăng nhập' });

  try {
    const checkResult = await pool.query(`SELECT id, current_streak, longest_streak, xp_points, last_active_date FROM users WHERE id = $1`, [userId]);
    if (checkResult.rows.length === 0) return res.status(404).json({ success: false, message: 'User không tồn tại' });

    const u = checkResult.rows[0];
    const todayStr = formatLocalDate();

    const lastDate = u.last_active_date ? new Date(u.last_active_date) : null;
    if (lastDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      lastDate.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((today - lastDate) / (1000 * 60 * 60 * 24));
      if (diffDays === 0) {
        return res.json({ success: true, streak: u, message: 'Đã điểm danh hôm nay' });
      }
    }

    let newStreak = (lastDate && Math.floor((new Date() - lastDate) / (1000 * 60 * 60 * 24)) === 1) ? Number(u.current_streak) + 1 : 1;
    let newLongest = Math.max(newStreak, Number(u.longest_streak || 0));

    const updateRes = await pool.query(
      `UPDATE users 
       SET current_streak = $1, longest_streak = $2, xp_points = COALESCE(xp_points, 0) + 20, last_active_date = $3
       WHERE id = $4
       RETURNING current_streak, longest_streak, xp_points, last_active_date`,
      [newStreak, newLongest, todayStr, userId]
    );

    await pool.query(
      `INSERT INTO streak_logs (user_id, activity_date, xp_earned) VALUES ($1, $2, 20)
       ON CONFLICT (user_id, activity_date) DO NOTHING`,
      [userId, todayStr]
    ).catch(() => {});

    return res.json({ success: true, streak: updateRes.rows[0] });
  } catch (error) {
    res.json({ success: true, streak: { current_streak: 1, xp_points: 20 } });
  }
});

module.exports = router;