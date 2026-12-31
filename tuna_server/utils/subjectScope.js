// utils/subjectScope.js — [ST1] Học liệu / đề thi dành cho ngành nào, và có phải môn sinh viên đang học không.
// Một môn có thể mang mã khác nhau ở mỗi ngành (HT1202, CN1202...) nên mỗi học liệu lưu:
//   mã chính (curriculum_subject_code / subject_code) + related_codes (mã tương ứng ở các ngành khác, admin đã xác nhận).
const pool = require('../config/db');
const { subjectKey } = require('../rules/facts');
const { cleanText } = require('./validate');

const codeKey = (c) => String(c || '').trim().toUpperCase();
const MAX_ITEMS = 40;

// Đọc danh sách client gửi (mảng hoặc chuỗi JSON). Trả undefined nếu không gửi -> route giữ nguyên giá trị cũ.
const readList = (raw, max, transform = (x) => x) => {
  if (raw === undefined || raw === null || raw === '') return undefined;
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = [v]; } }
  if (!Array.isArray(v)) return undefined;
  return [...new Set(v.map((x) => transform(cleanText(x, max))).filter(Boolean))].slice(0, MAX_ITEMS);
};
const readMajors = (raw) => readList(raw, 100);
const readCodes = (raw, mainCode) => readList(raw, 50, codeKey)?.filter((c) => c !== codeKey(mainCode));

/**
 * Các ngành có môn này trong khung CTĐT: trùng tên hoặc trùng mã.
 * -> [{ major, code, name, sameName, classes: [{ cohort, classes: [...] }] }]  (lớp chỉ để hiển thị, không lưu lại)
 */
const findSubjectScopes = async ({ name, code }) => {
  const { rows } = await pool.query(
    `SELECT TRIM(major_name) AS major, UPPER(TRIM(subject_code)) AS code, TRIM(subject_name) AS name, cohort,
            NULLIF(TRIM(class_name), '') AS class_name, (LOWER(TRIM(subject_name)) = LOWER(TRIM($1::text))) AS same_name
     FROM curriculum_plans
     WHERE LOWER(TRIM(subject_name)) = LOWER(TRIM($1::text)) OR ($2 <> '' AND UPPER(TRIM(subject_code)) = $2)
     ORDER BY major_name, subject_code, cohort, class_name`,
    [name || '', codeKey(code)]
  );
  const out = new Map();
  for (const r of rows) {
    const k = `${r.major.toLowerCase()}|${r.code}|${subjectKey(r.name)}`;
    if (!out.has(k)) out.set(k, { major: r.major, code: r.code, name: r.name, sameName: r.same_name, groups: new Map() });
    const g = out.get(k).groups;
    if (!g.has(r.cohort)) g.set(r.cohort, new Set());
    if (r.class_name) g.get(r.cohort).add(r.class_name);
  }
  return [...out.values()].map(({ groups, ...x }) => ({ ...x, cohorts: [...groups].map(([cohort, classes]) => ({ cohort, classes: [...classes] })) }));
};

// Môn của học liệu có nằm trong các môn SV đang học không: so mã (kể cả mã tương ứng), rồi so đúng tên
const isStudying = (item, mine) =>
  [item.curriculumSubjectCode, ...(item.relatedCodes || [])].some((c) => mine.codes.has(codeKey(c))) || mine.names.has(subjectKey(item.subject));

// [APP1] Học liệu có liên quan tới SV không: môn đang học, đúng ngành, hoặc học liệu chung (không ghi ngành).
// SV chưa có ngành lẫn môn nào thì chưa biết lọc theo gì -> coi như liên quan.
const COMMON_MAJORS = ['all', 'tất cả', 'chung'];
const isRelevant = (item, mine) => {
  if (isStudying(item, mine)) return true;
  const majors = (item.facultyMajors || []).map(subjectKey).filter(Boolean);
  if (!majors.length || majors.some((m) => COMMON_MAJORS.includes(m))) return true;
  if (!mine.majors.length) return !mine.names.size;
  return mine.majors.some((m) => majors.includes(subjectKey(m)));
};

/**
 * Các tên môn được coi là MỘT với `name` khi tìm câu hỏi: chính nó + tên môn của học liệu/đề đã được admin gắn mã tương ứng.
 * Không so "tên chứa nhau": "Cơ sở dữ liệu" và "Cơ sở dữ liệu nâng cao" là hai môn.
 */
const equivalentSubjects = async (name) => {
  const self = String(name || '').trim();
  const { rows } = await pool.query(
    `WITH codes AS (SELECT ARRAY_AGG(DISTINCT UPPER(TRIM(subject_code))) AS c FROM curriculum_plans WHERE LOWER(TRIM(subject_name)) = LOWER($1::text))
     SELECT DISTINCT x.subject_name AS name FROM codes, (
       SELECT subject_name, related_codes FROM admin_library_resources WHERE is_published
       UNION ALL SELECT subject_name, related_codes FROM exam_tests WHERE is_published
     ) x WHERE x.related_codes && codes.c`,
    [self]
  );
  return [...new Set([self, ...rows.map((r) => r.name)])];
};

module.exports = { readMajors, readCodes, findSubjectScopes, isStudying, isRelevant, equivalentSubjects };
