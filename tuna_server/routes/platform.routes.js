// routes/platform.routes.js — [PF1] Quản lý trường, đuôi email, cơ sở (chỉ quản trị hệ thống).
// Quản trị hệ thống = super_admin có email trong PLATFORM_ADMIN_EMAILS (middlewares/auth.js).
// Các thao tác ở đây chạy runAsPlatform (thấy mọi trường) SAU khi đã kiểm quyền.
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError');
const { requireAdmin, requirePlatformAdmin, isPlatformEmail } = require('../middlewares/auth');
const { logAdmin } = require('../utils/audit');

// Đuôi email dùng chung của nhà cung cấp lớn: gán cho một trường thì mọi người dùng Gmail... sẽ vào trường đó
const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.com.vn', 'outlook.com', 'hotmail.com', 'live.com',
  'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'zoho.com', 'aol.com', 'gmx.com', 'mail.com', 'msn.com',
]);
const CODE_RE = /^[A-Z0-9_-]{2,20}$/;
const DOMAIN_RE = /^(?=.{3,255}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{3,255}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const text = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const intId = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n <= 2147483647 ? n : null;
};

const cleanDomain = (v) => String(v || '').trim().toLowerCase().replace(/^@+/, '');
const domainProblem = (d) => {
  if (!DOMAIN_RE.test(d)) return `Đuôi email "${d}" không hợp lệ (ví dụ đúng: truong.edu.vn)`;
  if (PUBLIC_EMAIL_DOMAINS.has(d)) return `Không dùng được đuôi email công cộng "${d}"`;
  return null;
};
const cleanLogo = (v) => {
  const s = String(v || '').trim();
  if (!s) return { value: null };
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return { error: 'Logo phải là đường dẫn https://' };
    return { value: u.toString().slice(0, 1000) };
  } catch {
    return { error: 'Đường dẫn logo không hợp lệ' };
  }
};
const cleanColor = (v) => {
  const s = String(v || '').trim();
  if (!s) return { value: null };
  return COLOR_RE.test(s) ? { value: s.toLowerCase() } : { error: 'Màu chủ đạo phải dạng #RRGGBB' };
};

// Đã chạy scripts/a2_truoc_khi_them_truong.sql chưa: còn ràng buộc "không trùng toàn hệ thống" thì chưa
// Xét TÊN CỘT của chỉ mục (không dò chữ trong câu định nghĩa: "public.questions" chứa chữ "question" -> khớp nhầm khóa chính)
const MULTI_SCHOOL_LEFTOVERS_SQL = `
  SELECT COUNT(*)::int AS n FROM pg_index i
  WHERE i.indisunique
    AND i.indrelid IN ('public.users'::regclass, 'public.faculty_majors'::regclass, 'public.academic_cohorts'::regclass,
                       'public.curriculum_plans'::regclass, 'public.questions'::regclass, 'public.chunk_texts'::regclass)
    AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
                AND a.attname IN ('student_code', 'major_code', 'major_name', 'cohort_code', 'subject_code', 'question', 'chunk_hash'))
    AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey) AND a.attname = 'school_id')`;
const multiSchoolReady = async () => (await pool.query(MULTI_SCHOOL_LEFTOVERS_SQL)).rows[0].n === 0;

// Đuôi email chồng lấn với trường KHÁC: trùng hẳn, nằm dưới tên miền trường kia đang nhận tên miền con
// (student.ctuet.edu.vn khi CTUT nhận *.ctuet.edu.vn -> SV CTUT mới sẽ bị gán sang trường này), hoặc bao lấy tên miền trường kia.
const overlappingDomain = async (domain, includeSubdomains, schoolId) => {
  const { rows } = await pool.query(
    `SELECT d.domain, s.code FROM school_email_domains d JOIN schools s ON s.id = d.school_id
     WHERE d.school_id IS DISTINCT FROM $3::int
       AND (d.domain = $1
            OR (d.include_subdomains AND right($1, length(d.domain) + 1) = '.' || d.domain)
            OR ($2::boolean AND right(d.domain, length($1) + 1) = '.' || $1))
     LIMIT 1`,
    [domain, includeSubdomains, schoolId]
  );
  return rows[0] ? `Đuôi email "${domain}" chồng lấn với "${rows[0].domain}" của trường ${rows[0].code}` : null;
};

// ---------------------------------------------------------------------------
// GET /me — mọi admin: trường đang quản lý + có phải quản trị hệ thống không (để giao diện hiện menu)
// Chạy trong phạm vi trường của tài khoản (optionalAuth), không mở rộng quyền.
// ---------------------------------------------------------------------------
router.get('/me', requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.email, s.id, s.code, s.name, s.short_name, s.logo_url, s.primary_color
       FROM users u LEFT JOIN schools s ON s.id = u.school_id WHERE u.id = $1 LIMIT 1`,
      [req.user.id]
    );
    const r = rows[0] || {};
    res.json({
      success: true,
      isPlatformAdmin: req.user.role === 'super_admin' && isPlatformEmail(r.email),
      school: r.id ? { id: r.id, code: r.code, name: r.name, shortName: r.short_name, logoUrl: r.logo_url, primaryColor: r.primary_color } : null,
    });
  } catch (err) {
    console.error('Lỗi platform /me:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// Mọi route bên dưới: chỉ quản trị hệ thống, chạy với phạm vi toàn hệ thống
router.use(requirePlatformAdmin, (req, res, next) => pool.runAsPlatform(next));

const loadSchool = async (id) => {
  const { rows } = await pool.query(`SELECT * FROM schools WHERE id = $1`, [id]);
  return rows[0] || null;
};
const actorSchoolId = async (req) => {
  const { rows } = await pool.query(`SELECT school_id FROM users WHERE id = $1`, [req.user.id]);
  return rows[0]?.school_id || null;
};

// 1. Danh sách trường + thống kê + đuôi email + cơ sở
router.get('/schools', async (req, res) => {
  try {
    const [schools, domains, campuses, ready] = await Promise.all([
      pool.query(
        `SELECT s.id, s.code, s.name, s.short_name AS "shortName", s.logo_url AS "logoUrl",
                s.primary_color AS "primaryColor", s.is_active AS "isActive",
                TO_CHAR(s.created_at, 'DD/MM/YYYY') AS "createdAt",
                COUNT(u.id) FILTER (WHERE u.role = 'student')::int AS students,
                COUNT(u.id) FILTER (WHERE u.role = 'student' AND u.verification_status = 'pending')::int AS "pendingStudents",
                COUNT(u.id) FILTER (WHERE u.role IN ('teacher', 'super_admin') AND u.verification_status = 'approved')::int AS admins,
                COUNT(u.id) FILTER (WHERE u.role = 'super_admin' AND u.verification_status = 'approved')::int AS "superAdmins"
         FROM schools s LEFT JOIN users u ON u.school_id = s.id
         GROUP BY s.id ORDER BY s.id`
      ),
      pool.query(`SELECT id, school_id AS "schoolId", domain, include_subdomains AS "includeSubdomains" FROM school_email_domains ORDER BY domain`),
      pool.query(`SELECT id, school_id AS "schoolId", code, name, address, is_active AS "isActive" FROM campuses ORDER BY code`),
      multiSchoolReady(),
    ]);
    const mySchool = await actorSchoolId(req);
    const data = schools.rows.map((s) => ({
      ...s,
      isMine: s.id === mySchool,
      domains: domains.rows.filter((d) => d.schoolId === s.id),
      campuses: campuses.rows.filter((c) => c.schoolId === s.id),
    }));
    res.json({ success: true, data, multiSchoolReady: ready });
  } catch (err) {
    console.error('Lỗi platform /schools:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 2. Thêm trường mới: trường + đuôi email + super admin đầu tiên, trong MỘT giao dịch
router.post('/schools', async (req, res) => {
  const b = req.body || {};
  const code = text(b.code, 20).toUpperCase();
  const name = text(b.name, 255);
  const shortName = text(b.shortName, 50) || null;
  const adminEmail = String(b.adminEmail || '').trim().toLowerCase();
  const adminName = text(b.adminName, 100);
  const domains = [...new Map(
    (Array.isArray(b.domains) ? b.domains : []).slice(0, 10)
      .map((d) => ({ domain: cleanDomain(d?.domain), includeSubdomains: d?.includeSubdomains !== false }))
      .filter((d) => d.domain)
      .map((d) => [d.domain, d])
  ).values()];

  if (!CODE_RE.test(code)) return fail(res, 400, 'Mã trường chỉ gồm chữ in hoa, số, "-" hoặc "_" (2–20 ký tự)');
  if (name.length < 3) return fail(res, 400, 'Vui lòng nhập tên trường (tối thiểu 3 ký tự)');
  if (!domains.length) return fail(res, 400, 'Cần ít nhất một đuôi email của trường');
  for (const d of domains) {
    const p = domainProblem(d.domain);
    if (p) return fail(res, 400, p);
  }
  for (const d of domains) {
    const o = await overlappingDomain(d.domain, d.includeSubdomains, null).catch(() => null);
    if (o) return fail(res, 409, o);
  }
  if (!EMAIL_RE.test(adminEmail)) return fail(res, 400, 'Email quản trị viên đầu tiên không hợp lệ');
  if (adminName.length < 2) return fail(res, 400, 'Vui lòng nhập họ tên quản trị viên đầu tiên');
  const logo = cleanLogo(b.logoUrl);
  if (logo.error) return fail(res, 400, logo.error);
  const color = cleanColor(b.primaryColor);
  if (color.error) return fail(res, 400, color.error);

  let client;
  try {
    // Đã có trường mà CSDL còn ràng buộc trùng toàn hệ thống -> trường mới sẽ va MSSV/mã ngành với trường cũ
    const { rows: cnt } = await pool.query(`SELECT COUNT(*)::int AS n FROM schools`);
    if (cnt[0].n > 0 && !(await multiSchoolReady())) {
      return fail(res, 409, 'CSDL chưa sẵn sàng cho nhiều trường: hãy sao lưu rồi chạy scripts/a2_truoc_khi_them_truong.sql trên Supabase (kết quả con_sot = 0), sau đó thêm lại.');
    }

    const tempPassword = `Tuna@${crypto.randomBytes(6).toString('base64url')}`;
    const hash = await bcrypt.hash(tempPassword, 10);
    const username = adminEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 40) || null;

    client = await pool.connect();
    await client.query('BEGIN');
    const { rows: [school] } = await client.query(
      `INSERT INTO schools (code, name, short_name, logo_url, primary_color) VALUES ($1, $2, $3, $4, $5) RETURNING id, code, name`,
      [code, name, shortName, logo.value, color.value]
    );
    for (const d of domains) {
      await client.query(
        `INSERT INTO school_email_domains (school_id, domain, include_subdomains) VALUES ($1, $2, $3)`,
        [school.id, d.domain, d.includeSubdomains]
      );
    }
    await client.query(
      `INSERT INTO users (student_code, email, name, role, password_hash, is_active, is_verified, verification_status, custom_permissions, school_id)
       VALUES ($1, $2, $3, 'super_admin', $4, true, true, 'approved', $5, $6)`,
      [username, adminEmail, adminName, hash, ['all'], school.id]
    );
    await client.query('COMMIT');
    pool.clearSchoolCache();

    await logAdmin(req, 'TẠO TRƯỜNG', `${school.code} (#${school.id})`,
      `Tên: ${school.name} | Đuôi email: ${domains.map((d) => d.domain).join(', ')} | Quản trị đầu tiên: ${adminEmail}`,
      { schoolId: school.id });

    res.json({
      success: true,
      message: `Đã tạo trường ${school.code}. Quản trị viên ${adminEmail} đăng nhập bằng Google hoặc mật khẩu tạm thời bên dưới.`,
      data: school,
      tempPassword,
    });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') {
      const c = String(err.constraint || '');
      const what = c.startsWith('school_email_domains') ? 'Một đuôi email đã thuộc trường khác'
        : c.startsWith('schools') ? `Mã trường ${code} đã tồn tại`
        : c.includes('email') ? 'Email quản trị viên đã có tài khoản trong hệ thống'
        : c.includes('student_code') ? 'Tên đăng nhập (phần trước @ của email) trùng với tài khoản khác, hãy dùng email khác'
        : 'Mã trường, đuôi email hoặc email quản trị đã tồn tại';
      return fail(res, 409, what);
    }
    console.error('Lỗi tạo trường:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  } finally {
    if (client) client.release();
  }
});

// 3. Sửa thông tin trường (không đổi mã: mã dùng trong nhật ký và dữ liệu xuất)
router.put('/schools/:id', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return fail(res, 400, 'Mã trường không hợp lệ');
  const b = req.body || {};
  const name = text(b.name, 255);
  if (name.length < 3) return fail(res, 400, 'Vui lòng nhập tên trường (tối thiểu 3 ký tự)');
  const logo = cleanLogo(b.logoUrl);
  if (logo.error) return fail(res, 400, logo.error);
  const color = cleanColor(b.primaryColor);
  if (color.error) return fail(res, 400, color.error);
  try {
    const { rows } = await pool.query(
      `UPDATE schools SET name = $2, short_name = $3, logo_url = $4, primary_color = $5 WHERE id = $1 RETURNING id, code, name`,
      [id, name, text(b.shortName, 50) || null, logo.value, color.value]
    );
    if (!rows.length) return fail(res, 404, 'Không tìm thấy trường');
    await logAdmin(req, 'SỬA TRƯỜNG', `${rows[0].code} (#${id})`, `Tên: ${name}`, { schoolId: id });
    res.json({ success: true, message: 'Đã lưu thông tin trường', data: rows[0] });
  } catch (err) {
    console.error('Lỗi sửa trường:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 4. Tạm ngưng / mở lại. Tạm ngưng phải gõ lại đúng mã trường; không tự khóa trường của chính mình.
router.patch('/schools/:id/active', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return fail(res, 400, 'Mã trường không hợp lệ');
  const active = req.body?.active === true;
  try {
    const school = await loadSchool(id);
    if (!school) return fail(res, 404, 'Không tìm thấy trường');
    if (!active) {
      if (text(req.body?.confirmCode, 20).toUpperCase() !== school.code) {
        return fail(res, 400, `Gõ đúng mã trường "${school.code}" để xác nhận tạm ngưng`);
      }
      if ((await actorSchoolId(req)) === id) {
        return fail(res, 400, 'Không thể tạm ngưng trường mà chính bạn đang thuộc về');
      }
    }
    await pool.query(`UPDATE schools SET is_active = $2 WHERE id = $1`, [id, active]);
    pool.clearSchoolCache();
    await logAdmin(req, active ? 'MỞ LẠI TRƯỜNG' : 'TẠM NGƯNG TRƯỜNG', `${school.code} (#${id})`, null, { schoolId: id });
    res.json({ success: true, isActive: active, message: active ? `Đã mở lại trường ${school.code}` : `Đã tạm ngưng trường ${school.code}` });
  } catch (err) {
    console.error('Lỗi đổi trạng thái trường:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 5. Đuôi email
router.post('/schools/:id/domains', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return fail(res, 400, 'Mã trường không hợp lệ');
  const domain = cleanDomain(req.body?.domain);
  const p = domainProblem(domain);
  if (p) return fail(res, 400, p);
  try {
    const school = await loadSchool(id);
    if (!school) return fail(res, 404, 'Không tìm thấy trường');
    const includeSubdomains = req.body?.includeSubdomains !== false;
    const o = await overlappingDomain(domain, includeSubdomains, id);
    if (o) return fail(res, 409, o);
    const { rows } = await pool.query(
      `INSERT INTO school_email_domains (school_id, domain, include_subdomains) VALUES ($1, $2, $3)
       RETURNING id, school_id AS "schoolId", domain, include_subdomains AS "includeSubdomains"`,
      [id, domain, includeSubdomains]
    );
    pool.clearSchoolCache();
    await logAdmin(req, 'THÊM ĐUÔI EMAIL', `${school.code} (#${id})`, domain, { schoolId: id });
    res.json({ success: true, message: `Đã thêm đuôi @${domain}`, data: rows[0] });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, `Đuôi email "${domain}" đã thuộc một trường khác`);
    console.error('Lỗi thêm đuôi email:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.delete('/domains/:domainId', async (req, res) => {
  const domainId = intId(req.params.domainId);
  if (!domainId) return fail(res, 400, 'Mã đuôi email không hợp lệ');
  try {
    const { rows } = await pool.query(
      `SELECT d.id, d.domain, d.school_id, s.code, s.is_active,
              (SELECT COUNT(*)::int FROM school_email_domains x WHERE x.school_id = d.school_id) AS total
       FROM school_email_domains d JOIN schools s ON s.id = d.school_id WHERE d.id = $1`,
      [domainId]
    );
    const d = rows[0];
    if (!d) return fail(res, 404, 'Không tìm thấy đuôi email');
    if (d.is_active && d.total <= 1) {
      return fail(res, 400, 'Trường đang hoạt động phải còn ít nhất một đuôi email (sinh viên mới cần nó để vào đúng trường)');
    }
    await pool.query(`DELETE FROM school_email_domains WHERE id = $1`, [domainId]);
    pool.clearSchoolCache();
    await logAdmin(req, 'XÓA ĐUÔI EMAIL', `${d.code} (#${d.school_id})`, d.domain, { schoolId: d.school_id });
    res.json({ success: true, message: `Đã xóa đuôi @${d.domain}` });
  } catch (err) {
    console.error('Lỗi xóa đuôi email:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

// 6. Cơ sở (campus): thêm, sửa, ẩn/hiện. Không xóa vì users/schedules có thể đang gắn campus_id.
router.post('/schools/:id/campuses', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return fail(res, 400, 'Mã trường không hợp lệ');
  const code = text(req.body?.code, 20).toUpperCase();
  const name = text(req.body?.name, 255);
  if (!CODE_RE.test(code)) return fail(res, 400, 'Mã cơ sở chỉ gồm chữ in hoa, số, "-" hoặc "_" (2–20 ký tự)');
  if (name.length < 2) return fail(res, 400, 'Vui lòng nhập tên cơ sở');
  try {
    const school = await loadSchool(id);
    if (!school) return fail(res, 404, 'Không tìm thấy trường');
    const { rows } = await pool.query(
      `INSERT INTO campuses (school_id, code, name, address) VALUES ($1, $2, $3, $4)
       RETURNING id, school_id AS "schoolId", code, name, address, is_active AS "isActive"`,
      [id, code, name, text(req.body?.address, 500) || null]
    );
    await logAdmin(req, 'THÊM CƠ SỞ', `${school.code} (#${id})`, `${code} – ${name}`, { schoolId: id });
    res.json({ success: true, message: `Đã thêm cơ sở ${code}`, data: rows[0] });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, `Trường này đã có cơ sở mã ${code}`);
    console.error('Lỗi thêm cơ sở:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

router.put('/campuses/:campusId', async (req, res) => {
  const campusId = intId(req.params.campusId);
  if (!campusId) return fail(res, 400, 'Mã cơ sở không hợp lệ');
  const name = text(req.body?.name, 255);
  if (name.length < 2) return fail(res, 400, 'Vui lòng nhập tên cơ sở');
  try {
    const { rows } = await pool.query(
      `UPDATE campuses SET name = $2, address = $3, is_active = $4 WHERE id = $1
       RETURNING id, school_id AS "schoolId", code, name, address, is_active AS "isActive"`,
      [campusId, name, text(req.body?.address, 500) || null, req.body?.isActive !== false]
    );
    if (!rows.length) return fail(res, 404, 'Không tìm thấy cơ sở');
    await logAdmin(req, 'SỬA CƠ SỞ', `Cơ sở ${rows[0].code} (#${campusId})`,
      `${name}${rows[0].isActive ? '' : ' | Đã ẩn'}`, { schoolId: rows[0].schoolId });
    res.json({ success: true, message: 'Đã lưu cơ sở', data: rows[0] });
  } catch (err) {
    console.error('Lỗi sửa cơ sở:', err.message);
    res.status(errorStatus(err)).json({ success: false, message: publicError(err) });
  }
});

module.exports = router;
