// tests/qa.notices.js — Ca kiểm thử báo nghỉ, buổi học bù và thông báo cho sinh viên (NGHI1, NGHI2).
// Nằm trong bộ QA chung (npm run test:qa). Chạy riêng cho nhanh khi sửa phần này: QA_ONLY=notices npm run test:qa
// Không gửi thông báo đẩy thật: hàm gửi được thay bằng hàm giả, khóa VAPID tạo mới mỗi lần chạy.
const path = require('path');
const crypto = require('crypto');
const webpush = require('web-push');

module.exports = ({ q, call, check, short, tok, app, db }) => {
  const SERVER = path.join(__dirname, '..');
  const facts = require(path.join(SERVER, 'rules', 'facts'));
  const push = require(path.join(SERVER, 'utils', 'push'));
  const HT = 'QN Hệ thống', CN = 'QN Công nghệ';
  const A1 = 'QNHT2311', A2 = 'QNHT2312', B1 = 'QNCN2311';

  const plan = async (major, cls, code, name, cohort = 'K23') => (await q(
    `INSERT INTO curriculum_plans (major_code, major_name, cohort, class_name, academic_year, semester_index, semester_name, subject_code, subject_name, credits)
     VALUES ('QN', $1, $2, $3, '2023-2024', 2, 'Học kỳ', $4, $5, 3) RETURNING id`, [major, cohort, cls, code, name]))[0].id;
  const student = async (key, cls, { major = HT, cohort = 'K23', status = 'approved', active = true } = {}) => (await q(
    `INSERT INTO users (email, name, role, faculty, cohort, class_name, is_active, is_verified, verification_status, school_id)
     VALUES ($1, $2, 'student', $3, $4, $5, $6, $7, $8, 1) RETURNING id`,
    [`qn-${key}@student.ctuet.edu.vn`, `QN ${key}`, major, cohort, cls, active, status === 'approved', status]))[0].id;
  const day = async (n) => (await q(`SELECT TO_CHAR((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + $1::int, 'YYYY-MM-DD') AS d`, [n]))[0].d;
  const session = async (f) => {
    const x = { major: HT, cohort: 'K23', cls: A1, planId: null, code: 'QN101', name: 'QN Cơ sở dữ liệu', type: 'study', start: 1, end: 3, room: 'QN-1', teacher: 'QN Thầy A', note: null, ...f };
    return (await q(
      `INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, subject_code, title, schedule_type, specific_date, day_of_week, start_period, end_period, room, teacher_name, note)
       VALUES ('academic', $1, $2, $3, $4, $5, $6, $7, $8, 2, $9, $10, $11, $12, $13) RETURNING id`,
      [x.major, x.cohort, x.cls, x.planId, x.code, x.name, x.type, x.date, x.start, x.end, x.room, x.teacher, x.note]))[0].id;
  };
  const share = (id, cls, major, planId = null) => q(`INSERT INTO schedule_classes (schedule_id, class_name, faculty_major, cohort, curriculum_plan_id) VALUES ($1, $2, $3, 'K23', $4)`, [id, cls, major, planId]);
  const course = (userId, { code = null, name, cls = null, reason = cls ? 'hoc_vuot' : 'da_hoc', status = 'approved' }) =>
    q(`INSERT INTO student_courses (user_id, subject_code, subject_name, class_name, reason, status) VALUES ($1, $2, $3, $4, $5, $6)`, [userId, code, name, cls, reason, status]);
  const mine = async (id) => (await call('GET', '/api/schedules/student-schedule', { token: tok(id) })).data?.data || [];
  const news = async (id) => ((await call('GET', '/api/student/notifications', { token: tok(id) })).data?.data || []).filter((n) => n.type === 'schedule');
  const row = async (ADM, id) => ((await call('GET', `/api/schedules/admin/list?${new URLSearchParams({ major: HT, cohort: 'K23' })}`, { token: ADM })).data?.data || []).find((x) => x.id === id);
  const until = async (fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return true; await new Promise((ok) => setTimeout(ok, 50)); } return false; };
  const same = (a, b) => JSON.stringify([...a].sort((x, y) => x - y)) === JSON.stringify([...b].sort((x, y) => x - y));

  const clean = async () => {
    await q(`DELETE FROM schedules WHERE faculty_major LIKE 'QN %' OR class_name LIKE 'QN%' OR title LIKE 'QN %'`);
    await q(`DELETE FROM users WHERE email LIKE 'qn-%'`);
    await q(`DELETE FROM curriculum_plans WHERE major_name LIKE 'QN %'`);
    await q(`DELETE FROM admin_audit_logs WHERE target LIKE 'QN %'`);
    await q(`DELETE FROM faculty_majors WHERE major_name LIKE 'QN %'`);
  };

  // ---------- 1. Tìm đúng sinh viên của buổi: hai chiều phải khớp nhau với TỪNG sinh viên ----------
  const runReceivers = async () => {
    await clean();
    const D = await day(3);
    const pA = await plan(HT, A1, 'QN101', 'QN Cơ sở dữ liệu');
    await plan(HT, A2, 'QN101', 'QN Cơ sở dữ liệu');
    const pB = await plan(CN, B1, 'QC201', 'QN Nhập môn dữ liệu');
    const sv = {
      a1: await student('a1', A1), a1b: await student('a1b', ` ${A1.toLowerCase()} `, { cohort: '2023' }), a2: await student('a2', A2), b1: await student('b1', B1, { major: CN }),
      cu: await student('cu', A1, { cohort: null }), cuB: await student('cub', B1, { major: '', cohort: null }), k24: await student('k24', 'QNHT2411', { cohort: 'K24' }),
      cho: await student('cho', A1, { status: 'pending' }), khoa: await student('khoa', A1, { active: false }), trong: await student('trong', null, { major: CN }),
      vuot: await student('vuot', B1, { major: CN }), boMon: await student('bomon', A1), vuotTen: await student('vuotten', A2), choDuyet: await student('choduyet', B1, { major: CN }),
    };
    await course(sv.vuot, { code: 'QN101', name: 'QN Cơ sở dữ liệu', cls: A1 });
    await course(sv.boMon, { code: 'QN101', name: 'QN Cơ sở dữ liệu' });
    await course(sv.vuotTen, { name: 'QN Nhập môn dữ liệu', cls: B1 });
    await course(sv.choDuyet, { code: 'QN101', name: 'QN Cơ sở dữ liệu', cls: A1, status: 'pending' });
    const ss = {
      lop: await session({ date: D, planId: pA }), chung: await session({ date: D, start: 4, end: 5, cls: null }), chungMoiKhoa: await session({ date: D, start: 6, end: 6, cls: null, cohort: null }),
      chungCN: await session({ date: D, start: 7, end: 8, cls: '', major: CN, code: 'QC201', name: 'QN Nhập môn dữ liệu', type: 'exam' }), khoaKhac: await session({ date: D, start: 9, end: 9, cls: null, cohort: 'K24' }),
      ghep: await session({ date: D, start: 10, end: 11, planId: pA }), khac: await session({ date: D, start: 12, end: 12, cls: B1, major: CN, code: 'QC999', name: 'QN Môn khác' }),
    };
    await share(ss.ghep, B1, CN, pB);
    const wrong = [];
    let pairs = 0;
    await db.runAsSchool(1, async () => {
      const students = (await db.query(`SELECT id FROM users WHERE role = 'student' AND is_active`)).rows.map((r) => r.id);
      const sessions = (await db.query(`SELECT id FROM schedules WHERE schedule_scope = 'academic'`)).rows.map((r) => r.id);
      const has = new Map(sessions.map((id) => [id, []]));
      for (const id of students) {
        const own = await facts.ownScheduleFilter(id);
        (await db.query(`SELECT sch.id FROM schedules sch WHERE sch.schedule_scope = 'academic' AND ${own.sql}`, own.params)).rows.forEach((r) => has.get(r.id).push(id));
      }
      for (const id of sessions) {
        pairs += students.length;
        const got = await facts.studentsOfSession(id);
        if (!same(got, has.get(id))) wrong.push({ id, got, want: has.get(id) });
      }
    });
    const of = (id) => db.runAsSchool(1, () => facts.studentsOfSession(id));
    check('TC-NG01', 'Toàn vẹn', 'Người nhận tin = người có buổi đó trong thời khóa biểu', '7 loại buổi x 14 kiểu sinh viên', 'Khớp với từng sinh viên', wrong.length === 0 && pairs >= 90, wrong.length ? short(wrong) : `${pairs} cặp khớp`);
    check('TC-NG02', 'Đúng', 'Buổi của lớp A1: có người học ghép, trừ người đã học, chờ duyệt, bị khóa', 'studentsOfSession', 'a1, a1b, cu, vuot', same(await of(ss.lop), [sv.a1, sv.a1b, sv.cu, sv.vuot]), short(await of(ss.lop)));
    check('TC-NG03', 'Đúng', 'Buổi hai lớp học chung', 'A1 + B1', 'Cả hai lớp và người học ghép', same(await of(ss.ghep), [sv.a1, sv.a1b, sv.cu, sv.b1, sv.cuB, sv.vuot, sv.vuotTen, sv.choDuyet]), short(await of(ss.ghep)));
    await clean();
  };

  // ---------- 2. Báo nghỉ, học bù, mở lại ----------
  const runCancel = async ({ ADM, GV, SV }) => {
    await clean();
    const emitted = [];
    const oldIo = app.get('io');
    app.set('io', { to(rooms) { return { emit: (event, data) => emitted.push({ rooms: [].concat(rooms), event, data }), except() { return this; } }; }, emit() {} });
    try {
      const [YESTERDAY, D0, D3, D5, D6, D7] = await Promise.all([-1, 0, 3, 5, 6, 7].map(day));
      await q(`INSERT INTO faculty_majors (major_code, major_name, semesters_per_year, is_active, applied_cohort) VALUES ('QNHT', $1, 3, true, 'K23')`, [HT]);
      const pA = await plan(HT, A1, 'QN101', 'QN Cơ sở dữ liệu');
      const pB = await plan(CN, B1, 'QC201', 'QN Nhập môn dữ liệu');
      const a = await student('a', A1), b = await student('b', B1, { major: CN }), c = await student('c', A2);
      const s0 = await session({ date: D0, planId: pA, note: '[HK2] mang laptop' });
      await share(s0, B1, CN, pB);
      const past = await session({ date: YESTERDAY, planId: pA, room: 'QN-2' });
      const cancel = (id, body, token = ADM) => call('POST', `/api/schedules/admin/${id}/cancel`, { token, body });

      let r = [await cancel(s0, {}), await cancel(s0, { reason: '  <b></b> ' }), await cancel(past, { reason: 'x' }), await cancel(999999, { reason: 'x' }), await cancel('abc', { reason: 'x' }), await cancel(s0, { reason: 'x' }, SV), await call('POST', `/api/schedules/admin/${s0}/cancel`, { body: { reason: 'x' } })];
      check('TC-NG10', 'Phân quyền', 'Thiếu lý do / buổi đã qua / không có / mã sai / SV / chưa đăng nhập', 'POST /admin/:id/cancel', '400,400,400,404,400,403,401', r.map((x) => x.status).join() === '400,400,400,404,400,403,401', r.map((x) => x.status).join());

      const bad = [{ specificDate: '2026-13-01', startPeriod: 1, endPeriod: 3, room: 'QN-1' }, { specificDate: YESTERDAY, startPeriod: 1, endPeriod: 3, room: 'QN-1' }, { specificDate: D0, startPeriod: 3, endPeriod: 4, room: 'QN-1' }, { specificDate: D5, startPeriod: 5, endPeriod: 2, room: 'QN-1' }, { specificDate: D5, startPeriod: 1, endPeriod: 3, room: '' }];
      const badR = [];
      for (const m of bad) badR.push((await cancel(s0, { reason: 'x', makeup: m })).status);
      await session({ date: D5, start: 2, end: 4, room: 'QN-9', cls: B1, major: CN, teacher: 'QN Cô B', name: 'QN Mạng', code: 'QN900' });
      const clash = [await cancel(s0, { reason: 'x', makeup: { specificDate: D5, startPeriod: 1, endPeriod: 3, room: 'qn-9' } }), await cancel(s0, { reason: 'x', makeup: { specificDate: D5, startPeriod: 1, endPeriod: 3, room: 'QN-1' } })];
      const still = (await q('SELECT cancelled_at FROM schedules WHERE id = $1', [s0]))[0].cancelled_at === null && (await news(a)).length === 0;
      check('TC-NG11', 'Biên', 'Ngày bù sai, đã qua, trùng chính buổi nghỉ, tiết ngược, thiếu phòng; trùng phòng; lớp học cùng đang bận', 'makeup', '5 lần 400, 2 lần 409; buổi học và chuông không đổi', badR.every((x) => x === 400) && clash.every((x) => x.status === 409) && /Phòng QN-9/.test(clash[0].data.message) && /Lớp QNCN2311/.test(clash[1].data.message) && still, `${badR} ${clash.map((x) => x.status + x.data.message)}`);

      const many = await Promise.all([1, 2, 3].map(() => cancel(s0, { reason: 'Thầy bận <script>alert(1)</script> họp', makeup: { specificDate: D3, startPeriod: 4, endPeriod: 6, room: 'QN-1' } }, GV)));
      const made = await q('SELECT id, note, TO_CHAR(specific_date, \'YYYY-MM-DD\') AS d, class_name, curriculum_plan_id, teacher_name, school_id FROM schedules WHERE makeup_of = $1', [s0]);
      const [na, nb, nc] = await Promise.all([a, b, c].map(news));
      check('TC-NG12', 'Bấm trùng', 'GV báo nghỉ kèm học bù, bấm 3 lần cùng lúc', 'POST x3', 'Một lần 200, hai lần 409; một buổi bù; mỗi SV một tin; SV lớp khác không có', many.filter((x) => x.status === 200).length === 1 && many.filter((x) => x.status === 409).length === 2 && made.length === 1 && na.length === 1 && nb.length === 1 && nc.length === 0, `${many.map((x) => x.status)} ${made.length} ${na.length}${nb.length}${nc.length}`);
      check('TC-NG13', 'Đúng', 'Nội dung tin ở chuông', 'GET /student/notifications', 'Tên môn, lý do (bỏ thẻ HTML), ngày bù, mở TKB, chưa đọc', /^Nghỉ học: QN Cơ sở dữ liệu$/.test(na[0]?.title) && /Lý do: Thầy bận alert\(1\) họp/.test(na[0]?.desc) && !/[<>]/.test(na[0]?.desc) && na[0].desc.includes(D3.split('-').reverse().join('/')) && na[0].targetTab === 'schedule' && na[0].isRead === false, short(na));
      check('TC-NG14', 'Đúng', 'Buổi bù chép đủ lớp, môn, GV, lớp học cùng, học kỳ', 'schedules', 'Đúng lớp + khung + [HK2] + 1 lớp học cùng', made[0]?.class_name === A1 && made[0].curriculum_plan_id === pA && made[0].teacher_name === 'QN Thầy A' && /^\[HK2\] Học bù buổi/.test(made[0].note) && (await q('SELECT class_name, curriculum_plan_id FROM schedule_classes WHERE schedule_id = $1', [made[0].id])).map((x) => x.class_name + x.curriculum_plan_id).join() === B1 + pB, short(made));
      const ev = emitted.filter((x) => x.event === 'student_notice');
      check('TC-NG15', 'Phân quyền', 'Tin tức thời chỉ tới phòng riêng của SV thuộc buổi', 'socket student_notice', 'Một lần, 2 phòng', ev.length === 1 && same(ev[0].rooms.map((x) => Number(x.replace('sys:user:', ''))), [a, b]), short(ev));

      const sa = await mine(a);
      const off = sa.find((x) => x.id === s0), mk = sa.find((x) => x.id === made[0]?.id);
      check('TC-NG16', 'Đúng', 'Thời khóa biểu của SV', 'GET /student-schedule', 'Buổi nghỉ còn đó, có lý do và ngày bù; buổi bù ghi thay cho ngày nào', off?.cancelled === true && /Thầy bận/.test(off.cancelReason) && off.makeup?.date === D3 && off.makeup.room === 'QN-1' && mk?.cancelled === false && mk.makeupFor === D0, short([off, mk]));
      const ra = await row(ADM, s0);
      check('TC-NG17', 'Đúng', 'Trang quản trị: trạng thái nghỉ, người báo, buổi bù', 'GET /admin/list', 'cancelled, người báo = QA Teacher', ra?.cancelled === true && ra.cancelledBy === 'QA Teacher' && ra.makeup?.specificDate === D3 && ra.isPast === false, short(ra));
      const logs = await q(`SELECT actor_id, details FROM admin_audit_logs WHERE action = 'BÁO NGHỈ BUỔI HỌC' AND target LIKE '%(#' || $1 || ')'`, [s0]);
      check('TC-NG18', 'Đúng', 'Nhật ký quản trị ghi ai báo nghỉ', 'admin_audit_logs', '1 dòng, GV id 2', logs.length === 1 && logs[0].actor_id === 2 && /2 sinh viên/.test(logs[0].details), short(logs));

      const f1 = await db.runAsSchool(1, () => facts.buildFacts(a));
      const today = f1.subjects.find((x) => x.name === 'QN Cơ sở dữ liệu');
      check('TC-NG19', 'Đúng', 'Gợi ý học: hôm nay nghỉ thì không nhắc "có tiết hôm nay"', 'buildFacts', 'hasClassToday = false', today?.hasClassToday === false, short(today));

      const put = { specificDate: D0, startPeriod: 1, endPeriod: 3, room: 'QN-1', teacherName: 'QN Thầy A', scheduleType: 'study' };
      const edit = await call('PUT', `/api/schedules/admin/${s0}`, { token: ADM, body: put });
      const reuse = await call('POST', '/api/schedules/admin/create', { token: ADM, body: { ...put, facultyMajor: HT, cohort: 'K23', className: A2, subjectName: 'QN Mượn phòng', subjectCode: 'QN777', teacherName: 'QN Cô C', sharedClasses: [B1] } });
      check('TC-NG20', 'Đúng', 'Buổi nghỉ trả lại phòng, giờ của lớp; sửa buổi nghỉ bị chặn', 'PUT buổi nghỉ; xếp lớp khác vào phòng đó', '409; 200', edit.status === 409 && /mở lại/.test(edit.data.message) && reuse.status === 200, `${edit.status} ${reuse.status} ${reuse.data.message}`);
      await q(`DELETE FROM schedules WHERE title = 'QN Mượn phòng'`);

      // Đổi rồi xóa buổi bù: SV đã được báo nên phải báo lại
      const mkId = made[0].id;
      r = await call('PUT', `/api/schedules/admin/${mkId}`, { token: ADM, body: { ...put, specificDate: D6 } });
      const r2 = await call('PUT', `/api/schedules/admin/${mkId}`, { token: ADM, body: { ...put, specificDate: D6, note: 'chỉ đổi ghi chú' } });
      let n = await news(b);
      check('TC-NG21', 'Đúng', 'Đổi ngày buổi bù thì báo lại; chỉ đổi ghi chú thì không', 'PUT buổi bù x2', '1 tin mới "Đổi lịch học bù"', r.status === 200 && r2.status === 200 && n.length === 2 && /^Đổi lịch học bù/.test(n[0].title), `${r.status} ${r2.status} ${short(n.map((x) => x.title))}`);
      r = await call('DELETE', `/api/schedules/admin/${mkId}`, { token: ADM });
      n = await news(b);
      check('TC-NG22', 'Đúng', 'Xóa buổi bù sắp tới', 'DELETE buổi bù', 'Tin "Hủy buổi học bù"; buổi gốc vẫn nghỉ', r.status === 200 && n.length === 3 && /^Hủy buổi học bù/.test(n[0].title) && (await mine(b)).find((x) => x.id === s0)?.cancelled === true, `${r.status} ${short(n[0])}`);

      const mkPath = (id) => `/api/schedules/admin/${id}/makeup`;
      const slot = { specificDate: D7, startPeriod: 1, endPeriod: 3, room: 'QN-1' };
      const add = await Promise.all([1, 2].map(() => call('POST', mkPath(s0), { token: GV, body: slot })));
      const notOff = await call('POST', mkPath(past), { token: GV, body: slot });
      const denyMk = await call('POST', mkPath(s0), { token: SV, body: slot });
      check('TC-NG23', 'Bấm trùng', 'Chốt ngày bù sau, bấm 2 lần; buổi chưa nghỉ; SV gọi', 'POST /admin/:id/makeup', '200 + 409; 409; 403', add.map((x) => x.status).sort().join() === '200,409' && notOff.status === 409 && denyMk.status === 403 && (await q('SELECT 1 FROM schedules WHERE makeup_of = $1', [s0])).length === 1, `${add.map((x) => x.status)} ${notOff.status} ${denyMk.status}`);

      // Buổi bù lại nghỉ, có buổi bù khác; sau đó mở lại buổi gốc -> gỡ cả chuỗi
      const mk2 = add.find((x) => x.status === 200).data.id;
      const again = await cancel(mk2, { reason: 'Lại bận', makeup: { ...slot, startPeriod: 7, endPeriod: 9 } });
      const other = await session({ date: D0, room: 'QN-1', cls: A2, name: 'QN Giành phòng', code: 'QN778', teacher: 'QN Cô C' });
      const reopen = (token, force = '') => call('DELETE', `/api/schedules/admin/${s0}/cancel${force}`, { token });
      const ask = await reopen(ADM), denyRe = await reopen(SV);
      await q('DELETE FROM schedules WHERE id = $1', [other]);
      const open = await Promise.all([reopen(ADM), reopen(ADM)]);
      const chain = (await q(`SELECT COUNT(*)::int AS n FROM schedules WHERE note LIKE '%Học bù buổi%' AND class_name = $1`, [A1]))[0].n;
      n = await news(a);
      check('TC-NG24', 'Đúng', 'Mở lại buổi học: phòng đã có lịch khác thì hỏi lại; gỡ mọi buổi bù; bấm 2 lần', 'DELETE /admin/:id/cancel', '409 hỏi lại; SV 403; 200 + 409; 0 buổi bù; tin "Vẫn học như cũ"', again.status === 200 && ask.status === 409 && ask.data.requireConfirmation === true && denyRe.status === 403 && open.map((x) => x.status).sort().join() === '200,409' && chain === 0 && /^Vẫn học như cũ/.test(n[0].title) && (await mine(a)).find((x) => x.id === s0)?.cancelled === false, `${again.status} ${ask.status} ${denyRe.status} ${open.map((x) => x.status)} ${chain} ${n[0]?.title}`);

      const s1 = await session({ date: D0, start: 7, end: 9, room: 'QN-1', planId: pA });
      await session({ date: D0, start: 7, end: 9, room: 'QN-1', cls: A2, name: 'QN Trùng sẵn', code: 'QN779' });
      await cancel(s1, { reason: 'x' });
      const force = await call('DELETE', `/api/schedules/admin/${s1}/cancel?force=1`, { token: ADM });
      check('TC-NG25', 'Biên', 'Lịch vốn đã trùng từ file Excel vẫn mở lại được sau khi xác nhận', '?force=1', '200', force.status === 200, force.status);

      // Nạp đè Excel: nhắc số buổi đang nghỉ
      await cancel(s0, { reason: 'x' });
      const { countScope, scopeParams } = require(path.join(SERVER, 'utils', 'sharedClasses'));
      const cnt = await db.runAsSchool(1, () => countScope(db, scopeParams(HT, '23', null)));
      check('TC-NG26', 'Biên', 'Nạp đè lịch: đếm riêng buổi đang nghỉ/học bù để nhắc', 'countScope', 'off = 1', cnt.off === 1 && cnt.n > 1, short(cnt));
      await q('DELETE FROM schedules WHERE id = $1', [s0]);
      check('TC-NG27', 'Toàn vẹn', 'Xóa hẳn buổi học: tin đã gửi vẫn đọc được', 'DELETE schedules', 'Tin còn, không lỗi', (await news(a)).length > 0, (await news(a)).length);
    } finally {
      app.set('io', oldIo);
      await clean();
    }
  };

  // ---------- 3. Thông báo đẩy ----------
  const runPush = async ({ ADM, SV }) => {
    await clean();
    const oldSend = push.transport.send;
    const keysOf = () => { const e = crypto.createECDH('prime256v1'); return { p256dh: e.generateKeys().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') }; };
    const sub = (name, host = 'fcm.googleapis.com/fcm/send') => ({ endpoint: `https://${host}/qn-${name}`, keys: keysOf() });
    const P = '/api/notifications/push';
    try {
      const off = await call('GET', `${P}/key`, { token: SV }), offSub = await call('POST', `${P}/subscribe`, { token: SV, body: sub('x') }), guest = await call('GET', `${P}/key`);
      check('TC-NG30', 'Biên', 'Server chưa có khóa VAPID', 'GET /push/key, POST /push/subscribe', 'enabled=false; 503; khách 401', off.data.enabled === false && offSub.status === 503 && guest.status === 401, `${short(off.data)} ${offSub.status} ${guest.status}`);
      const k = webpush.generateVAPIDKeys();
      process.env.VAPID_PUBLIC_KEY = 'sai'; process.env.VAPID_PRIVATE_KEY = 'sai';
      const wrongKey = (await call('GET', `${P}/key`, { token: SV })).data.enabled;
      process.env.VAPID_PUBLIC_KEY = k.publicKey; process.env.VAPID_PRIVATE_KEY = k.privateKey;
      const on = await call('GET', `${P}/key`, { token: SV });
      check('TC-NG31', 'Bảo mật', 'Khóa sai thì tắt; khóa đúng chỉ trả khóa công khai', 'GET /push/key', 'false; true, không lộ khóa riêng', wrongKey === false && on.data.enabled === true && on.data.publicKey === k.publicKey && !JSON.stringify(on.data).includes(k.privateKey), `${wrongKey} ${on.data.enabled}`);

      const a = await student('pa', A1), b = await student('pb', A1);
      const subscribe = (id, body) => call('POST', `${P}/subscribe`, { token: tok(id), body });
      const evil = ['127.0.0.1:5432/x', 'localhost/x', 'fcm.googleapis.com.evil.test/x', 'evil.test/fcm.googleapis.com', 'u:p@fcm.googleapis.com/x', 'fcm.googleapis.com:8443/x'].map((h) => ({ endpoint: `https://${h}`, keys: keysOf() }));
      evil.push({ endpoint: 'http://fcm.googleapis.com/x', keys: keysOf() }, { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'ngan', auth: 'x' } }, {}, { endpoint: `https://fcm.googleapis.com/${'x'.repeat(2000)}`, keys: keysOf() });
      const evilR = [];
      for (const e of evil) evilR.push((await subscribe(a, e)).status);
      check('TC-NG32', 'Bảo mật', 'Địa chỉ nội bộ, tên miền giả, http, khóa hỏng, quá dài', '10 đăng ký giả', 'Đều 400', evilR.every((x) => x === 400), evilR.join());

      const s1 = sub('may1'), ok = [await subscribe(a, s1), await subscribe(a, s1), await subscribe(a, sub('may2', 'web.push.apple.com')), await subscribe(a, sub('may3', 'updates.push.services.mozilla.com/wpush/v2'))];
      const devices = async (id) => (await q('SELECT endpoint FROM push_subscriptions WHERE user_id = $1 ORDER BY id', [id])).map((x) => x.endpoint.split('/qn-')[1]);
      const d1 = await devices(a);
      await subscribe(b, s1); // người khác đăng nhập trên cùng máy
      const moved = [await devices(a), await devices(b)];
      const steal = await call('POST', `${P}/unsubscribe`, { token: tok(b), body: { endpoint: 'https://web.push.apple.com/qn-may2' } });
      check('TC-NG33', 'Phân quyền', 'Bật 2 lần một máy; đổi tài khoản trên cùng máy; gỡ máy người khác', 'subscribe / unsubscribe', '3 máy; máy 1 chuyển sang b; máy của a còn nguyên', ok.every((x) => x.status === 200) && d1.length === 3 && moved[0].join() === 'may2,may3' && moved[1].join() === 'may1' && steal.status === 200 && (await devices(a)).length === 2, short([d1, moved]));

      const sent = [];
      push.transport.send = async (s, payload) => {
        sent.push({ to: s.endpoint.split('/qn-')[1], ...JSON.parse(payload) });
        if (s.endpoint.endsWith('may3')) throw Object.assign(new Error('gone'), { statusCode: 410 });
        if (s.endpoint.endsWith('may2')) throw Object.assign(new Error('busy'), { statusCode: 503 });
      };
      const id = await session({ date: await day(2) });
      const r = await call('POST', `/api/schedules/admin/${id}/cancel`, { token: ADM, body: { reason: 'Thầy ốm' } });
      const done = await until(async () => (await devices(a)).join() === 'may2');
      check('TC-NG34', 'Đúng', 'Báo nghỉ đẩy tin tới mọi máy; máy đã gỡ (410) bị xóa, máy lỗi tạm (503) giữ lại', 'POST cancel', '200; 3 máy nhận; còn may2 và may1', r.status === 200 && done && sent.map((x) => x.to).sort().join() === 'may1,may2,may3' && sent.every((x) => /^Nghỉ học: QN/.test(x.title) && /Thầy ốm/.test(x.body) && x.tab === 'schedule' && x.tag === `buoi-${id}`), `${r.status} ${short(sent)}`);

      push.transport.send = async () => { throw new Error('mất mạng'); };
      const r2 = await call('DELETE', `/api/schedules/admin/${id}/cancel`, { token: ADM });
      check('TC-NG35', 'Biên', 'Dịch vụ đẩy hỏng hoàn toàn', 'DELETE cancel', 'Vẫn 200, chuông vẫn có tin', r2.status === 200 && (await news(a)).length === 2, `${r2.status}`);

      for (let i = 10; i < 17; i++) await subscribe(b, sub(`may${i}`));
      const five = await devices(b);
      const gone = await call('POST', `${P}/unsubscribe`, { token: tok(b), body: { endpoint: 'https://fcm.googleapis.com/fcm/send/qn-may16' } });
      check('TC-NG36', 'Biên', 'Quá nhiều thiết bị; tắt thông báo', '8 máy', 'Giữ 5 máy mới nhất; tắt còn 4', five.join() === 'may12,may13,may14,may15,may16' && gone.status === 200 && (await devices(b)).length === 4, five.join());
      await q('DELETE FROM users WHERE id = $1', [b]);
      check('TC-NG37', 'Toàn vẹn', 'Xóa sinh viên', 'DELETE users', 'Không còn thiết bị, tin', (await q('SELECT (SELECT COUNT(*) FROM push_subscriptions WHERE user_id = $1)::int + (SELECT COUNT(*) FROM student_notifications WHERE user_id = $1)::int AS n', [b]))[0].n === 0, '');
    } finally {
      push.transport.send = oldSend;
      delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY;
      await clean();
    }
  };

  // ---------- 4. Xóa lịch, học liệu mới, đổi lịch, nhắc lịch thi, giữ chuỗi, tiến độ (APP1, NHAC1, TD1, OFF1) ----------
  const runApp = async ({ ADM, SV }) => {
    await clean();
    const { runReminders } = require(path.join(SERVER, 'utils', 'reminders'));
    const oldSend = push.transport.send;
    const emitted = [];
    const io = { to(rooms) { return { emit: (event, data) => emitted.push({ rooms: [].concat(rooms).map((x) => Number(String(x).replace('sys:user:', ''))), event, data }), except() { return this; } }; }, emit() {} };
    const oldIo = app.get('io');
    app.set('io', io);
    const wipeDocs = () => q(`DELETE FROM admin_library_resources WHERE title LIKE 'QN %'`);
    try {
      const [YESTERDAY, D0, D1, D3, D5, D40, D45] = await Promise.all([-1, 0, 1, 3, 5, 40, 45].map(day));
      const pA = await plan(HT, A1, 'QN101', 'QN Cơ sở dữ liệu');
      await plan(CN, B1, 'QC201', 'QN Nhập môn dữ liệu');
      const a = await student('app-a', A1), b = await student('app-b', B1, { major: CN }), a2 = await student('app-a2', A2), la = await student('app-la', null, { major: '', cohort: null, status: 'pending' });

      // Xóa lịch
      const s1 = await session({ date: D3, planId: pA });
      const own = (await call('POST', '/api/schedules', { token: tok(a), body: { title: 'QN Tự học', specificDate: D3, startPeriod: 7, endPeriod: 8 } })).data.data.id;
      const del = (id, who) => call('DELETE', `/api/schedules/${id}`, { token: tok(who) });
      const scope = (await mine(a)).filter((x) => [s1, own].includes(x.id)).map((x) => x.scheduleScope).sort().join();
      const dr = [await del(s1, a), await del(own, b), await del(own, a), await del(own, a), await call('DELETE', `/api/schedules/${own}`)].map((x) => x.status).join();
      const left = (await q('SELECT id FROM schedules WHERE id = ANY($1::int[])', [[s1, own]])).map((x) => x.id);
      check('TC-AP01', 'Phân quyền', 'Xóa lịch trường / lịch người khác / lịch của mình / lần hai / khách', 'DELETE /schedules/:id', '404,404,200,404,401; lịch trường còn', dr === '404,404,200,404,401' && left.join() === String(s1) && scope === 'academic,personal', `${dr} ${scope}`);

      // Học liệu mới chỉ tới đúng ngành hoặc môn đang học
      await wipeDocs();
      const doc = (title, subject, majors, codes = []) => q(
        `INSERT INTO admin_library_resources (title, subject_name, faculty_majors, related_codes, resource_type, is_published, created_at) VALUES ($1, $2, $3::text[], $4::text[], 'doc', TRUE, NOW() + INTERVAL '1 hour')`, [title, subject, majors, codes]);
      await doc('QN D1 ngành A', 'QN Môn khác', [HT]); await doc('QN D2 ngành B', 'QN Môn khác', [CN]); await doc('QN D3 môn A đang học', 'QN Cơ sở dữ liệu', [CN]);
      const docs = async (id) => ((await call('GET', '/api/student/notifications', { token: tok(id) })).data?.data || []).filter((n) => n.type === 'library').map((n) => (n.desc.match(/QN D\d/) || [''])[0]).filter(Boolean);
      const da = await docs(a), dbb = await docs(b), dl = await docs(la);
      check('TC-AP02', 'Đúng', 'Tin "Học liệu mới" theo ngành và môn đang học', 'GET /student/notifications', 'a: D3 rồi D1; b: D2, D3; chưa có ngành: cả 3', da.join() === 'QN D3,QN D1' && [...dbb].sort().join() === 'QN D2,QN D3' && dl.length === 3, `${da} | ${dbb} | ${dl}`);
      await doc('QN D4 chung', 'QN Kỹ năng', []); await doc('QN D5 chung', 'QN Kỹ năng', ['Tất cả']);
      const db2 = await docs(b);
      check('TC-AP03', 'Biên', 'Học liệu chung (không ghi ngành, "Tất cả"); tối đa 3 tin', 'GET /student/notifications', '3 tin, có D4 và D5', db2.length === 3 && db2.includes('QN D4') && db2.includes('QN D5'), db2.join());
      await wipeDocs();

      // Báo đổi lịch
      const put = (id, f) => call('PUT', `/api/schedules/admin/${id}`, { token: ADM, body: { specificDate: D3, startPeriod: 1, endPeriod: 3, room: 'QN-1', teacherName: 'QN Thầy A', scheduleType: 'study', ...f } });
      emitted.length = 0;
      const same1 = await put(s1, { note: 'chỉ ghi chú', teacherName: 'QN Cô B' });
      const quiet = (await news(a)).length;
      const mv = await put(s1, { room: 'QN-5' });
      let na = await news(a);
      check('TC-AP04', 'Đúng', 'Đổi phòng thì báo SV của buổi; đổi ghi chú, giảng viên thì không', 'PUT /schedules/admin/:id', '0 tin rồi 1 tin "Đổi lịch học", có phòng mới và cũ; lớp khác không có', same1.status === 200 && quiet === 0 && mv.status === 200 && /Đã báo cho 1 sinh viên/.test(mv.data.message) && na.length === 1 && na[0].title === 'Đổi lịch học: QN Cơ sở dữ liệu' && /QN-5.*QN-1/.test(na[0].desc) && (await news(a2)).length === 0 && emitted.length === 1 && emitted[0].rooms.join() === String(a), `${quiet} ${short(na)} ${mv.data.message}`);
      const far = await session({ date: D40, planId: pA, room: 'QN-7' }), old = await session({ date: YESTERDAY, planId: pA, room: 'QN-8' });
      await put(far, { specificDate: D45, room: 'QN-7' }); await put(old, { specificDate: YESTERDAY, room: 'QN-9' });
      check('TC-AP05', 'Biên', 'Sửa buổi còn hơn 30 ngày và buổi đã qua', 'PUT', 'Không báo', (await news(a)).length === 1, (await news(a)).length);

      // Nhắc lịch thi
      const e1 = await session({ date: D1, planId: pA, type: 'exam', start: 4, end: 5, room: 'QN-T1' });
      const e2 = await session({ date: D1, planId: pA, type: 'exam', start: 7, end: 8, room: 'QN-T2', cls: B1, major: CN, name: 'QN Nhập môn dữ liệu', code: 'QC201' });
      await q('UPDATE schedules SET cancelled_at = NOW() WHERE id = $1', [e2]);
      const mineExam = (await call('POST', '/api/schedules', { token: tok(b), body: { title: 'QN Thi ngoại ngữ', specificDate: D1, startPeriod: 1, endPeriod: 2, scheduleType: 'exam' } })).data.data.id;
      const examOf = async (id) => q(`SELECT title, body FROM student_notifications WHERE user_id = $1 AND type = 'exam' ORDER BY id`, [id]);
      const none = [await runReminders(io, 12), await runReminders(io, 23), await runReminders(io, 3)].every((x) => x.exams === 0);
      emitted.length = 0;
      await Promise.all([runReminders(io, 19), runReminders(io, 19)]);
      await runReminders(io, 21);
      const xa = await examOf(a), xb = await examOf(b);
      check('TC-AP06', 'Bấm trùng', 'Nhắc thi tối hôm trước, chạy 3 lượt (2 lượt cùng lúc); ngoài giờ không chạy', 'runReminders 19h x2, 21h', 'Mỗi SV đúng 1 tin; buổi thi đã nghỉ không nhắc; lịch thi tự thêm có nhắc', none && xa.length === 1 && xa[0].title === 'Ngày mai thi: QN Cơ sở dữ liệu' && /tiết 4–5, phòng QN-T1/.test(xa[0].body) && xb.length === 1 && xb[0].title === 'Ngày mai thi: QN Thi ngoại ngữ' && (await examOf(a2)).length === 0 && emitted.filter((x) => x.rooms.includes(a)).length === 1, `${short(xa)} ${short(xb)}`);
      check('TC-AP07', 'Đúng', 'Chuông hiện tin nhắc thi, mở thời khóa biểu', 'GET /student/notifications', 'Có tin, targetTab = schedule', (await news(a)).some((n) => /^Ngày mai thi/.test(n.title) && n.targetTab === 'schedule'), '');
      await put(e1, { specificDate: D5, startPeriod: 4, endPeriod: 5, room: 'QN-T1', scheduleType: 'exam' });
      const cleared = (await examOf(a)).length;
      na = await news(a);
      await put(e1, { specificDate: D0, startPeriod: 7, endPeriod: 8, room: 'QN-T1', scheduleType: 'exam' });
      const early = (await runReminders(io, 6)).exams, again = (await runReminders(io, 9)).exams;
      check('TC-AP08', 'Đúng', 'Dời ngày thi thì báo và nhắc lại; máy chủ ngủ tối qua thì nhắc bù buổi sáng', 'PUT, runReminders 6h, 9h', 'Tin "Đổi lịch thi"; bỏ dấu cũ; nhắc bù một lần "Hôm nay thi"', cleared === 0 && na[0]?.title === 'Đổi lịch thi: QN Cơ sở dữ liệu' && early === 1 && again === 0 && (await examOf(a))[0]?.title === 'Hôm nay thi: QN Cơ sở dữ liệu', `${cleared} ${na[0]?.title} ${early} ${again}`);
      await q(`DELETE FROM student_notifications WHERE type = 'exam'`);
      await q('UPDATE schedules SET start_period = 1, end_period = 2 WHERE id = $1', [e1]);
      check('TC-AP09', 'Biên', 'Ca thi sáng đã bắt đầu thì không nhắc nữa', 'runReminders 9h', '0', (await runReminders(io, 9)).exams === 0, '');

      // Nhắc giữ chuỗi
      const st = { giu: await student('st1', A1), daHoc: await student('st2', A1), matRoi: await student('st3', A1), khongMay: await student('st4', A1) };
      await q('UPDATE users SET current_streak = 6 WHERE id = ANY($1::int[])', [Object.values(st)]);
      for (const id of [st.giu, st.daHoc, st.khongMay]) await q(`INSERT INTO streak_logs (user_id, activity_date) VALUES ($1, $2)`, [id, YESTERDAY]);
      await q(`INSERT INTO streak_logs (user_id, activity_date) VALUES ($1, $2)`, [st.daHoc, D0]);
      const sent = [];
      push.transport.send = async (s, payload, options) => { sent.push({ to: s.endpoint, ttl: options.TTL, ...JSON.parse(payload) }); };
      const noKey = (await runReminders(io, 20)).streaks;
      const k = webpush.generateVAPIDKeys();
      process.env.VAPID_PUBLIC_KEY = k.publicKey; process.env.VAPID_PRIVATE_KEY = k.privateKey;
      for (const [i, id] of [st.giu, st.giu, st.daHoc, st.matRoi].entries()) await q(`INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, 'x', 'y')`, [id, `https://fcm.googleapis.com/qn-st${i}`]);
      const before = (await runReminders(io, 19)).streaks;
      await Promise.all([runReminders(io, 20), runReminders(io, 20)]);
      await runReminders(io, 21);
      const pu = sent.filter((x) => x.tag === 'chuoi-hoc');
      check('TC-AP10', 'Bấm trùng', 'Nhắc giữ chuỗi 20h–22h: chỉ người chưa học hôm nay, còn chuỗi, có bật thông báo', 'runReminders x4', '2 máy của một SV, mỗi máy 1 tin; mở Bài tập; hết hạn trong đêm', noKey === 0 && before === 0 && pu.length === 2 && pu.every((x) => /qn-st[01]$/.test(x.to) && x.title === 'Giữ chuỗi 6 ngày' && x.tab === 'tasks' && x.ttl <= 3 * 3600), short(pu));

      // Tiến độ
      const at = (id, subject, n, correct, ago = 0) => q(`INSERT INTO quiz_answer_attempts (user_id, subject, is_correct, created_at) SELECT $1, $2, g <= $4, NOW() - make_interval(days => $5) FROM generate_series(1, $3::int) g`, [id, subject, n, correct, ago]);
      await at(a, 'QN Cơ sở dữ liệu', 6, 2); await at(a, '[Hôm nay] qn cơ sở dữ liệu.pdf', 6, 2, 10); await at(a, 'QN Mạng', 20, 18, 10); await at(a, 'QN Ít câu', 3, 0); await at(a, 'QN Cũ', 5, 5, 40); await at(b, 'QN Của người khác', 9, 9);
      const pg = async (o) => call('GET', '/api/student/progress', o);
      const p = (await pg({ token: tok(a) })).data, p0 = (await pg({ token: tok(la) })).data, guest = await pg({}), idor = (await call('GET', `/api/student/progress?userId=${b}`, { token: tok(a) })).data;
      check('TC-AP11', 'Đúng', 'Tiến độ 30 ngày: gộp tên môn, môn cần ôn lên đầu, ít câu thì chưa kết luận', 'GET /student/progress', '35 câu, tuần này 9; CSDL 4/12 cần ôn; Mạng 90%', p.success && p.total === 35 && p.week === 9 && p.subjects.length === 3 && p.subjects[0].weak && p.subjects[0].total === 12 && p.subjects[0].rate === 33 && p.subjects[1].rate === 90 && !p.subjects[1].weak && !p.subjects[2].weak, short(p));
      check('TC-AP12', 'IDOR', 'Chưa làm bài; khách; gửi userId của người khác', 'GET /student/progress', 'total 0, rate null; 401; vẫn là của mình', p0.total === 0 && p0.rate === null && guest.status === 401 && JSON.stringify(idor) === JSON.stringify(p), `${short(p0)} ${guest.status}`);

      // Lưu bài làm đề
      const rec = await call('POST', '/api/exams/attempt', { token: tok(b), body: { answers: [{ subject: 'QN Đề', isCorrect: true, selected: 'A' }, { subject: 'QN Đề', isCorrect: false, selected: 'C' }] } });
      const p2 = (await pg({ token: tok(b) })).data;
      check('TC-AP13', 'Đúng', 'Nộp đề trong Thư viện: có trong Tiến độ', 'POST /exams/attempt', '2 câu, 50%', rec.data.recorded === 2 && p2.subjects.find((x) => x.name === 'QN Đề')?.rate === 50, short(p2));

      // Lỗi CSDL khi tải lịch: không được trả rỗng (app sẽ xóa lịch đang lưu)
      const realQuery = db.query;
      db.query = (text, params) => (/AS "makeupFor"/.test(text) ? Promise.reject(Object.assign(new Error('qn mất kết nối'), { code: '57P01' })) : realQuery(text, params));
      const broken = await call('GET', '/api/schedules/student-schedule', { token: tok(a) });
      db.query = realQuery;
      check('TC-AP14', 'Biên', 'CSDL lỗi khi tải thời khóa biểu', 'GET /student-schedule', 'success = false, không lộ câu lỗi', broken.status >= 500 && broken.data.success === false && !/qn mất/.test(JSON.stringify(broken.data)), `${broken.status} ${short(broken.data)}`);
    } finally {
      push.transport.send = oldSend;
      app.set('io', oldIo);
      delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY;
      await wipeDocs();
      await clean();
    }
  };

  return async (ctx) => {
    await runReceivers();
    await runCancel(ctx);
    await runPush(ctx);
    await runApp(ctx);
  };
};
