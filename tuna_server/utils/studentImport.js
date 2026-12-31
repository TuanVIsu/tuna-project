// utils/studentImport.js — [DS1] Admin nhập một lượt danh sách sinh viên của lớp.
// Tài khoản được tạo sẵn ở trạng thái đã duyệt, sinh viên chỉ cần đăng nhập Google đúng email là xem được lịch lớp.
// Dòng nào cũng được phân loại trước (xem trước và lưu dùng chung planImport) nên màn hình xem trước luôn khớp kết quả lưu.
const pool = require('../config/db');
const { cleanText } = require('./validate');
const { resolveClassInfo } = require('../rules/facts');

const MAX_ROWS = 1000;
const EMAIL_REGEX = /^[^\s@<>"'(),;:]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const CODE_REGEX = /^[A-Z0-9._-]{2,30}$/; // cùng quy ước với đăng nhập Google (auth.routes.js)

// Tài khoản tạo từ danh sách, chủ nhân chưa vào lần nào: chưa gắn Google và last_active_date để trống
// (cột này mặc định là ngày tạo nên mọi tài khoản khác đều có giá trị).
const NEVER_LOGGED_IN_SQL = (u) => `(${u}.google_id IS NULL AND ${u}.last_active_date IS NULL)`;

const plain = (s) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

const headerKey = (cell) => {
  const h = plain(cell);
  if (/^(dia chi )?(e ?mail|mail|gmail|thu dien tu)( (sv|sinh vien|truong|nha truong))*$/.test(h)) return 'email';
  if (/^(mssv|msv|ma ?sv|ma so|ma so sv|ma (so )?sinh vien)$/.test(h)) return 'studentCode';
  if (/^(ma |ten )?lop( hoc| sinh hoat| sv)?$/.test(h)) return 'className';
  if (/^(ho|ten|ho va|ho dem|ho lot|ho ten|ho va ten|ho va ten dem|ho (va )?(ten )?(dem|lot)|ten (sinh vien|sv)|ho (va )?ten (sinh vien|sv)|sinh vien)$/.test(h)) return 'name';
  return null;
};

const splitLine = (line) => {
  const cells = line.includes('\t') ? line.split('\t') : /[;,]/.test(line) ? line.split(/[;,]/) : line.split(/\s+/);
  return cells.map((c) => c.trim());
};

/** Đọc văn bản dán từ Excel. Có dòng tiêu đề thì theo tiêu đề; không có thì nhận từng ô theo nội dung. */
const parseList = (text, isClass = () => false) => {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/^\ufeff/, '')).filter((l) => l.trim());
  // Dòng tiêu đề chỉ tìm ở phần đầu, trước dòng có email đầu tiên
  const firstEmail = lines.findIndex((l) => l.includes('@'));
  const at = lines.slice(0, firstEmail < 0 ? 15 : firstEmail).findIndex((l) => splitLine(l).some((c) => headerKey(c) === 'email'));
  const columns = at >= 0 ? splitLine(lines[at]).map(headerKey) : null;
  return lines.slice(at + 1).map((line) => {
    const row = { email: '', studentCode: '', name: '', className: '' };
    const names = [];
    const bare = !/[\t;,]/.test(line); // ngăn cách bằng dấu cách: không dò theo cột được vì họ tên cũng có dấu cách
    splitLine(line).forEach((cell, i) => {
      if (!cell) return;
      if (columns && !bare) {
        if (columns[i] === 'name') names.push(cell);
        else if (columns[i] && !row[columns[i]]) row[columns[i]] = cell;
        return;
      }
      if (cell.includes('@')) row.email = row.email || cell;
      else if (!/\d/.test(cell)) names.push(cell);
      else if (i === 0 && /^\d{1,4}$/.test(cell)) return; // cột số thứ tự
      else if (isClass(cell) || row.studentCode) row.className = row.className || cell;
      else row.studentCode = cell;
    });
    row.name = names.join(' ');
    return row;
  });
};

/** File Excel -> văn bản đúng dạng ô dán, để admin thấy và sửa được trước khi lưu. */
const rowsToText = (sheetRows, isClass) => {
  const text = sheetRows
    .map((r) => Array.from(r || [], (c) => String(c ?? '').replace(/\s+/g, ' ').trim()).join('\t'))
    .filter((l) => l.trim())
    .join('\n');
  const rows = parseList(text, isClass).filter((r) => r.email || (r.studentCode && r.name)); // bỏ dòng tổng cộng, chữ ký; giữ dòng thiếu email để admin thấy
  const withClass = rows.some((r) => r.className);
  const cols = ['email', 'studentCode', 'name', ...(withClass ? ['className'] : [])];
  return {
    total: rows.filter((r) => r.email).length,
    text: [['Email', 'MSSV', 'Họ tên', ...(withClass ? ['Lớp'] : [])], ...rows.map((r) => cols.map((c) => r[c]))].map((r) => r.join('\t')).join('\n'),
  };
};

const knownClasses = async () => {
  const { rows } = await pool.query(
    `SELECT DISTINCT UPPER(TRIM(c)) AS c FROM (
       SELECT class_name AS c FROM curriculum_plans UNION ALL
       SELECT class_name FROM schedules WHERE schedule_scope = 'academic' UNION ALL
       SELECT class_name FROM schedule_classes UNION ALL
       SELECT class_name FROM users WHERE role = 'student') x
     WHERE TRIM(COALESCE(c, '')) <> ''`
  );
  return new Set(rows.map((r) => r.c));
};

const schoolDomains = async () => {
  const schoolId = await pool.currentSchoolId();
  if (!schoolId) return [];
  const { rows } = await pool.runAsPlatform(() =>
    pool.query(`SELECT domain, include_subdomains AS sub FROM school_email_domains WHERE school_id = $1`, [schoolId]));
  return rows;
};
// Cùng điều kiện với đăng nhập sinh viên (schoolOfEmail, auth.routes.js): nhập được thì phải đăng nhập được
const fitsDomain = (email, domains) => {
  const host = email.split('@')[1];
  return domains.some((d) => (d.sub ? host.endsWith(`.${d.domain}`) : host === d.domain));
};

const fail = (message) => Object.assign(new Error(message), { status: 400 });

/**
 * Phân loại từng dòng:
 *   add     chưa có tài khoản -> tạo sẵn, đã duyệt
 *   approve đang chờ duyệt hoặc bị từ chối -> duyệt vào lớp, lấy MSSV/họ tên/lớp theo danh sách
 *   fill    đã ở lớp này nhưng thiếu MSSV -> bổ sung
 *   keep    đã duyệt (cùng lớp hoặc lớp khác) -> không đổi
 *   skip    dòng không dùng được, kèm lý do
 */
const planImport = async ({ text, className }) => {
  const chosen = cleanText(className, 50).toUpperCase();
  const known = await knownClasses();
  const isClass = (c) => { const k = String(c).trim().toUpperCase(); return k === chosen || known.has(k); };
  const parsed = parseList(text, isClass);
  if (!parsed.length) throw fail('Danh sách đang trống!');
  if (parsed.length > MAX_ROWS) throw fail(`Mỗi lần nhập tối đa ${MAX_ROWS} sinh viên!`);
  if (!chosen && !parsed.some((r) => r.className)) throw fail('Vui lòng chọn lớp, hoặc dùng danh sách có cột Lớp!');

  const rows = parsed.map((r) => ({
    email: r.email.trim().toLowerCase(),
    studentCode: r.studentCode.replace(/\s+/g, '').toUpperCase(),
    name: cleanText(r.name, 100),
    className: cleanText(r.className, 50).toUpperCase() || chosen,
  }));

  const domains = await schoolDomains();
  const { rows: users } = await pool.query(
    `SELECT id, LOWER(email) AS email, UPPER(TRIM(student_code)) AS code, UPPER(TRIM(COALESCE(class_name, ''))) AS cls, role,
            COALESCE(is_active, TRUE) AS active, COALESCE(verification_status, 'pending') AS status,
            (COALESCE(is_verified, FALSE) AND COALESCE(verification_status, 'pending') = 'approved') AS approved
     FROM users WHERE LOWER(email) = ANY($1::text[]) OR UPPER(TRIM(student_code)) = ANY($2::text[])`,
    [rows.map((r) => r.email), rows.map((r) => r.studentCode).filter(Boolean)]
  );
  const byEmail = new Map(users.map((u) => [u.email, u]));
  const byCode = new Map(users.filter((u) => u.code).map((u) => [u.code, u]));
  const seenEmail = new Set();
  const seenCode = new Set();

  const judge = (r) => {
    const u = byEmail.get(r.email);
    const skip = (note) => ({ kind: 'skip', note });
    if (!r.email) return skip('Không có email');
    if (r.email.length > 255 || !EMAIL_REGEX.test(r.email)) return skip('Email không đúng');
    if (!fitsDomain(r.email, domains)) return skip('Không phải email sinh viên của trường');
    if (seenEmail.has(r.email)) return skip('Trùng với dòng phía trên');
    seenEmail.add(r.email);
    if (!r.className) return skip('Chưa có lớp');
    if (u && u.role !== 'student') return skip('Email của tài khoản quản trị');
    if (u && !u.active) return skip('Tài khoản đang bị khóa');
    // Đã duyệt rồi thì danh sách không đổi gì, trừ khi còn thiếu MSSV
    if (u?.approved && u.cls !== r.className) return { kind: 'keep', note: u.cls ? `Đã duyệt ở lớp ${u.cls}` : 'Đã duyệt nhưng chưa có lớp' };
    if (u?.approved && (u.code || !r.studentCode)) return { kind: 'keep', note: 'Đã có trong lớp' };
    if (r.studentCode) {
      if (!CODE_REGEX.test(r.studentCode)) return skip('MSSV không đúng');
      const owner = byCode.get(r.studentCode);
      if (owner && owner.id !== u?.id) return skip('MSSV đã có người khác dùng');
      if (seenCode.has(r.studentCode)) return skip('MSSV trùng với dòng phía trên');
      seenCode.add(r.studentCode);
    }
    if (!u) return { kind: 'add', note: r.studentCode ? '' : 'Sinh viên tự nhập MSSV khi đăng nhập' };
    if (u.approved) return { kind: 'fill', id: u.id, note: 'Bổ sung MSSV' };
    const changed = [
      u.cls && u.cls !== r.className && `Đã khai lớp ${u.cls}`,
      u.code && r.studentCode && u.code !== r.studentCode && `Đã khai MSSV ${u.code}`,
    ].filter(Boolean).join(', ');
    return { kind: 'approve', id: u.id, note: changed || (u.status === 'rejected' ? 'Từng bị từ chối' : 'Đang chờ duyệt') };
  };
  const planned = rows.map((r, i) => ({ line: i + 1, ...r, ...judge(r) }));

  const counts = { add: 0, approve: 0, fill: 0, keep: 0, skip: 0 };
  planned.forEach((r) => { counts[r.kind] += 1; });
  // Ngành và khóa suy ra từ lớp; lớp chưa có lịch lẫn khung đào tạo thì báo để admin soát lại tên lớp
  const classes = {};
  for (const c of new Set(planned.filter((r) => r.kind !== 'skip').map((r) => r.className))) {
    const info = await resolveClassInfo(c);
    classes[c] = { known: info.known, faculty: info.majors.length === 1 ? info.majors[0] : null, cohort: info.cohorts.length === 1 ? info.cohorts[0] : null };
  }
  return { rows: planned, counts, classes, unknownClasses: Object.keys(classes).filter((c) => !classes[c].known) };
};

/** Lưu trong một giao dịch. Trả về số dòng đã tạo và danh sách id vừa được duyệt (để báo cho sinh viên đang mở app). */
const saveImport = async (plan) => {
  const pick = (kind) => plan.rows.filter((r) => r.kind === kind);
  const col = (list, f) => list.map(f);
  const args = (list) => [
    col(list, (r) => r.studentCode || null),
    col(list, (r) => r.name || null),
    col(list, (r) => r.className),
    col(list, (r) => plan.classes[r.className].faculty),
    col(list, (r) => plan.classes[r.className].cohort),
  ];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const add = pick('add');
    // ON CONFLICT: hai admin cùng nhập một danh sách thì mỗi sinh viên vẫn chỉ có một tài khoản
    const added = add.length ? await client.query(
      `INSERT INTO users (email, student_code, name, class_name, faculty, cohort, role, is_active, is_verified, verification_status, last_active_date)
       SELECT e, c, COALESCE(n, split_part(e, '@', 1)), k, f, h, 'student', TRUE, TRUE, 'approved', NULL
       FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) AS t(e, c, n, k, f, h)
       ON CONFLICT DO NOTHING RETURNING id`,
      [col(add, (r) => r.email), ...args(add)]
    ) : { rowCount: 0 };
    const change = [...pick('approve'), ...pick('fill')];
    const changed = change.length ? await client.query(
      `UPDATE users u SET student_code = COALESCE(t.c, u.student_code), name = COALESCE(t.n, u.name), class_name = t.k,
              faculty = COALESCE(t.f, u.faculty), cohort = COALESCE(t.h, u.cohort), is_verified = TRUE, verification_status = 'approved'
       FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) AS t(id, c, n, k, f, h)
       WHERE u.id = t.id AND u.role = 'student' RETURNING u.id, u.student_code AS "studentCode"`,
      [col(change, (r) => r.id), ...args(change)]
    ) : { rows: [] };
    await client.query('COMMIT');
    return { added: added.rowCount, changed: changed.rows };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') throw Object.assign(new Error('Danh sách sinh viên vừa thay đổi, vui lòng xem trước lại!'), { status: 409 });
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { MAX_ROWS, NEVER_LOGGED_IN_SQL, parseList, rowsToText, knownClasses, planImport, saveImport };
