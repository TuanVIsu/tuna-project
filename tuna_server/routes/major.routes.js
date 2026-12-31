// routes/major.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const { requireAdmin } = require('../middlewares/auth');
const { splitCohorts, isAllCohorts, cohortKey } = require('../rules/facts');

/**
 * [KH2] Chuẩn hóa ô "Khóa tuyển sinh áp dụng": nhận chuỗi "K22, K23" hoặc mảng.
 * Giữ nguyên từng khóa như Admin nhập (dữ liệu Khung CTĐT cũ so khớp theo chuỗi), bỏ trùng theo 2 chữ số khóa.
 * Rỗng hoặc có "ALL" -> 'ALL'. Khóa không có 2 chữ số (VD "Khóa mới") -> lỗi.
 */
const parseAppliedCohorts = (input) => {
  const raw = Array.isArray(input) ? input.join(',') : String(input ?? '');
  if (isAllCohorts(raw)) return { value: 'ALL', list: [] };
  const seen = new Set();
  const list = [];
  for (const c of splitCohorts(raw)) {
    const k = cohortKey(c);
    if (k.length !== 2) return { error: `Khóa "${c}" không hợp lệ: cần có số khóa, VD K23 hoặc Khóa 2023.` };
    if (seen.has(k)) continue;
    seen.add(k);
    list.push(c.slice(0, 40));
  }
  const value = list.join(', ');
  if (value.length > 255) return { error: 'Danh sách khóa quá dài (tối đa 255 ký tự).' };
  return { value, list };
};

// Năm nhập học của khóa: năm 4 chữ số nếu có trong chuỗi ("Khóa 2023"), nếu không thì 2000 + 2 chữ số ("K23").
// (Trước đây khóa dạng "K23" bị ghi năm nhập học = năm hiện tại.)
const admissionYearOf = (c) => {
  const y = String(c).match(/\b(19\d{2}|20\d{2})\b/);
  return y ? parseInt(y[1], 10) : 2000 + parseInt(cohortKey(c), 10);
};
const syncAcademicCohorts = async (list) => {
  for (const c of list) {
    await pool
      .query(
        `INSERT INTO academic_cohorts (cohort_code, admission_year, is_active) VALUES ($1, $2, true)
         ON CONFLICT (school_id, cohort_code) DO NOTHING`,
        [c, admissionYearOf(c)]
      )
      .catch(() => {});
  }
};

// Tự động kiểm tra và thêm cột nếu CSDL chưa có
(async () => {
  try {
    await pool.query(`
      ALTER TABLE faculty_majors 
      ADD COLUMN IF NOT EXISTS applied_cohort VARCHAR(50) DEFAULT 'ALL',
      ADD COLUMN IF NOT EXISTS total_years NUMERIC(3, 1) DEFAULT 4.0,
      ADD COLUMN IF NOT EXISTS semesters_per_year INT DEFAULT 3,
      ADD COLUMN IF NOT EXISTS total_credits_required INT DEFAULT 130,
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
    `);
    // [KH2] Nhiều khóa trên một ngành: nới cột (tăng độ dài VARCHAR không ghi lại bảng)
    const len = await pool.query(
      `SELECT character_maximum_length AS n FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'faculty_majors' AND column_name = 'applied_cohort'`
    );
    if (len.rows[0] && len.rows[0].n !== null && len.rows[0].n < 255) {
      await pool.query(`ALTER TABLE faculty_majors ALTER COLUMN applied_cohort TYPE VARCHAR(255)`);
    }
  } catch (e) {}
})();

// =============================================================================
// 1. LẤY DANH SÁCH NGÀNH KÈM KHÓA ÁP DỤNG
// =============================================================================
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        m.id, 
        m.major_code, 
        m.major_name, 
        COALESCE(m.applied_cohort, 'ALL') AS applied_cohort,
        m.total_years::float AS total_years, 
        m.semesters_per_year, 
        m.total_credits_required,
        m.is_active,
        (SELECT COUNT(*)::int FROM curriculum_plans c WHERE c.major_code = m.major_code) AS subject_count
      FROM faculty_majors m
      ORDER BY m.id ASC
    `);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Lỗi major.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// =============================================================================
// 2. THÊM MỚI NGÀNH (GIỮ NGUYÊN VĂN KHÓA NGƯỜI DÙNG NHẬP)
// =============================================================================
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { major_code, major_name, applied_cohort, total_years, semesters_per_year, total_credits_required } = req.body;

    if (!major_code?.trim() || !major_name?.trim()) {
      return res.status(400).json({ success: false, message: 'Mã và tên ngành là bắt buộc!' });
    }

    // Giữ nguyên chuỗi người dùng nhập (không tự ý đổi sang K20/K23); [KH2] có thể là danh sách nhiều khóa
    const cohorts = parseAppliedCohorts(applied_cohort);
    if (cohorts.error) return res.status(400).json({ success: false, message: cohorts.error });
    const rawCohort = cohorts.value;
    const cleanYears = parseFloat(total_years) || 4.0;
    const cleanSemPerYear = parseInt(semesters_per_year, 10) || 3;
    const cleanCredits = parseInt(total_credits_required, 10) || 130;

    const result = await pool.query(`
      INSERT INTO faculty_majors (major_code, major_name, applied_cohort, total_years, semesters_per_year, total_credits_required)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *, total_years::float AS total_years
    `, [major_code.trim(), major_name.trim(), rawCohort, cleanYears, cleanSemPerYear, cleanCredits]);

    // Đồng bộ vào academic_cohorts nếu cần
    await syncAcademicCohorts(cohorts.list);

    res.json({ success: true, message: 'Thêm ngành đào tạo thành công!', data: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ success: false, message: 'Mã ngành đã tồn tại!' });
    }
    console.error('Lỗi major.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// =============================================================================
// 3. CẬP NHẬT NGÀNH (LƯU NGUYÊN VĂN KHÓA NHẬP)
// =============================================================================
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { major_code, major_name, applied_cohort, total_years, semesters_per_year, total_credits_required, is_active } = req.body;

    const prevRes = await pool.query('SELECT major_code, major_name FROM faculty_majors WHERE id = $1', [id]);
    if (prevRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ngành cần cập nhật!' });
    }
    const prevMajor = prevRes.rows[0];

    // Giữ nguyên chuỗi nhập (KHÓA 2023 -> KHÓA 2023, 2023 -> 2023, K23 -> K23); [KH2] có thể là danh sách nhiều khóa
    const cohorts = parseAppliedCohorts(applied_cohort);
    if (cohorts.error) return res.status(400).json({ success: false, message: cohorts.error });
    const rawCohort = cohorts.value;
    const cleanYears = parseFloat(total_years) || 4.0;
    const cleanSemPerYear = parseInt(semesters_per_year, 10) || 3;
    const cleanCredits = parseInt(total_credits_required, 10) || 130;
    const targetCode = major_code?.trim() || prevMajor.major_code;
    const targetName = major_name?.trim() || prevMajor.major_name;

    if (targetCode !== prevMajor.major_code) {
      const planCount = await pool.query('SELECT COUNT(*)::int AS count FROM curriculum_plans WHERE major_code = $1', [prevMajor.major_code]);
      if (planCount.rows[0].count > 0) {
        return res.status(400).json({
          success: false,
          message: `Không thể đổi mã ngành "${prevMajor.major_code}" vì đang có ${planCount.rows[0].count} môn học trong CTĐT!`
        });
      }
    }

    // [MJ3] Tên ngành được ghi lại ở nhiều bảng (hồ sơ SV, lịch, học liệu, đề thi). Đổi tên phải đổi hết trong MỘT giao dịch:
    // trước đây chỉ đổi ở khung CTĐT nên SV của ngành mất lịch chung và học liệu sau khi đổi tên.
    const renamed = targetName !== prevMajor.major_name;
    if (renamed) {
      if (targetName.length > 100) return res.status(400).json({ success: false, message: 'Tên ngành tối đa 100 ký tự!' });
      const dup = await pool.query('SELECT 1 FROM faculty_majors WHERE LOWER(TRIM(major_name)) = LOWER($1) AND id <> $2', [targetName, id]);
      if (dup.rows.length) return res.status(400).json({ success: false, message: `Đã có ngành khác tên "${targetName}"!` });
    }

    const client = await pool.connect();
    let result;
    try {
      await client.query('BEGIN');
      result = await client.query(
        `UPDATE faculty_majors
         SET major_code = $1, major_name = $2, applied_cohort = $3, total_years = $4,
             semesters_per_year = $5, total_credits_required = $6, is_active = $7
         WHERE id = $8
         RETURNING *, total_years::float AS total_years`,
        [targetCode, targetName, rawCohort, cleanYears, cleanSemPerYear, cleanCredits, is_active !== undefined ? is_active : true, id]
      );
      if (renamed) {
        const names = [targetName, prevMajor.major_name];
        await client.query('UPDATE curriculum_plans SET major_name = $1 WHERE major_code = $3 OR TRIM(major_name) = TRIM($2::text)', [...names, targetCode]);
        await client.query('UPDATE users SET faculty = $1 WHERE TRIM(faculty) = TRIM($2::text)', names);
        await client.query('UPDATE schedules SET faculty_major = $1 WHERE TRIM(faculty_major) = TRIM($2::text)', names);
        await client.query('UPDATE schedule_classes SET faculty_major = $1 WHERE TRIM(faculty_major) = TRIM($2::text)', names);
        await client.query('UPDATE admin_library_resources SET faculty_majors = array_replace(faculty_majors, $2::text, $1::text) WHERE $2::text = ANY(faculty_majors)', names);
        await client.query('UPDATE exam_tests SET faculty_major = $1 WHERE TRIM(faculty_major) = TRIM($2::text)', names);
        await client.query('UPDATE exam_tests SET faculty_majors = array_replace(faculty_majors, $2::text, $1::text) WHERE $2::text = ANY(faculty_majors)', names);
      }
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    // Đồng bộ vào academic_cohorts
    await syncAcademicCohorts(cohorts.list);

    res.json({ success: true, message: 'Cập nhật ngành đào tạo thành công!', data: result.rows[0] });
  } catch (error) {
    console.error('Lỗi major.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

// =============================================================================
// 4. XÓA NGÀNH
// =============================================================================
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const majorCheck = await pool.query('SELECT major_code, major_name FROM faculty_majors WHERE id = $1', [id]);
    if (majorCheck.rows.length === 0) return res.status(404).json({ success: false, message: 'Không tìm thấy ngành!' });

    const { major_code, major_name } = majorCheck.rows[0];
    const planCheck = await pool.query('SELECT COUNT(*)::int AS count FROM curriculum_plans WHERE major_code = $1', [major_code]);
    if (planCheck.rows[0].count > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `Ngành "${major_name}" đang có ${planCheck.rows[0].count} môn trong CTĐT, không thể xóa!` 
      });
    }

    await pool.query('DELETE FROM faculty_majors WHERE id = $1', [id]);
    res.json({ success: true, message: 'Đã xóa ngành thành công!' });
  } catch (error) {
    console.error('Lỗi major.routes:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  }
});

module.exports = router;