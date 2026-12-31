// utils/sharedClasses.js — [LC1] Một buổi học, nhiều lớp.
// Lớp chính nằm ở schedules.class_name, các lớp học cùng nằm ở schedule_classes. Buổi học chỉ có MỘT dòng trong schedules
// nên đổi phòng/ngày hay xóa là áp dụng cho mọi lớp, và không bị báo trùng phòng với chính nó.
const { CLASS_SESSIONS_SQL, resolveClassInfo } = require('../rules/facts');
const { cleanText } = require('./validate');
const { TODAY_VN } = require('../config/streak');

const MAX_SHARED = 10;
const classKey = (s) => String(s || '').trim().toUpperCase();

// "HTTT2311, CNTT2311" / "HTTT2311 + CNTT2311" -> ["HTTT2311", "CNTT2311"]; bỏ trùng (không phân biệt hoa thường)
const splitClasses = (raw) => {
  const parts = Array.isArray(raw) ? raw : String(raw || '').split(/[,;+/&|\n]+|\s+và\s+/i);
  const seen = new Map();
  for (const p of parts) {
    const c = cleanText(p, 50);
    if (c && !seen.has(classKey(c))) seen.set(classKey(c), c);
  }
  return [...seen.values()];
};

// Môn của một lớp trong khung CTĐT: khớp cả mã lẫn tên > khớp mã > khớp tên (mỗi ngành có thể đặt mã khác nhau)
const planForClass = async (db, className, { code, name }) => {
  if (!className) return null;
  const { rows } = await db.query(
    `SELECT id, class_name, subject_code, subject_name, credits, semester_index, major_name, cohort FROM curriculum_plans
     WHERE UPPER(TRIM(class_name)) = $1 AND (UPPER(TRIM(subject_code)) = $2 OR LOWER(TRIM(subject_name)) = LOWER(TRIM($3::text)))
     ORDER BY (UPPER(TRIM(subject_code)) = $2)::int * 2 + (LOWER(TRIM(subject_name)) = LOWER(TRIM($3::text)))::int DESC, id LIMIT 1`,
    [classKey(className), classKey(code), String(name || '')]
  );
  return rows[0] || null;
};

/**
 * Chuẩn bị các lớp học cùng: { rows: [{ className, major, cohort, planId }], unknown: [lớp chưa có trong khung/lịch] }.
 */
const describeClasses = async (db, classNames, subject) => {
  const rows = [];
  const unknown = [];
  for (const className of classNames) {
    const plan = await planForClass(db, className, subject);
    const info = plan ? null : await resolveClassInfo(className);
    if (!plan && !info.known) unknown.push(className);
    rows.push({
      className: plan?.class_name?.trim() || classKey(className), // viết đúng như trong khung để bộ lọc theo lớp tìm thấy
      major: plan?.major_name || info?.pairs[0]?.major || null,
      cohort: plan?.cohort || (info?.pairs[0]?.cohortKey ? `K${info.pairs[0].cohortKey}` : null),
      planId: plan?.id || null,
    });
  }
  return { rows, unknown };
};

const attachClasses = async (client, scheduleId, rows) => {
  for (const r of rows) {
    await client.query(
      `INSERT INTO schedule_classes (schedule_id, class_name, faculty_major, cohort, curriculum_plan_id)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (schedule_id, class_name) DO NOTHING`,
      [scheduleId, r.className, r.major, r.cohort, r.planId]
    );
  }
};

/**
 * Áp danh sách lớp học cùng của một buổi cho MỌI buổi khác của môn đó (cùng lớp chính, cùng loại lịch, cùng giảng viên).
 * Buổi nào lớp học cùng đang bận thì bỏ qua lớp đó ở buổi ấy. Trả { sessions, skipped }.
 */
const applyToSiblings = async (client, id, rows) => {
  const { rows: sib } = await client.query(
    `SELECT s.id FROM schedules s JOIN schedules me ON me.id = $1
     LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id LEFT JOIN curriculum_plans mp ON mp.id = me.curriculum_plan_id
     WHERE s.id <> me.id AND s.schedule_scope = 'academic' AND s.schedule_type = me.schedule_type
       AND UPPER(TRIM(COALESCE(s.class_name, ''))) = UPPER(TRIM(COALESCE(me.class_name, '')))
       AND (me.class_name IS NOT NULL OR (s.faculty_major = me.faculty_major AND s.cohort = me.cohort))
       AND LOWER(TRIM(COALESCE(s.teacher_name, ''))) = LOWER(TRIM(COALESCE(me.teacher_name, '')))
       AND LOWER(TRIM(COALESCE(p.subject_name, s.title))) = LOWER(TRIM(COALESCE(mp.subject_name, me.title)))`,
    [id]
  );
  const ids = sib.map((x) => x.id);
  if (!ids.length) return { sessions: 0, skipped: 0 };
  await client.query('DELETE FROM schedule_classes WHERE schedule_id = ANY($1::int[])', [ids]);
  let skipped = 0;
  for (const r of rows) {
    const { rowCount } = await client.query(
      `INSERT INTO schedule_classes (schedule_id, class_name, faculty_major, cohort, curriculum_plan_id)
       SELECT s.id, $2::varchar, $3::varchar, $4::varchar, $5::int FROM schedules s
       WHERE s.id = ANY($1::int[]) AND NOT EXISTS (
         SELECT 1 FROM ${CLASS_SESSIONS_SQL} cs WHERE cs.schedule_id <> s.id AND NOT cs.cancelled AND cs.specific_date = s.specific_date
           AND cs.start_period <= s.end_period AND cs.end_period >= s.start_period AND UPPER(TRIM(cs.class_name)) = UPPER(TRIM($2::varchar)))
       ON CONFLICT (schedule_id, class_name) DO NOTHING`,
      [ids, r.className, r.major, r.cohort, r.planId]
    );
    skipped += ids.length - rowCount;
  }
  return { sessions: ids.length, skipped };
};

/**
 * Gỡ lịch của một phạm vi (ngành + khóa, có thể kèm lớp) trước khi nạp đè, KHÔNG làm mất buổi của lớp khác học chung:
 *  - lớp trong phạm vi chỉ học ké  -> gỡ lớp đó khỏi buổi;
 *  - lớp trong phạm vi là lớp chính, còn lớp khác học cùng -> chuyển buổi cho lớp kia làm lớp chính;
 *  - còn lại -> xóa buổi.
 */
const inScope = (t) => `(${t}.faculty_major ILIKE $1 AND RIGHT(REGEXP_REPLACE(COALESCE(${t}.cohort, ''), '[^0-9]', '', 'g'), 2) = $2 AND ($3::text IS NULL OR UPPER(TRIM(${t}.class_name)) = $3))`;
const scopeParams = (major, cohortKey, className) => [major, cohortKey, className ? classKey(className) : null];

// [NGHI1] off: số buổi sắp tới đang báo nghỉ hoặc học bù (nạp đè sẽ làm mất, phải nhắc trước)
const countScope = async (db, params) =>
  (await db.query(
    `SELECT COUNT(*)::int AS n, (COUNT(*) FILTER (WHERE (s.cancelled_at IS NOT NULL OR s.makeup_of IS NOT NULL) AND s.specific_date >= ${TODAY_VN}))::int AS off
     FROM schedules s WHERE s.schedule_scope = 'academic'
       AND (${inScope('s')} OR EXISTS (SELECT 1 FROM schedule_classes c WHERE c.schedule_id = s.id AND ${inScope('c')}))`,
    params
  )).rows[0];

const clearScope = async (client, params) => {
  // Lớp khác tiếp quản buổi của lớp chính trong phạm vi
  const heirs = (await client.query(
    `SELECT DISTINCT ON (c.schedule_id) c.id, c.schedule_id, c.class_name, c.faculty_major, c.cohort, c.curriculum_plan_id,
            p.subject_code, p.subject_name, p.credits, old.semester_index AS old_sem
     FROM schedule_classes c JOIN schedules s ON s.id = c.schedule_id
     LEFT JOIN curriculum_plans p ON p.id = c.curriculum_plan_id
     LEFT JOIN curriculum_plans old ON old.id = s.curriculum_plan_id
     WHERE s.schedule_scope = 'academic' AND ${inScope('s')} AND NOT COALESCE(${inScope('c')}, FALSE)
     ORDER BY c.schedule_id, c.id`,
    params
  )).rows;
  await client.query(`DELETE FROM schedule_classes c WHERE ${inScope('c')}`, params);
  for (const h of heirs) {
    await client.query(
      `UPDATE schedules SET class_name = $2, faculty_major = COALESCE($3, faculty_major), cohort = COALESCE($4, cohort), curriculum_plan_id = $5::int,
              subject_code = COALESCE($6, subject_code), title = COALESCE($7, title), credits = COALESCE($8::int, credits),
              note = CASE WHEN $5::int IS NULL AND $9::int IS NOT NULL AND POSITION('[HK' IN COALESCE(note, '')) = 0
                          THEN TRIM('[HK' || $9::int || '] ' || COALESCE(note, '')) ELSE note END
       WHERE id = $1`,
      [h.schedule_id, h.class_name, h.faculty_major, h.cohort, h.curriculum_plan_id, h.subject_code, h.subject_name, h.credits, h.old_sem]
    );
    await client.query(`DELETE FROM schedule_classes WHERE id = $1`, [h.id]);
  }
  const { rowCount } = await client.query(
    `DELETE FROM schedules s WHERE s.schedule_scope = 'academic' AND ${inScope('s')} AND s.id <> ALL($4::int[])`,
    [...params, heirs.map((h) => h.schedule_id)]
  );
  return { deleted: rowCount, handedOver: heirs.length };
};

module.exports = { MAX_SHARED, classKey, splitClasses, planForClass, describeClasses, attachClasses, applyToSiblings, scopeParams, countScope, clearScope };
