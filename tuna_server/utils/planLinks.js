// utils/planLinks.js — [CT5] Giữ liên kết giữa Thời khóa biểu và Khung CTĐT.
// schedules.curriculum_plan_id là khóa ngoại ON DELETE SET NULL. Nạp lại khung = xóa môn cũ rồi thêm môn mới (mã số mới),
// nên trước đây mọi buổi học mất liên kết và biến khỏi trang Thời khóa biểu (trang này lọc theo học kỳ của môn trong khung).
const codeKey = (s) => String(s || '').trim().toUpperCase();

// Buổi học đang nối vào khung sắp bị thay. planWhere/params: điều kiện trên bảng curriculum_plans (bí danh cp).
const snapshotLinks = async (client, planWhere, params) => {
  const { rows } = await client.query(
    `SELECT s.id, FALSE AS shared, cp.subject_code, cp.subject_name, cp.semester_index
     FROM schedules s JOIN curriculum_plans cp ON cp.id = s.curriculum_plan_id WHERE ${planWhere}
     UNION ALL -- [LC1] lớp học cùng cũng nối vào khung của lớp mình
     SELECT s.id, TRUE, cp.subject_code, cp.subject_name, cp.semester_index
     FROM schedule_classes s JOIN curriculum_plans cp ON cp.id = s.curriculum_plan_id WHERE ${planWhere}`,
    params
  );
  return rows;
};

/**
 * Nối lại các buổi đã chụp ở snapshotLinks vào khung mới (plans: [{ id, subject_code, semester_index }]), theo mã môn;
 * một mã có ở nhiều kỳ thì ưu tiên đúng kỳ cũ. Môn không còn trong khung mới: giữ buổi học, ghi "[HKn]" vào ghi chú
 * để trang Thời khóa biểu vẫn hiện đúng kỳ. Trả về { relinked, lost: [tên môn] }.
 */
const relinkSchedules = async (client, links, plans) => {
  const lost = new Map();
  const moves = [];
  const keep = [];
  for (const l of links) {
    const same = plans.filter((p) => codeKey(p.subject_code) === codeKey(l.subject_code));
    const plan = same.find((p) => p.semester_index === l.semester_index) || same[0];
    if (plan) moves.push([l.id, plan.id, l.shared]);
    else if (l.shared) lost.set(codeKey(l.subject_code), l.subject_name); // học kỳ vẫn lấy theo lớp chính
    else {
      keep.push([l.id, l.semester_index]);
      lost.set(codeKey(l.subject_code), l.subject_name);
    }
  }
  for (const [table, list] of [['schedules', moves.filter((m) => !m[2])], ['schedule_classes', moves.filter((m) => m[2])]]) {
    if (!list.length) continue;
    await client.query(
      `UPDATE ${table} s SET curriculum_plan_id = m.plan_id
       FROM unnest($1::int[], $2::int[]) AS m(id, plan_id) WHERE s.id = m.id`,
      [list.map((m) => m[0]), list.map((m) => m[1])]
    );
  }
  if (keep.length) {
    await client.query(
      `UPDATE schedules s SET note = TRIM('[HK' || k.sem || '] ' || COALESCE(s.note, ''))
       FROM unnest($1::int[], $2::int[]) AS k(id, sem)
       WHERE s.id = k.id AND POSITION('[HK' || k.sem || ']' IN COALESCE(s.note, '')) = 0`,
      [keep.map((k) => k[0]), keep.map((k) => k[1])]
    );
  }
  return { relinked: moves.length, lost: [...lost.values()] };
};

// Buổi học đã mất liên kết từ trước (hoặc nhập trước khi có khung): cùng lớp + cùng mã môn thì nối vào khung vừa nạp.
// Mã có ở nhiều kỳ trong cùng lớp thì không đoán.
const adoptOrphans = async (client, className) => {
  if (!className) return 0;
  const { rowCount } = await client.query(
    `UPDATE schedules s SET curriculum_plan_id = p.id
     FROM (SELECT MIN(id) AS id, UPPER(TRIM(subject_code)) AS code FROM curriculum_plans
           WHERE class_name = $1 GROUP BY 2 HAVING COUNT(*) = 1) p
     WHERE s.schedule_scope = 'academic' AND s.curriculum_plan_id IS NULL
       AND s.class_name = $1 AND UPPER(TRIM(s.subject_code)) = p.code`,
    [className]
  );
  return rowCount;
};

module.exports = { snapshotLinks, relinkSchedules, adoptOrphans };
