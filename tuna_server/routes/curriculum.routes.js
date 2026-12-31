// routes/curriculum.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { splitCohorts, isAllCohorts } = require('../rules/facts'); // [KH2]
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const multer = require('multer');
const xlsx = require('xlsx');

const { requireAdmin } = require('../middlewares/auth');
const { snapshotLinks, relinkSchedules, adoptOrphans } = require('../utils/planLinks'); // [CT5]

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(xlsx|xls|csv)$/i.test(file.originalname || '');
    cb(ok ? null : new Error('Chỉ chấp nhận file Excel (.xlsx, .xls, .csv)!'), ok);
  },
});

// [CT4] Khung CTĐT quản lý theo NGÀNH + KHÓA (các lớp cùng khóa học chung khung), nhưng vẫn lưu mỗi lớp 1 bản
// để TKB / điểm / hồ sơ SV tra theo lớp như cũ. Các hàm dưới đây tìm mọi lớp của 1 khóa và điều kiện "cùng môn".
const cohortDigits = (c) => String(c || '').replace(/\D/g, '').slice(-2);
const COHORT_KEY_EXPR = (col) => `RIGHT(regexp_replace(COALESCE(${col}, ''), '[^0-9]', '', 'g'), 2)`;

// Lớp của ngành + khóa: lớp đã có khung CTĐT + lớp của SV đã duyệt (lớp mới chưa có khung vẫn được nạp)
const classesOfCohort = async (db, major, cohort) => {
  const key = cohortDigits(cohort);
  if (!major || !key) return [];
  const { rows } = await db.query(
    `SELECT TRIM(class_name) AS c FROM curriculum_plans
      WHERE major_name = $1 AND ${COHORT_KEY_EXPR('cohort')} = $2
        AND class_name IS NOT NULL AND TRIM(class_name) NOT IN ('', 'Chưa xếp lớp')
     UNION
     SELECT TRIM(class_name) FROM users
      WHERE role = 'student' AND faculty = $1 AND ${COHORT_KEY_EXPR('cohort')} = $2 AND verification_status = 'approved'
        AND class_name IS NOT NULL AND TRIM(class_name) <> ''
     ORDER BY 1`,
    [major, key]
  );
  return rows.map((r) => r.c);
};

// Mọi dòng "cùng môn" với dòng id: cùng ngành, cùng khóa, cùng học kỳ, cùng mã môn (đúng nhóm mà GET / gộp lại)
const SAME_SUBJECT_WHERE = `major_name = $1 AND ${COHORT_KEY_EXPR('cohort')} = $2 AND semester_index = $3
  AND COALESCE(subject_code, subject_name) = $4`;
const sameSubjectParams = (row) => [row.major_name, cohortDigits(row.cohort), row.semester_index, row.subject_code || row.subject_name];

// =============================================================================
// 1. ROUTE LẤY DANH MỤC NGÀNH, KHÓA, LỚP (GOM NHÓM CHUẨN XÁC)
// =============================================================================
router.get('/meta-options', async (req, res) => {
  try {
    const [majorsRes, classesRes, cohortsRes] = await Promise.all([
      // Chỉ đọc từ bảng quản lý ngành, lấy luôn số kỳ/năm
      pool.query(`
        SELECT major_name, major_code, applied_cohort, COALESCE(semesters_per_year, 3) AS semesters_per_year
        FROM faculty_majors 
        WHERE major_name IS NOT NULL AND major_name <> ''
        ORDER BY major_name ASC
      `),
      pool.query(`
        SELECT DISTINCT class_name 
        FROM curriculum_plans 
        WHERE class_name IS NOT NULL AND class_name <> '' 
        ORDER BY class_name ASC
      `),
      // [CT3] ALL = mọi khóa đang mở trong Quản lý khóa (giống trang Thời khóa biểu - SC5)
      pool.query(`SELECT cohort_code FROM academic_cohorts WHERE is_active = TRUE ORDER BY admission_year ASC`)
    ]);
    const activeCohortCodes = cohortsRes.rows.map((c) => c.cohort_code).filter(Boolean);

    // Gom nhóm khóa và cấu hình theo từng ngành
    const majorMap = {};
    majorsRes.rows.forEach(r => {
      const mName = r.major_name.trim();
      const mCode = r.major_code;
      
      if (!majorMap[mName]) {
        majorMap[mName] = {
          code: mCode,
          semestersPerYear: r.semesters_per_year,
          cohorts: []
        };
      }
      
      // [KH2] applied_cohort có thể là danh sách "K22, K23"; [CT3] ALL = mọi khóa đang mở
      const list = isAllCohorts(r.applied_cohort) ? activeCohortCodes : splitCohorts(r.applied_cohort);
      list.forEach((c) => {
        if (!majorMap[mName].cohorts.includes(c)) majorMap[mName].cohorts.push(c);
      });
    });

    const classes = classesRes.rows.map(r => r.class_name);

    res.json({
      success: true,
      data: {
        majorMap,
        classes
      }
    });
  } catch (error) {
    console.error("Lỗi truy vấn meta-options:", error.message);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// =============================================================================
// 2. ROUTE LẤY DANH SÁCH HỌC PHẦN (KHÔNG LẤY FALLBACK RÁC)
// =============================================================================
router.get('/', async (req, res) => {
  try {
    const { className, major, cohort, semester, year } = req.query;
    let query = `SELECT * FROM curriculum_plans WHERE 1=1`;
    const params = [];

    if (className && className !== 'all') {
      params.push(className.trim());
      query += ` AND class_name = $${params.length}`;
    } else if (major && major !== 'all') {
      params.push(`%${major.trim()}%`);
      query += ` AND major_name ILIKE $${params.length}`;
    }

    if (cohort && cohort !== 'all') {
      // Bóc tách 2 số cuối để tìm đúng khóa
      const shortCohort = cohort.replace(/[^0-9]/g, '').slice(-2);
      if (shortCohort) {
        params.push(`%${shortCohort}%`);
        query += ` AND cohort ILIKE $${params.length}`;
      }
    }

    // Lọc theo target_semester_index
    let targetSemIndex = null;
    if (year && semester && semester !== 'all') {
      // Truy vấn số kỳ/năm của ngành đang chọn để tính đúng Index
      let spY = 3;
      if (major && major !== 'all') {
        const checkMajor = await pool.query(`SELECT COALESCE(semesters_per_year, 3) as spy FROM faculty_majors WHERE major_name = $1 LIMIT 1`, [major]);
        if (checkMajor.rows.length > 0) spY = checkMajor.rows[0].spy;
      }
      targetSemIndex = (parseInt(year) - 1) * spY + parseInt(semester);
    } else if (semester && semester !== 'all') {
      targetSemIndex = parseInt(semester);
    }

    if (targetSemIndex !== null && !isNaN(targetSemIndex)) {
      params.push(targetSemIndex);
      query += ` AND semester_index = $${params.length}`;
    }

    // [CT3] "Tất cả các lớp": một khóa có nhiều lớp (HTTT2311, HTTT2312) dùng chung khung -> mỗi môn chỉ hiện 1 lần,
    // kèm class_count = số lớp đang có môn đó (dòng đại diện là dòng id nhỏ nhất)
    const allClasses = !className || className === 'all';
    if (allClasses) {
      query = `SELECT * FROM (
          SELECT DISTINCT ON (semester_index, COALESCE(subject_code, subject_name)) g.*
          FROM (SELECT *, COUNT(*) OVER (PARTITION BY semester_index, COALESCE(subject_code, subject_name))::int AS class_count
                FROM (${query}) base) g
          ORDER BY semester_index, COALESCE(subject_code, subject_name), id
        ) d`;
    }
    query += ` ORDER BY semester_index ASC, id ASC`;
    const result = await pool.query(query, params);

    res.json({ success: true, total: result.rows.length, data: result.rows });
  } catch (error) {
    console.error('Lỗi curriculum.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// =============================================================================
// 3. ROUTE UPLOAD EXCEL (ÉP BUỘC DỮ LIỆU TỪ GIAO DIỆN CHUẨN XÁC)
// =============================================================================
router.post('/upload-excel', requireAdmin, pool.keepScope(upload.single('file')), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Vui lòng chọn file Excel!' });

    const { target_major, target_cohort, target_class } = req.body;
    if (!target_major || !target_cohort) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin Ngành hoặc Khóa tuyển sinh!' });
    }

    // Lấy thông tin chuẩn từ CSDL theo tên ngành
    const majorCheck = await pool.query(
      `SELECT major_code, COALESCE(semesters_per_year, 3) as spy FROM faculty_majors WHERE major_name = $1 LIMIT 1`,
      [target_major.trim()]
    );
    if (majorCheck.rows.length === 0) {
      return res.status(400).json({ success: false, message: `Ngành "${target_major}" chưa tồn tại trong Quản Lý Ngành!` });
    }
    
    const majorCode = majorCheck.rows[0].major_code;
    // [CT4] Không chọn lớp -> nạp cho mọi lớp của khóa (trước đây lưu vào lớp ảo "Chưa xếp lớp", SV không thấy)
    const oneClass = target_class && target_class !== 'all' ? target_class.trim() : null;

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });


    let currentYear = '2025-2026';
    let currentSemIdx = 1;
    let currentSemName = 'Học kỳ 1';
    const parsedSubjects = [];

    for (let i = 0; i < rawData.length; i++) {
      const row = rawData[i];
      if (!row || row.length === 0) continue;

      const col0 = String(row[0] || '').trim();
      const col1 = String(row[1] || '').trim();
      const col2 = String(row[2] || '').trim();

      if (col0.toUpperCase().includes('HỌC KỲ') && col0.toUpperCase().includes('NĂM HỌC')) {
        const m = col0.match(/\d{4}-\d{4}/);
        if (m) currentYear = m[0];
      } else if (col0.startsWith('Học kỳ')) {
        currentSemName = col0;
        const m = col0.match(/\d+/);
        if (m) currentSemIdx = parseInt(m[0]);
      } else if (col1 && col1 !== 'Mã HP' && col2 && col2 !== 'Tên HP' && !col2.startsWith('Tổng') && col1.length >= 4) {
        
        const struct = String(row[3] || '3(3,0,0)').trim();
        const mandatoryCredit = row[4];
        const electiveCredit = row[5];
        const isElective = electiveCredit && !mandatoryCredit;
        const credits = parseInt(mandatoryCredit || electiveCredit || 3);
        const prereq = String(row[6] || '').trim();

        parsedSubjects.push({
          majorCode: majorCode,
          majorName: target_major.trim(),
          cohort: target_cohort.trim(),
          academicYear: currentYear,
          semesterIndex: currentSemIdx,
          semesterName: currentSemName,
          subjectCode: col1,
          subjectName: col2,
          creditsStructure: struct,
          credits,
          subjectType: isElective ? 'elective' : 'mandatory',
          prerequisite: prereq,
        });
      }
    }

    // [CT4] File không có học phần nào thì dừng, KHÔNG xóa khung cũ
    if (parsedSubjects.length === 0) {
      return res.status(400).json({ success: false, message: 'Không đọc được học phần nào trong file. Khung CTĐT hiện tại được giữ nguyên.' });
    }

    const targetClasses = oneClass ? [oneClass] : await classesOfCohort(pool, target_major.trim(), target_cohort.trim());
    const classList = targetClasses.length ? targetClasses : [null]; // khóa chưa có lớp nào -> 1 bản chung không ghi lớp

    const client = await pool.connect();
    let relinked = 0;
    const lostSubjects = new Set();
    try {
      await client.query('BEGIN');
      for (const cls of classList) {
        // Xóa khung cũ của lớp (hoặc bản chung của khóa) rồi nạp mới đè lên
        const planWhere = cls ? 'cp.class_name = $1' : 'cp.class_name IS NULL AND cp.major_name = $1 AND cp.cohort = $2';
        const planParams = cls ? [cls] : [target_major.trim(), target_cohort.trim()];
        const links = await snapshotLinks(client, planWhere, planParams); // [CT5]
        await client.query(`DELETE FROM curriculum_plans cp WHERE ${planWhere}`, planParams);
        for (const s of parsedSubjects) {
          await client.query(`
            INSERT INTO curriculum_plans 
            (major_code, major_name, cohort, class_name, academic_year, semester_index, semester_name, 
             subject_code, subject_name, credits_structure, credits, subject_type, prerequisite)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            ON CONFLICT ON CONSTRAINT curriculum_plans_school_record_key DO NOTHING
          `, [
            s.majorCode, s.majorName, s.cohort, cls, s.academicYear,
            s.semesterIndex, s.semesterName, s.subjectCode, s.subjectName,
            s.creditsStructure, s.credits, s.subjectType, s.prerequisite
          ]);
        }
        // [CT5] Nối lại các buổi học vào khung mới trong cùng giao dịch
        const plans = (await client.query(`SELECT cp.id, cp.subject_code, cp.semester_index FROM curriculum_plans cp WHERE ${planWhere}`, planParams)).rows;
        const r = await relinkSchedules(client, links, plans);
        relinked += r.relinked + (await adoptOrphans(client, cls));
        r.lost.forEach((n) => lostSubjects.add(n));
      }
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    const clsText = classList[0] ? ` (${classList.length} lớp: ${classList.join(', ')})` : '';
    res.json({
      success: true,
      classCount: classList.filter(Boolean).length,
      relinked,
      lostSubjects: [...lostSubjects],
      message: `Đã nạp thành công ${parsedSubjects.length} học phần cho ${target_major} - ${target_cohort}${clsText}!${
        lostSubjects.size ? ` Lưu ý: ${[...lostSubjects].slice(0, 5).join(', ')}${lostSubjects.size > 5 ? '…' : ''} không còn trong khung nhưng vẫn có lịch học (lịch được giữ nguyên).` : ''}`,
    });
  } catch (err) {
    console.error('Lỗi curriculum.routes:', err);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err, 'Lỗi nạp file, vui lòng thử lại!') });
  }
});

// =============================================================================
// 4. ROUTE THÊM MỚI HỌC PHẦN THỦ CÔNG
// =============================================================================
router.post('/subject', requireAdmin, async (req, res) => {
  try {
    const {
      major_name,
      cohort,
      class_name,
      semester_index,
      semester_name,
      subject_code,
      subject_name,
      credits_structure,
      credits,
      subject_type,
      prerequisite,
    } = req.body;

    if (!subject_code?.trim() || !subject_name?.trim()) return res.status(400).json({ success: false, message: 'Mã và tên học phần là bắt buộc!' });
    if (!major_name?.trim() || !cohort?.trim()) return res.status(400).json({ success: false, message: 'Vui lòng chọn đầy đủ Ngành và Khóa học!' });

    const semIdx = parseInt(semester_index, 10);
    if (isNaN(semIdx) || semIdx < 1 || semIdx > 16) return res.status(400).json({ success: false, message: 'Học kỳ không hợp lệ!' });

    const majorRes = await pool.query(
      `SELECT major_code, COALESCE(semesters_per_year, 3) as spy FROM faculty_majors WHERE major_name = $1 LIMIT 1`,
      [major_name.trim()]
    );
    const resolvedMajorCode = majorRes.rows[0]?.major_code || major_name.trim();
    const semestersPerYear = majorRes.rows[0]?.spy || 3;

    const cohortRes = await pool.query(
      `SELECT admission_year FROM academic_cohorts WHERE cohort_code = $1 LIMIT 1`,
      [cohort.trim()]
    );

    let calculatedAcademicYear = req.body.academic_year?.trim();
    if (!calculatedAcademicYear) {
      const admissionYear = cohortRes.rows[0]?.admission_year || parseInt(cohort.replace(/\D/g, ''), 10) + 2000;
      const yearOffset = Math.floor((semIdx - 1) / semestersPerYear);
      const startYear = admissionYear ? admissionYear + yearOffset : new Date().getFullYear();
      calculatedAcademicYear = `${startYear}-${startYear + 1}`;
    }

    const cleanCredits = Number(credits);
    const finalClassName = class_name && class_name !== 'all' ? class_name.trim() : null;
    const finalSemName = semester_name?.trim() || `Học kỳ ${semIdx}`;
    const finalStructure = credits_structure?.trim() || `${cleanCredits}(${cleanCredits},0,0)`;

    // [CT4] Không chọn lớp -> thêm môn cho mọi lớp của khóa (trước đây tạo 1 dòng không ghi lớp, SV của lớp không thấy)
    const targetClasses = finalClassName ? [finalClassName] : await classesOfCohort(pool, major_name.trim(), cohort.trim());
    const classList = targetClasses.length ? targetClasses : [null];
    const client = await pool.connect();
    let result;
    try {
      await client.query('BEGIN');
      for (const cls of classList) {
        const r = await client.query(
          `INSERT INTO curriculum_plans 
           (major_code, major_name, cohort, class_name, academic_year, semester_index, semester_name, 
            subject_code, subject_name, credits_structure, credits, subject_type, prerequisite)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           ON CONFLICT ON CONSTRAINT curriculum_plans_school_record_key
           DO UPDATE SET 
              subject_name = EXCLUDED.subject_name,
              credits_structure = EXCLUDED.credits_structure,
              credits = EXCLUDED.credits,
              subject_type = EXCLUDED.subject_type,
              prerequisite = EXCLUDED.prerequisite,
              academic_year = EXCLUDED.academic_year
           RETURNING *`,
          [
            resolvedMajorCode,
            major_name.trim(),
            cohort.trim(),
            cls,
            calculatedAcademicYear,
            semIdx,
            finalSemName,
            subject_code.trim(),
            subject_name.trim(),
            finalStructure,
            cleanCredits,
            subject_type,
            prerequisite?.trim() || null,
          ]
        );
        if (!result) result = r;
      }
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    const n = classList.filter(Boolean).length;
    res.json({ success: true, classCount: n, message: n > 1 ? `Đã lưu học phần cho ${n} lớp!` : 'Đã lưu học phần thành công!', data: result.rows[0] });
  } catch (error) {
    console.error('Lỗi thêm học phần:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// Cập nhật và Xóa giữ nguyên logic cũ.
router.put('/subject/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { subject_code, subject_name, credits_structure, credits, subject_type, prerequisite } = req.body;
    const values = [subject_code?.trim(), subject_name?.trim(), credits_structure?.trim(), Number(credits)||3, subject_type||'mandatory', prerequisite?.trim()||null];
    // [CT4] ?scope=group: sửa môn này ở mọi lớp cùng ngành + khóa + học kỳ (dòng gộp trên trang Khung CTĐT)
    if (req.query.scope === 'group') {
      const base = await pool.query('SELECT * FROM curriculum_plans WHERE id = $1', [id]);
      if (base.rows.length === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy học phần!' });
      const result = await pool.query(
        `UPDATE curriculum_plans SET subject_code=$5, subject_name=$6, credits_structure=$7, credits=$8, subject_type=$9, prerequisite=$10
          WHERE ${SAME_SUBJECT_WHERE} RETURNING *`,
        [...sameSubjectParams(base.rows[0]), ...values]
      );
      const n = result.rows.length;
      return res.json({ success: true, count: n, message: n > 1 ? `Đã cập nhật học phần ở ${n} lớp!` : 'Cập nhật học phần thành công!', data: result.rows[0] });
    }
    const result = await pool.query(
      `UPDATE curriculum_plans SET subject_code=$1, subject_name=$2, credits_structure=$3, credits=$4, subject_type=$5, prerequisite=$6 WHERE id=$7 RETURNING *`,
      [...values, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy học phần!' });
    res.json({ success: true, message: 'Cập nhật học phần thành công!', data: result.rows[0] });
  } catch (error) { console.error('Lỗi curriculum.routes:', error); res.status(errorStatus(error)).json({ success: false, message: publicError(error) }); }
});

// [CT5] Môn đang có lịch thì không cho xóa (xóa xong lịch mất liên kết, biến khỏi trang Thời khóa biểu).
// Buổi của lớp khác lỡ nối vào dòng này được chuyển sang đúng dòng của lớp đó trước, nên chỉ chặn khi thật sự có lịch.
const deletePlans = async (ids) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE schedules s SET curriculum_plan_id = own.id
       FROM curriculum_plans cp JOIN curriculum_plans own
         ON own.subject_code = cp.subject_code AND own.semester_index = cp.semester_index AND own.id <> ALL($1::int[])
       WHERE s.curriculum_plan_id = cp.id AND cp.id = ANY($1::int[]) AND own.class_name = s.class_name`,
      [ids]
    );
    const used = (await client.query(
      `SELECT COUNT(*)::int AS n FROM schedules s WHERE s.curriculum_plan_id = ANY($1::int[])
         OR EXISTS (SELECT 1 FROM schedule_classes c WHERE c.schedule_id = s.id AND c.curriculum_plan_id = ANY($1::int[]))`,
      [ids]
    )).rows[0].n;
    if (used > 0) {
      await client.query('ROLLBACK');
      return { used };
    }
    const { rowCount } = await client.query('DELETE FROM curriculum_plans WHERE id = ANY($1::int[])', [ids]);
    await client.query('COMMIT');
    return { deleted: rowCount };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

router.delete('/subject/:id', requireAdmin, async (req, res) => {
  try {
    const base = await pool.query('SELECT * FROM curriculum_plans WHERE id = $1', [req.params.id]);
    if (base.rows.length === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy học phần!' });
    // [CT4] ?scope=group: xóa môn này ở mọi lớp cùng ngành + khóa + học kỳ
    const ids = req.query.scope === 'group'
      ? (await pool.query(`SELECT id FROM curriculum_plans WHERE ${SAME_SUBJECT_WHERE}`, sameSubjectParams(base.rows[0]))).rows.map((r) => r.id)
      : [base.rows[0].id];
    const { used, deleted: n } = await deletePlans(ids);
    if (used) {
      return res.status(409).json({
        success: false,
        message: `Môn "${base.rows[0].subject_name}" đang có ${used} buổi trong Thời khóa biểu. Hãy xóa các buổi đó trước rồi mới xóa môn.`,
      });
    }
    res.json({ success: true, count: n, message: n > 1 ? `Đã xóa học phần ở ${n} lớp!` : 'Đã xóa học phần!' });
  } catch (error) { console.error('Lỗi curriculum.routes:', error); res.status(errorStatus(error)).json({ success: false, message: publicError(error) }); }
});

module.exports = router;