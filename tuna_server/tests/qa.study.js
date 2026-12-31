// tests/qa.study.js — Ca kiểm thử cho liên kết Đào tạo ↔ Học liệu (CT5, MJ3, EX2, LC1, ST1, SC-GHEP1).
// Nằm trong bộ QA chung (npm run test:qa). Chạy riêng cho nhanh khi sửa phần này: QA_ONLY=study npm run test:qa
const XLSX = require('xlsx');

module.exports = ({ q, call, check, short, tok, PORT }) => {
  const HT = 'QS Hệ thống', CN = 'QS Công nghệ', HT2 = 'QS Hệ thống mới';
  const A1 = 'QSHT2311', A2 = 'QSHT2312', B1 = 'QSCN2311';
  const sheet = (rows) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'S');
    return new Blob([XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })]);
  };
  const upload = async (path, token, rows, fields) => {
    const fd = new FormData();
    fd.append('file', sheet(rows), 'f.xlsx');
    Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
    const res = await fetch(`http://127.0.0.1:${PORT}${path}`, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const E = encodeURIComponent;
  const plan = async (major, cls, sem, code, name, cohort = 'K23') => (await q(
    `INSERT INTO curriculum_plans (major_code, major_name, cohort, class_name, academic_year, semester_index, semester_name, subject_code, subject_name, credits)
     VALUES ($1, $2, $3, $4, '2023-2024', $5, 'Học kỳ', $6, $7, 3) RETURNING id`,
    [major === CN ? 'QSCN' : 'QSHT', major, cohort, cls, sem, code, name]
  ))[0].id;
  const student = async (email, name, major, cls, approved = true) => (await q(
    `INSERT INTO users (email, name, role, faculty, cohort, class_name, is_active, is_verified, verification_status, school_id)
     VALUES ($1, $2, 'student', $3, 'K23', $4, true, $5, $6, 1) RETURNING id`,
    [email, name, major, cls, approved, approved ? 'approved' : 'pending']
  ))[0].id;
  const day = async (n) => (await q(`SELECT TO_CHAR((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + $1::int, 'YYYY-MM-DD') AS d`, [n]))[0].d;
  const list = async (ADM, p) => (await call('GET', `/api/schedules/admin/list?${new URLSearchParams({ major: 'all', cohort: 'all', className: 'all', type: 'all', ...p })}`, { token: ADM })).data?.data || [];
  const mySchedule = async (id) => (await call('GET', '/api/schedules/student-schedule', { token: tok(id) })).data?.data || [];

  const clean = async () => {
    await q(`DELETE FROM schedules WHERE faculty_major LIKE 'QS %' OR class_name LIKE 'QS%' OR room LIKE 'QS-%'`);
    await q(`DELETE FROM users WHERE email LIKE 'qs-%'`);
    await q(`DELETE FROM exam_tests WHERE subject_name LIKE 'QS %'`);
    await q(`DELETE FROM questions WHERE subject LIKE 'QS %'`);
    await q(`DELETE FROM admin_library_resources WHERE subject_name LIKE 'QS %'`);
    await q(`DELETE FROM curriculum_plans WHERE major_name LIKE 'QS %'`);
    await q(`DELETE FROM faculty_majors WHERE major_name LIKE 'QS %'`);
  };
  const setup = async () => {
    await clean();
    await q(`INSERT INTO faculty_majors (major_code, major_name, semesters_per_year, is_active, applied_cohort) VALUES ('QSHT', $1, 3, true, 'K23'), ('QSCN', $2, 3, true, 'K23')`, [HT, CN]);
  };

  // ---------------- Đợt 1 ----------------
  const runLinks = async ({ ADM }) => {
    await setup();
    try {
      // [CT5] Nạp lại khung: lịch vẫn nối đúng môn
      const p1 = await plan(HT, A1, 1, 'QS101', 'QS Cơ sở dữ liệu');
      const p2 = await plan(HT, A1, 1, 'QS102', 'QS Mạng');
      await plan(HT, A1, 10, 'QS110', 'QS Đồ án');
      const mk = async (planId, code, name, room, note = null, cls = A1) => (await q(
        `INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, subject_code, title, schedule_type, specific_date, day_of_week, start_period, end_period, room, note)
         VALUES ('academic', $1, 'K23', $2, $3, $4, $5, 'study', CURRENT_DATE + 3, 2, 1, 3, $6, $7) RETURNING id`, [HT, cls, planId, code, name, room, note]))[0].id;
      const s1 = await mk(p1, 'QS101', 'QS Cơ sở dữ liệu', 'QS-1');
      const s2 = await mk(p2, 'QS102', 'QS Mạng', 'QS-2', 'mang laptop');
      const s3 = await mk(null, 'qs101', 'QS Cơ sở dữ liệu', 'QS-3'); // đã mất liên kết từ trước
      await mk(null, 'QS999', 'QS Kỳ mười', 'QS-4', '[HK10]');
      const HEAD = [['Học kỳ 1'], ['TT', 'Mã HP', 'Tên HP', 'Cấu trúc', 'BB', 'TC']];
      const file = [...HEAD, [1, 'QS101', 'QS Cơ sở dữ liệu', '3(3,0,0)', 3], [2, 'QS103', 'QS Môn mới', '3(3,0,0)', 3]];
      let r = await upload('/api/curriculum/upload-excel', ADM, file, { target_major: HT, target_cohort: 'K23', target_class: A1 });
      const after = await q(`SELECT s.id, p.subject_code, s.note FROM schedules s LEFT JOIN curriculum_plans p ON p.id = s.curriculum_plan_id WHERE s.id = ANY($1::int[]) ORDER BY s.id`, [[s1, s2, s3]]);
      check('TC-CT51', 'Đúng', 'Nạp lại khung CTĐT: lịch nối sang môn mới, lịch mất liên kết cũ cũng được nối', 'POST /curriculum/upload-excel', 's1, s3 -> QS101', r.status === 200 && after[0].subject_code === 'QS101' && after[2].subject_code === 'QS101' && r.data.relinked === 2, `${r.status} ${short(after)}`);
      check('TC-CT52', 'Biên', 'Môn không còn trong khung mới mà vẫn có lịch', 'QS102', 'Giữ buổi học, ghi [HK1], báo tên môn', after[1].subject_code === null && after[1].note === '[HK1] mang laptop' && r.data.lostSubjects?.[0] === 'QS Mạng' && /QS Mạng/.test(r.data.message), short(after[1]));
      const hk1 = await list(ADM, { major: HT, year: '1', semester: '1' });
      check('TC-CT53', 'Đúng', 'Trang TKB kỳ 1 vẫn đủ lịch sau khi nạp lại khung, không lẫn kỳ 10', 'GET /schedules/admin/list', '3 buổi', hk1.length === 3 && !hk1.some((x) => x.room === 'QS-4'), short(hk1.map((x) => x.room)));
      const now = await q(`SELECT id, subject_code FROM curriculum_plans WHERE class_name = $1 ORDER BY subject_code`, [A1]);
      r = await call('DELETE', `/api/curriculum/subject/${now[0].id}?scope=group`, { token: ADM });
      const r2 = await call('DELETE', `/api/curriculum/subject/${now[1].id}`, { token: ADM });
      check('TC-CT54', 'Biên', 'Xóa môn đang có lịch / môn chưa có lịch', 'DELETE /curriculum/subject/:id', '409 kèm số buổi / 200', r.status === 409 && /2 buổi/.test(r.data.message) && r2.status === 200, `${r.status} ${short(r.data)} / ${r2.status}`);
      const pB = await plan(HT, A2, 1, 'QS101', 'QS Cơ sở dữ liệu');
      await q(`UPDATE schedules SET curriculum_plan_id = $1 WHERE id = $2`, [pB, s1]); // lịch lớp A1 lỡ nối vào khung lớp A2
      r = await call('DELETE', `/api/curriculum/subject/${pB}`, { token: ADM });
      const [moved] = await q(`SELECT curriculum_plan_id AS p FROM schedules WHERE id = $1`, [s1]);
      check('TC-CT55', 'Biên', 'Xóa môn ở lớp A2 khi lịch lớp A1 nối nhầm vào đó', 'DELETE', '200, lịch A1 chuyển về môn của A1', r.status === 200 && moved.p === now[0].id, `${r.status} ${short(moved)}`);

      // [MJ3] Đổi tên ngành
      const sv = await student('qs-1@student.ctuet.edu.vn', 'QS Một', HT, A1);
      await q(`INSERT INTO admin_library_resources (faculty_majors, subject_name, resource_type, title) VALUES (ARRAY[$1, $2], 'QS Cơ sở dữ liệu', 'doc', 'QS tài liệu')`, [HT, CN]);
      await q(`INSERT INTO exam_tests (title, subject_name, faculty_major) VALUES ('QS đề', 'QS Cơ sở dữ liệu', $1)`, [HT]);
      const [mj] = await q(`SELECT id FROM faculty_majors WHERE major_name = $1`, [HT]);
      const rename = (name) => call('PUT', `/api/majors/${mj.id}`, { token: ADM, body: { major_code: 'QSHT', major_name: name, applied_cohort: 'K23' } });
      r = await rename(CN);
      const tooLong = await rename('QS ' + 'x'.repeat(110));
      check('TC-MJ31', 'Biên', 'Đổi tên ngành trùng ngành khác / dài quá 100 ký tự', 'PUT /majors/:id', '400, 400', r.status === 400 && tooLong.status === 400, `${r.status} ${tooLong.status}`);
      r = await rename(HT2);
      const [cnt] = await q(`SELECT (SELECT COUNT(*)::int FROM curriculum_plans WHERE major_name = $1) AS plan, (SELECT COUNT(*)::int FROM users WHERE faculty = $1) AS sv,
        (SELECT COUNT(*)::int FROM schedules WHERE faculty_major = $1) AS sch, (SELECT COUNT(*)::int FROM exam_tests WHERE faculty_major = $1) AS ex,
        (SELECT faculty_majors FROM admin_library_resources WHERE title = 'QS tài liệu') AS lib`, [HT2]);
      check('TC-MJ32', 'Đúng', 'Đổi tên ngành: khung, hồ sơ SV, lịch, học liệu, đề thi đều đổi theo', 'PUT /majors/:id', 'Mọi bảng có tên mới; học liệu giữ ngành thứ hai', r.status === 200 && cnt.plan > 0 && cnt.sv === 1 && cnt.sch === 4 && cnt.ex === 1 && short(cnt.lib) === short([HT2, CN]), short(cnt));
      await rename(HT);
      await q(`DELETE FROM users WHERE id = $1`, [sv]);
    } finally { await clean(); }
  };

  const runExams = async ({ ADM, SV }) => {
    await setup();
    try {
      const SUBJ = 'QS Đề thi';
      const item = (text, correct = 'A', a = 'Một') => ({ questionText: text, optionA: a, optionB: 'Hai', optionC: 'Ba', optionD: 'Bốn', correctOption: correct });
      const make = (title, items, extra = {}) => call('POST', '/api/exams/admin/create', { token: ADM, body: { title, subjectName: SUBJ, facultyMajor: HT, examType: 'multiple_choice', items, ...extra } });
      const e1 = await make('QS đề 1', [item('QS câu 1?'), item('QS câu 2?')]);
      const e2 = await make('QS đề 2', [item('QS câu 1?'), item('QS câu 3?'), item('QS câu 3?')]);
      const nQ = async () => (await q(`SELECT COUNT(*)::int AS n FROM questions WHERE subject = $1`, [SUBJ]))[0].n;
      check('TC-EX21', 'Đúng', 'Đề mới có câu đã nằm trong ngân hàng', 'POST /exams/admin/create', '200; dùng lại câu cũ; câu lặp trong đề tính 1 lần', e1.status === 200 && e2.status === 200 && e2.data.totalQuestions === 2 && (await nQ()) === 3, `${e2.status} ${short(e2.data)} ${await nQ()}`);
      const bad = await make('QS đề 3', [item('QS câu 9?'), item('QS câu 1?', 'B')]);
      const [left] = await q(`SELECT (SELECT COUNT(*)::int FROM exam_tests WHERE title = 'QS đề 3') AS ex, (SELECT answer FROM questions WHERE subject = $1 AND question = 'QS câu 1?') AS a`, [SUBJ]);
      check('TC-EX22', 'Biên', 'Câu trùng nội dung nhưng khác đáp án với đề khác', 'đáp án B thay vì A', '409, chỉ rõ câu 2; không tạo đề, không sửa đề cũ', bad.status === 409 && short(bad.data.rows) === '[2]' && left.ex === 0 && left.a === 'A' && (await nQ()) === 3, `${bad.status} ${short(bad.data)} ${short(left)}`);
      const xl = await upload('/api/library/exams/upload-excel', ADM, [['Câu hỏi', 'Đáp án A', 'Đáp án B', 'Đáp án C', 'Đáp án D', 'Đáp án đúng'], ['QS câu 1?', 'Một', 'Hai', 'Ba', 'Bốn', 'A'], ['QS câu 5?', 'a', 'b', 'c', 'd', 'C']], { title: 'QS đề Excel', subjectName: SUBJ, facultyMajor: HT, examType: 'multiple_choice' });
      check('TC-EX23', 'Đúng', 'Nạp đề Excel có câu trùng (phương án lưu khác dạng)', 'POST /library/exams/upload-excel', '200, đề 2 câu, ngân hàng thêm 1', xl.status === 200 && (await nQ()) === 4, `${xl.status} ${short(xl.data)}`);
      const [q5] = await q(`SELECT options, answer FROM questions WHERE subject = $1 AND question = 'QS câu 5?'`, [SUBJ]);
      check('TC-EX29', 'Đúng', 'Excel có cột "Đáp án A..D" và "Đáp án đúng"', 'đáp án đúng = C', 'Phương án C = "c", đáp án = C (trước đây C lấy nội dung câu hỏi, đáp án luôn A)', q5?.answer === 'C' && q5?.options?.C === 'c', short(q5));
      const card = await make('QS thẻ', [{ frontText: 'QS câu 1?', backText: 'Định nghĩa' }], { examType: 'flashcard' });
      const quizAfter = await q(`SELECT answer, flashcard_data->>'back' AS back FROM questions WHERE subject = $1 AND question = 'QS câu 1?'`, [SUBJ]);
      check('TC-EX24', 'Biên', 'Bộ thẻ có mặt trước trùng câu trắc nghiệm', 'examType flashcard', '200; câu trắc nghiệm còn nguyên, có thêm thẻ', card.status === 200 && quizAfter[0].answer === 'A' && quizAfter[0].back === 'Định nghĩa', `${card.status} ${short(quizAfter)}`);

      const bank = async () => ((await call('GET', `/api/ai/bank-questions?subject=${E(SUBJ)}&count=50`)).data?.questions || []).map((x) => x.question).sort();
      await call('PATCH', `/api/exams/admin/${e1.data.examId}/toggle`, { token: ADM });
      let b = await bank();
      check('TC-EX25', 'Rò rỉ', 'Ẩn đề 1: câu chỉ thuộc đề 1 không ra bài hằng ngày', 'GET /ai/bank-questions', 'Mất câu 2, còn câu 1 (đề khác đang mở)', !b.includes('QS câu 2?') && b.includes('QS câu 1?') && b.includes('QS câu 3?'), short(b));
      await call('DELETE', `/api/exams/admin/${e1.data.examId}`, { token: ADM });
      b = await bank();
      const [h] = await q(`SELECT status FROM questions WHERE subject = $1 AND question = 'QS câu 2?'`, [SUBJ]);
      check('TC-EX26', 'Rò rỉ', 'Xóa đề đang ẩn', 'DELETE /exams/admin/:id', 'Câu 2 vẫn không phát ra (chuyển "Đã ẩn")', !b.includes('QS câu 2?') && h.status === 'hidden', `${short(b)} ${h.status}`);
      await call('DELETE', `/api/library/exam_${e2.data.examId}`, { token: ADM });
      b = await bank();
      check('TC-EX27', 'Đúng', 'Xóa đề đang mở', 'DELETE /library/exam_:id', 'Câu 3 vẫn ở ngân hàng như trước', b.includes('QS câu 3?'), short(b));
      const deny = await call('POST', '/api/exams/admin/create', { token: SV, body: { title: 'x', subjectName: SUBJ, items: [item('x?')] } });
      check('TC-EX28', 'Phân quyền', 'Sinh viên tạo đề', 'token SV', '403', deny.status === 403, deny.status);
    } finally { await clean(); }
  };

  // ---------------- Đợt 2: một buổi, nhiều lớp ----------------
  const runShared = async ({ ADM, SV }) => {
    await setup();
    try {
      for (const cls of [A1, A2]) { await plan(HT, cls, 2, 'QS201', 'QS Đại số'); await plan(HT, cls, 2, 'QS202', 'QS Triết'); }
      await plan(CN, B1, 3, 'QC301', 'QS Đại số'); // ngành khác: mã khác, kỳ khác, cùng tên
      const svA = await student('qs-a@student.ctuet.edu.vn', 'QS A', HT, A1);
      const svB = await student('qs-b@student.ctuet.edu.vn', 'QS B', CN, B1);
      const D = await day(5), D2 = await day(6);
      const subs = (await call('GET', `/api/schedules/available-subjects?major=${E(HT)}&cohort=K23&semesterIndex=2`, { token: ADM })).data.data;
      check('TC-LC01', 'Đúng', 'Hộp Thêm lịch: hai lớp cùng khóa, mỗi môn hiện một lần', 'GET /schedules/available-subjects', '2 môn', subs.length === 2, short(subs.map((x) => x.subject_code)));
      const planA2 = (await q(`SELECT id FROM curriculum_plans WHERE class_name = $1 AND subject_code = 'QS201'`, [A2]))[0].id;
      const body = { facultyMajor: HT, cohort: 'K23', className: A1, curriculumPlanId: planA2, specificDate: D, startPeriod: 1, endPeriod: 3, room: 'QS-10', teacherName: 'QS Thầy', sharedClasses: [B1.toLowerCase(), A1, B1] };
      let r = await call('POST', '/api/schedules/admin/create', { token: ADM, body });
      const sid = r.data?.id;
      const link = (await q(`SELECT s.curriculum_plan_id AS p, a.id AS own, (SELECT COUNT(*)::int FROM schedule_classes WHERE schedule_id = s.id) AS n, (SELECT p.subject_code FROM schedule_classes c JOIN curriculum_plans p ON p.id = c.curriculum_plan_id WHERE c.schedule_id = s.id) AS code
        FROM schedules s JOIN curriculum_plans a ON a.class_name = $2 AND a.subject_code = 'QS201' WHERE s.id = $1`, [sid, A1]))[0];
      check('TC-LC02', 'Đúng', 'Tạo buổi cho 2 lớp khác ngành (gõ thường, lặp lớp)', 'sharedClasses', '1 buổi, 1 lớp học cùng nối đúng môn của ngành kia; lớp chính nối khung của chính nó', r.status === 200 && link.n === 1 && link.code === 'QC301' && link.p === link.own, `${r.status} ${short(link)}`);
      const a = await mySchedule(svA), b = await mySchedule(svB);
      check('TC-LC03', 'Đúng', 'SV hai lớp cùng thấy buổi học chung, mỗi người một lần', 'GET /student-schedule', '1 và 1, cùng id', a.length === 1 && b.length === 1 && a[0].id === sid && b[0].id === sid, `${short(a)} ${short(b)}`);
      const inHT = await list(ADM, { major: HT, cohort: 'K23', year: '1', semester: '2' });
      const inCN = await list(ADM, { major: CN, cohort: 'K23', className: B1, year: '1', semester: '3' });
      const wrong = await list(ADM, { major: CN, cohort: 'K23', year: '1', semester: '2' });
      check('TC-LC04', 'Đúng', 'Trang TKB: lọc theo từng ngành/lớp/kỳ đều thấy buổi chung', 'GET /admin/list', 'HT kỳ 2: có; CN kỳ 3: có; CN kỳ 2: không', inHT.length === 1 && inCN.length === 1 && wrong.length === 0 && short(inHT[0].sharedClasses.map((x) => x.toUpperCase())) === short([B1]), `${inHT.length} ${inCN.length} ${wrong.length} ${short(inHT[0]?.sharedClasses)}`);
      const put = (extra) => call('PUT', `/api/schedules/admin/${sid}`, { token: ADM, body: { ...body, sharedClasses: undefined, ...extra } });
      r = await put({ room: 'QS-11', specificDate: D2 });
      const b2 = await mySchedule(svB);
      check('TC-LC05', 'Đúng', 'Đổi phòng/ngày (app cũ không gửi danh sách lớp)', 'PUT /admin/:id', '200; lớp học cùng còn nguyên và thấy phòng mới', r.status === 200 && b2[0]?.room === 'QS-11' && b2[0]?.date === D2, `${r.status} ${short(b2)}`);
      const unknown = await put({ sharedClasses: ['QSXX9999'] });
      const many = await put({ sharedClasses: Array.from({ length: 11 }, (_, i) => `QSL${i}`) });
      const keep = (await q(`SELECT COUNT(*)::int AS n FROM schedule_classes WHERE schedule_id = $1`, [sid]))[0].n;
      check('TC-LC06', 'Biên', 'Lớp không tồn tại / quá 10 lớp', 'PUT sharedClasses', '400, 400, dữ liệu giữ nguyên', unknown.status === 400 && many.status === 400 && keep === 1, `${unknown.status} ${many.status} ${keep}`);
      const c1 = await call('POST', '/api/schedules/admin/create', { token: ADM, body: { ...body, className: A2, specificDate: D2, room: 'QS-11', sharedClasses: [] } });
      const c2 = await call('POST', '/api/schedules/admin/create', { token: ADM, body: { ...body, className: A2, specificDate: D2, room: 'QS-12', teacherName: 'QS Khác', sharedClasses: [B1] } });
      check('TC-LC07', 'Biên', 'Xếp trùng phòng / thêm lớp đang bận giờ đó', 'POST /admin/create', '409 có gợi ý thêm lớp; 409 nêu lớp bận', c1.status === 409 && /Các lớp học cùng/.test(c1.data.message) && c2.status === 409 && c2.data.message.includes(B1.slice(0, 6)), `${c1.status} ${short(c1.data)} / ${c2.status} ${short(c2.data)}`);

      // Gắn lớp cho mọi buổi của môn: QS-13 (rảnh), QS-14 (B1 bận), QS-15 (giảng viên khác -> không đụng)
      const [dA, dB, dC] = [await day(12), await day(13), await day(14)];
      for (const [d, room, gv] of [[dA, 'QS-13', 'QS Thầy'], [dB, 'QS-14', 'QS Thầy'], [dC, 'QS-15', 'QS Thầy khác']]) await call('POST', '/api/schedules/admin/create', { token: ADM, body: { ...body, sharedClasses: [], specificDate: d, room, teacherName: gv } });
      await q(`INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, title, schedule_type, specific_date, day_of_week, start_period, end_period, room) VALUES ('academic', $1, 'K23', $2, 'QS Bận', 'study', $3::date, 2, 2, 4, 'QS-16')`, [CN, B1, dB]);
      r = await put({ room: 'QS-11', specificDate: D2, sharedClasses: [B1], applyShared: true });
      const wide = await q(`SELECT s.room FROM schedule_classes c JOIN schedules s ON s.id = c.schedule_id ORDER BY s.room`);
      check('TC-LC14', 'Đúng', 'Áp dụng lớp học cùng cho mọi buổi của môn', 'PUT applyShared', 'QS-11 + QS-13; bỏ qua buổi lớp kia bận và buổi của giảng viên khác', r.status === 200 && wide.map((x) => x.room).join() === 'QS-11,QS-13' && /3 buổi/.test(r.data.message) && /1 lượt/.test(r.data.message), `${short(r.data)} ${short(wide)}`);
      await q(`DELETE FROM schedules WHERE room IN ('QS-13', 'QS-14', 'QS-15', 'QS-16')`);

      // Nạp lại khung của lớp học cùng, rồi nạp đè lịch của từng ngành
      const H = [['Học kỳ 3'], ['TT', 'Mã HP', 'Tên HP', 'CT', 'BB', 'TC'], [1, 'QC301', 'QS Đại số', '3(3,0,0)', 3]];
      r = await upload('/api/curriculum/upload-excel', ADM, H, { target_major: CN, target_cohort: 'K23', target_class: B1 });
      const [rel] = await q(`SELECT p.subject_code AS code FROM schedule_classes c LEFT JOIN curriculum_plans p ON p.id = c.curriculum_plan_id WHERE c.schedule_id = $1`, [sid]);
      const [pB] = await q(`SELECT id FROM curriculum_plans WHERE class_name = $1`, [B1]);
      const del = await call('DELETE', `/api/curriculum/subject/${pB.id}`, { token: ADM });
      check('TC-LC08', 'Đúng', 'Nạp lại khung của lớp học cùng; xóa môn đó', 'upload-excel, DELETE', 'Liên kết còn; xóa bị chặn 409', r.status === 200 && rel.code === 'QC301' && del.status === 409, `${r.status} ${short(rel)} ${del.status}`);
      const TH = ['Mã HP', 'Tên HP', 'Lớp', 'Ngày', 'Tiết BD', 'Tiết KT', 'Phòng', 'Giảng viên'];
      const vi = (d) => d.split('-').reverse().join('/');
      const tkb = (major, rows, cls = 'all') => upload('/api/schedules/admin/upload-excel', ADM, [TH, ...rows], { targetMajor: major, targetCohort: 'K23', targetClass: cls, isOverwrite: 'true' });
      r = await tkb(HT, [['QS202', 'QS Triết', A1, vi(D), 7, 9, 'QS-20', 'QS Cô']]);
      const after = await mySchedule(svB), afterA = await mySchedule(svA);
      check('TC-LC09', 'Đúng', 'Nạp đè lịch ngành HT không làm lớp CN mất buổi học chung', 'upload-excel isOverwrite', 'CN còn buổi; HT chỉ còn lịch mới', r.status === 200 && after.length === 1 && after[0].id === sid && afterA.length === 1 && afterA[0].title === 'QS Triết', `${r.status} ${short(after)} ${short(afterA)}`);
      const inCN2 = await list(ADM, { major: CN, cohort: 'K23', year: '1', semester: '3' });
      check('TC-LC10', 'Đúng', 'Buổi chuyển cho lớp CN làm lớp chính', 'GET /admin/list', 'lớp chính = QSCN2311, không còn lớp học cùng', inCN2.length === 1 && inCN2[0].className.toUpperCase() === B1 && inCN2[0].sharedClasses.length === 0 && inCN2[0].subjectCode === 'QC301', short(inCN2));
      r = await tkb(HT, [
        ['QS201', 'QS Đại số', `${B1}, ${A1}`, vi(D2), 1, 3, 'QS-11', 'QS Thầy'], // đúng buổi CN đang giữ
        ['QS202', 'QS Triết', `${A1} + ${A2}`, vi(D), 7, 9, 'QS-20', 'QS Cô'],
        ['QS202', 'QS Triết', A2, vi(D), 7, 9, 'QS-20', 'QS Cô'],
      ]);
      const allS = await q(`SELECT s.class_name, s.title, ARRAY(SELECT class_name::text FROM schedule_classes c WHERE c.schedule_id = s.id) AS w FROM schedules s WHERE s.room LIKE 'QS-%' ORDER BY s.id`);
      check('TC-LC11', 'Đúng', 'Excel: một ô nhiều lớp; dòng trùng buổi có sẵn thì ghép, không tạo buổi thứ hai', '3 dòng', '2 buổi; nạp 2, ghép 1, bỏ qua 1 dòng lặp', r.status === 200 && allS.length === 2 && r.data.imported === 2 && r.data.merged === 1 && r.data.skipped.length === 1 && allS[0].w[0] === A1 && allS[1].class_name === A1 && allS[1].w[0] === A2, `${short(r.data)} ${short(allS)}`);
      r = await tkb(CN, [['QC301', 'QS Đại số', B1, vi(D), 1, 2, 'QS-30', 'QS Mới']]);
      const a3 = await mySchedule(svA), b3 = await mySchedule(svB);
      check('TC-LC12', 'Đúng', 'Nạp đè lịch ngành CN: lớp HT vẫn giữ buổi chung', 'upload-excel isOverwrite', 'HT 2 buổi, CN 1 buổi mới', r.status === 200 && a3.length === 2 && b3.length === 1 && b3[0].room === 'QS-30', `${short(a3)} ${short(b3)}`);
      r = await call('DELETE', `/api/schedules/admin/${allS.length ? (await q(`SELECT id FROM schedules WHERE room = 'QS-20'`))[0].id : 0}`, { token: ADM });
      const orphan = (await q(`SELECT COUNT(*)::int AS n FROM schedule_classes c WHERE NOT EXISTS (SELECT 1 FROM schedules s WHERE s.id = c.schedule_id)`))[0].n;
      const deny = await call('PUT', `/api/schedules/admin/${sid}`, { token: SV, body });
      check('TC-LC13', 'Phân quyền', 'Xóa buổi chung dọn sạch liên kết; SV không sửa được', 'DELETE / PUT token SV', '200, 0 dòng thừa, 403', r.status === 200 && orphan === 0 && deny.status === 403, `${r.status} ${orphan} ${deny.status}`);
    } finally { await clean(); }
  };

  // ---------------- Đợt 2: học liệu, đề thi, gợi ý theo môn đang học ----------------
  const runLibrary = async ({ ADM, SV }) => {
    await setup();
    try {
      await plan(HT, A1, 2, 'QS301', 'QS Cơ sở dữ liệu');
      await plan(HT, A2, 2, 'QS301', 'QS Cơ sở dữ liệu');
      await plan(CN, B1, 3, 'QC301', 'QS Cơ sở dữ liệu');
      await plan(CN, B1, 3, 'QC302', 'QS Nhập môn dữ liệu');
      await plan(HT, A1, 5, 'QS305', 'QS Cơ sở dữ liệu nâng cao');
      const svA = await student('qs-a@student.ctuet.edu.vn', 'QS A', HT, A1);
      const svB = await student('qs-b@student.ctuet.edu.vn', 'QS B', CN, B1);
      const D = await day(3);
      await q(`INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, title, schedule_type, specific_date, day_of_week, start_period, end_period, room)
        SELECT 'academic', major_name, cohort, class_name, id, subject_name, 'study', $1::date, 2, 1, 3, 'QS-' || id FROM curriculum_plans WHERE subject_code IN ('QC302') OR (subject_code = 'QS301' AND class_name = $2)`, [D, A1]);

      let r = await call('GET', `/api/library/subject-scopes?name=${E('qs cơ sở dữ liệu')}&code=QS301`, { token: ADM });
      const sc = r.data?.data || [];
      const deny = await call('GET', '/api/library/subject-scopes?name=x', { token: SV });
      check('TC-ST01', 'Đúng', 'Ô "Áp dụng cho": tìm ngành/lớp có môn trùng tên', 'GET /library/subject-scopes', '2 ngành (mã khác nhau), HT có 2 lớp; không lẫn môn "nâng cao"; SV 403', sc.length === 2 && sc.find((x) => x.major === HT)?.cohorts[0].classes.length === 2 && sc.find((x) => x.major === CN)?.code === 'QC301' && deny.status === 403, `${short(sc)} ${deny.status}`);

      const batch = async (fields) => {
        const fd = new FormData();
        Object.entries({ year: 1, semester: 2, isPublished: 'true', items: JSON.stringify([{ resourceType: 'video', title: fields.title, embedUrl: 'https://youtu.be/x' }]), ...fields }).forEach(([k, v]) => fd.append(k, v));
        const res = await fetch(`http://127.0.0.1:${PORT}/api/library/batch`, { method: 'POST', headers: { Authorization: 'Bearer ' + ADM }, body: fd });
        return { status: res.status, data: await res.json().catch(() => null) };
      };
      const l1 = await batch({ title: 'QS tài liệu chung', subject: 'QS Cơ sở dữ liệu', subjectCode: 'QS301', facultyMajors: JSON.stringify([HT, CN]), relatedCodes: JSON.stringify(['qc302', 'QS301', 'qc302']) });
      const l2 = await batch({ title: 'QS nâng cao', subject: 'QS Cơ sở dữ liệu nâng cao', subjectCode: 'QS305', facultyMajors: JSON.stringify([HT]) });
      const item = (text) => ({ questionText: text, optionA: '1', optionB: '2', optionC: '3', optionD: '4', correctOption: 'A' });
      const ex = await call('POST', '/api/exams/admin/create', { token: ADM, body: { title: 'QS đề chung', subjectName: 'QS Cơ sở dữ liệu', subjectCode: 'QS301', facultyMajors: [HT, CN], relatedCodes: ['QC302'], examType: 'multiple_choice', items: [item('QS chung?')] } });
      await call('POST', '/api/exams/admin/create', { token: ADM, body: { title: 'QS đề nâng cao', subjectName: 'QS Cơ sở dữ liệu nâng cao', facultyMajor: HT, examType: 'multiple_choice', items: [item('QS nâng cao?')] } });
      const lib = async (token, p = '') => Object.fromEntries(((await call('GET', `/api/library${p}`, token ? { token } : {})).data?.all || []).filter((x) => /^QS/.test(x.title)).map((x) => [x.title, x]));
      const admLib = await lib(ADM);
      check('TC-ST02', 'Đúng', 'Lưu nhiều ngành + mã môn tương ứng cho học liệu và đề thi', 'POST /library/batch, /exams/admin/create', '2 ngành; mã tương ứng [QC302] (bỏ trùng, bỏ mã chính)', l1.status === 200 && l2.status === 200 && ex.status === 200 && short(admLib['QS tài liệu chung'].relatedCodes) === '["QC302"]' && admLib['QS đề chung'].facultyMajors.length === 2 && short(admLib['QS đề chung'].relatedCodes) === '["QC302"]' && short(admLib['QS đề nâng cao'].facultyMajors) === short([HT]), short(admLib['QS đề chung']));
      const onlyCN = await lib(ADM, `?major=${E(CN)}`);
      check('TC-ST03', 'Đúng', 'Lọc thư viện theo ngành thứ hai', `major=${CN}`, 'Có tài liệu chung và đề chung', Boolean(onlyCN['QS tài liệu chung'] && onlyCN['QS đề chung']) && !onlyCN['QS nâng cao'], short(Object.keys(onlyCN)));
      const a = await lib(tok(svA)), b = await lib(tok(svB)), guest = await lib(null);
      check('TC-ST04', 'Đúng', 'SV lớp gốc: đánh dấu đúng môn đang học, không lẫn môn tên gần giống', 'GET /library (token SV)', 'CSDL: đang học; CSDL nâng cao: không', a['QS tài liệu chung'].isStudying === true && a['QS đề chung'].isStudying === true && a['QS nâng cao'].isStudying === false && a['QS đề nâng cao'].isStudying === false, short(a['QS nâng cao']));
      check('TC-ST05', 'Đúng', 'SV ngành khác, môn đặt tên khác nhưng đã gắn mã tương ứng', 'QC302 "QS Nhập môn dữ liệu"', 'Tài liệu chung, đề chung: đang học', b['QS tài liệu chung'].isStudying === true && b['QS đề chung'].isStudying === true && b['QS nâng cao'].isStudying === false && guest['QS nâng cao'].isStudying === undefined, short(b['QS tài liệu chung']));
      const bank = async (s) => ((await call('GET', `/api/ai/bank-questions?subject=${E(s)}&count=50`)).data?.questions || []).map((x) => x.question);
      const b1 = await bank('QS Cơ sở dữ liệu'), b2 = await bank('QS Nhập môn dữ liệu'), b3 = await bank('%');
      check('TC-ST06', 'Đúng', 'Câu hỏi theo môn: đúng môn, có môn tương ứng; ký tự % không khớp mọi môn', 'GET /ai/bank-questions', '[chung], [chung], []', short(b1) === '["QS chung?"]' && short(b2) === '["QS chung?"]' && b3.length === 0, `${short(b1)} ${short(b2)} ${short(b3)}`);
      const id = admLib['QS đề chung'].id;
      const put = (body) => call('PUT', `/api/library/${id}`, { token: ADM, body: { title: 'QS đề chung', subject: 'QS Cơ sở dữ liệu', subjectCode: 'QS301', year: 1, semester: 2, isPublished: true, ...body } });
      r = await put({ facultyMajors: [CN, HT] });
      const kept = (await lib(ADM))['QS đề chung'];
      const r2 = await put({ facultyMajors: [HT], relatedCodes: [] });
      const cleared = (await lib(ADM))['QS đề chung'];
      check('TC-ST07', 'Đúng', 'Sửa đề: giữ đủ các ngành (trước đây chỉ giữ ngành đầu); app cũ không gửi mã tương ứng thì giữ nguyên', 'PUT /library/exam_:id', '2 ngành + [QC302]; sau đó 1 ngành + []', r.status === 200 && kept.facultyMajors.length === 2 && short(kept.relatedCodes) === '["QC302"]' && r2.status === 200 && cleared.facultyMajors.length === 1 && cleared.relatedCodes.length === 0, `${short(kept)} ${short(cleared)}`);
      r = await call('POST', '/api/student/recommendations', { token: tok(svA), body: {} });
      check('TC-ST08', 'Đúng', 'Gợi ý hôm nay khi SV chưa làm khảo sát', 'POST /student/recommendations {}', '200, nhắc tới môn trong lịch', r.status === 200 && JSON.stringify(r.data).includes('QS Cơ sở dữ liệu'), `${r.status} ${short(r.data)}`);
    } finally { await clean(); }
  };

  // ---------------- Đợt 3: môn học ghép (học vượt, học lại, cải thiện, đã học) ----------------
  const runCourses = async ({ ADM, SV }) => {
    await setup();
    try {
      await plan(HT, A1, 2, 'QS401', 'QS Mạng');
      await plan(HT, A1, 2, 'QS402', 'QS Toán');
      await plan(HT, A2, 2, 'QS401', 'QS Mạng');
      await plan(CN, B1, 3, 'QC401', 'QS Mạng');
      await plan(CN, B1, 3, 'QC402', 'QS Điện');
      const me = await student('qs-a@student.ctuet.edu.vn', 'QS A', HT, A1);
      const other = await student('qs-b@student.ctuet.edu.vn', 'QS B', CN, B1);
      const T = tok(me), O = tok(other);
      const add = (cls, code, d, p, room) => q(`INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, curriculum_plan_id, title, subject_code, schedule_type, specific_date, day_of_week, start_period, end_period, room)
        SELECT 'academic', major_name, cohort, class_name, id, subject_name, subject_code, 'study', $3::date, 2, $4::int, $4::int + 2, $5 FROM curriculum_plans WHERE class_name = $1 AND subject_code = $2 RETURNING id`, [cls, code, d, p, room]);
      const D = await day(3), D2 = await day(4);
      await add(A1, 'QS401', D, 1, 'QS-1'); await add(A1, 'QS402', D2, 1, 'QS-2');
      await add(B1, 'QC401', D2, 7, 'QS-3'); await add(B1, 'QC402', D2, 1, 'QS-4');
      const rooms = async (id) => (await mySchedule(id)).map((x) => x.room).sort().join(',');
      const post = (token, body, path = '/api/courses') => call('POST', path, { token, body });

      let r = await call('GET', `/api/courses/search?q=${E('qs điện')}`, { token: T });
      const noTone = await call('GET', `/api/courses/search?scope=other&q=${E('mang qs')}`, { token: T });
      const ownOnly = await call('GET', `/api/courses/search?scope=own&q=${E('qs')}`, { token: T });
      const pct = await call('GET', `/api/courses/search?q=${E('%%')}`, { token: T });
      const anon = await call('GET', '/api/courses/search?q=qs');
      check('TC-GH01', 'Đúng', 'Tìm môn và lớp học cùng', 'GET /courses/search', '1 kết quả, 1 buổi sắp tới; gõ không dấu, đảo chữ vẫn ra 2 lớp khác; môn lớp mình: 2; %% không ra gì; chưa đăng nhập 401', noTone.data.data.length === 2 && ownOnly.data.data.length === 2 && r.data.data.length === 1 && r.data.data[0].className === B1 && r.data.data[0].upcoming === 1 && pct.data.data.length === 0 && anon.status === 401, `${short(r.data)} ${noTone.data.data.length} ${ownOnly.data.data.length} ${pct.data.data.length} ${anon.status}`);

      r = await post(T, { subjectCode: 'QC402', subjectName: 'QS Điện', className: B1.toLowerCase(), reason: 'hoc_vuot', status: 'approved' });
      const before = await rooms(me);
      check('TC-GH02', 'Đúng', 'SV xin học vượt môn của ngành khác (cố gửi status=approved)', 'POST /courses', '200, báo 1 buổi trùng giờ; lịch chưa đổi khi chưa duyệt', r.status === 200 && r.data.clashes === 1 && before === 'QS-1,QS-2', `${r.status} ${short(r.data)} ${before}`);
      const dup = await post(T, { subjectCode: 'QC402', subjectName: 'QS Điện', className: B1, reason: 'hoc_vuot' });
      const bad = [];
      for (const b of [{ subjectName: 'QS Không có', className: B1, reason: 'hoc_vuot' }, { subjectName: 'QS Mạng', className: A1, reason: 'hoc_lai' }, { subjectName: 'QS Mạng', className: B1, reason: 'x' }, { subjectName: 'QS Mạng', reason: 'hoc_lai' }, {}]) bad.push((await post(T, b)).status);
      check('TC-GH03', 'Biên', 'Gửi trùng; môn không có ở lớp đó; chính lớp mình; lý do sai; thiếu lớp; rỗng', 'POST /courses', '409; 400 ×5', dup.status === 409 && bad.every((x) => x === 400), `${dup.status} ${bad}`);

      const list1 = await call('GET', '/api/courses/admin?status=pending', { token: ADM });
      const req1 = list1.data.data.find((x) => x.userId === me);
      const sec = [
        (await call('GET', '/api/courses/admin', { token: T })).status,
        (await call('PATCH', `/api/courses/admin/${req1.id}`, { token: T, body: { action: 'approve' } })).status,
        (await post(T, { userId: me, subjectName: 'QS Mạng', className: B1, reason: 'hoc_lai' }, '/api/courses/admin')).status,
        (await call('DELETE', `/api/courses/${req1.id}`, { token: O })).status,
      ];
      const seen = (await call('GET', '/api/courses', { token: O })).data.data.length;
      check('TC-GH04', 'Phân quyền', 'SV tự duyệt, tự thêm thẳng, xem danh sách admin, xóa của người khác', '4 yêu cầu', '403, 403, 403, 404; không thấy của người khác', sec.join() === '403,403,403,404' && seen === 0 && req1.clashes === 1, `${sec} ${seen} ${short(req1)}`);

      r = await call('PATCH', `/api/courses/admin/${req1.id}`, { token: ADM, body: { action: 'approve' } });
      const again = await call('PATCH', `/api/courses/admin/${req1.id}`, { token: ADM, body: { action: 'reject' } });
      const s1 = await mySchedule(me);
      check('TC-GH05', 'Đúng', 'Duyệt học vượt: thêm đúng môn đó của lớp kia, không kéo theo môn khác', 'PATCH approve', 'QS-1,QS-2,QS-4; buổi ghi lớp học cùng; duyệt lần hai 409', r.status === 200 && again.status === 409 && s1.map((x) => x.room).sort().join() === 'QS-1,QS-2,QS-4' && s1.find((x) => x.room === 'QS-4').withClass === B1, `${r.status} ${again.status} ${short(s1.map((x) => [x.room, x.withClass]))}`);

      r = await post(ADM, { userId: me, subjectCode: 'QC401', subjectName: 'QS Mạng', className: B1, reason: 'hoc_lai' }, '/api/courses/admin');
      const s2 = await rooms(me), o2 = await rooms(other);
      check('TC-GH06', 'Đúng', 'Học lại môn cùng tên với lớp khác (mã khác): ẩn buổi ở lớp gốc', 'POST /courses/admin', 'QS-1 ẩn, có QS-3; bạn lớp kia không đổi', r.status === 200 && s2 === 'QS-2,QS-3,QS-4' && o2 === 'QS-3,QS-4', `${r.status} ${s2} | ${o2}`);

      await q(`INSERT INTO schedule_classes (schedule_id, class_name, faculty_major, cohort) SELECT id, $1, $2, 'K23' FROM schedules WHERE room = 'QS-3'`, [A1, HT]);
      const s3 = await mySchedule(me);
      check('TC-GH07', 'Biên', 'Lớp gốc cũng học chung chính buổi đó', 'schedule_classes + môn học ghép', 'QS-3 hiện đúng một lần', s3.filter((x) => x.room === 'QS-3').length === 1 && s3.length === 3, short(s3.map((x) => x.room)));

      r = await post(T, { subjectCode: 'QS402', subjectName: 'QS Toán', reason: 'da_hoc', className: B1 });
      const s4 = await rooms(me);
      check('TC-GH08', 'Đúng', 'Môn đã học/được miễn: tự duyệt, chỉ ẩn khỏi lịch', 'reason=da_hoc', 'approved, QS-2 ẩn', r.data.status === 'approved' && r.data.message.includes('Đã ẩn') && s4 === 'QS-3,QS-4', `${short(r.data)} ${s4}`);

      const lib = await call('POST', '/api/exams/admin/create', { token: ADM, body: { title: 'QS đề điện', subjectName: 'QS Điện', subjectCode: 'QC402', facultyMajors: [CN], examType: 'multiple_choice', items: [{ questionText: 'QS điện?', optionA: '1', optionB: '2', optionC: '3', optionD: '4', correctOption: 'A' }] } });
      const mineLib = ((await call('GET', '/api/library', { token: T })).data.all || []).find((x) => x.title === 'QS đề điện');
      check('TC-GH09', 'Đúng', 'Học liệu của môn học vượt (khác ngành) được gợi ý', 'GET /library (token SV)', 'isStudying = true', lib.status === 200 && mineLib?.isStudying === true, short(mineLib));

      const mine = (await call('GET', '/api/courses', { token: T })).data.data;
      const toan = mine.find((x) => x.subjectCode === 'QS402'), mang = mine.find((x) => x.subjectCode === 'QC401');
      const d1 = await call('DELETE', `/api/courses/${toan.id}`, { token: T });
      const d2 = await call('DELETE', `/api/courses/admin/${mang.id}`, { token: ADM });
      const s5 = await rooms(me);
      const logs = (await q(`SELECT COUNT(*)::int AS n FROM admin_audit_logs WHERE action LIKE '%MÔN HỌC GHÉP' AND target LIKE '%(#' || $1 || ')'`, [me]))[0].n;
      check('TC-GH10', 'Đúng', 'SV bỏ môn, admin gỡ môn: lịch lớp gốc trở lại; có nhật ký quản trị', 'DELETE', 'có lại QS-1, QS-2; nhật ký 3 dòng', d1.status === 200 && d2.status === 200 && s5 === 'QS-1,QS-2,QS-3,QS-4' && logs === 3, `${d1.status} ${d2.status} ${s5} ${logs}`);

      const race = await Promise.all([1, 2, 3].map(() => post(T, { subjectCode: 'QC401', subjectName: 'QS Mạng', className: B1, reason: 'cai_thien' })));
      const id2 = race.find((x) => x.status === 200)?.data.id;
      await call('PATCH', `/api/courses/admin/${id2}`, { token: ADM, body: { action: 'reject' } });
      const resend = await post(T, { subjectCode: 'QC401', subjectName: 'QS Mạng', className: B1, reason: 'cai_thien' });
      check('TC-GH11', 'Chống trùng', 'Bấm gửi 3 lần cùng lúc; bị từ chối rồi gửi lại', 'POST /courses', '1 lần 200, 2 lần 409; gửi lại 200', race.filter((x) => x.status === 200).length === 1 && race.filter((x) => x.status === 409).length === 2 && resend.status === 200, `${race.map((x) => x.status)} ${resend.status}`);

      await q(`UPDATE users SET is_verified = FALSE, verification_status = 'pending' WHERE id = $1`, [me]);
      const pend = await post(T, { subjectCode: 'QC402', subjectName: 'QS Điện', className: B1, reason: 'hoc_vuot' });
      const s6 = await rooms(me);
      check('TC-GH12', 'Biên', 'Hồ sơ về chờ duyệt', 'POST /courses; xem lịch', '403; không còn lịch nào', pend.status === 403 && s6 === '', `${pend.status} "${s6}"`);
      await q(`DELETE FROM users WHERE id = $1`, [me]);
      const left = (await q(`SELECT COUNT(*)::int AS n FROM student_courses WHERE user_id = $1`, [me]))[0].n;
      check('TC-GH13', 'Toàn vẹn', 'Xóa sinh viên', 'DELETE users', 'Không còn môn học ghép', left === 0, String(left));

      // [DTC1] Tự duyệt khi không trùng giờ. Lịch A1: D tiết 1-3, D2 tiết 1-3; B1: QS Mạng D2 tiết 7-9, QS Điện D2 tiết 1-3
      const c1 = await student('qs-c@student.ctuet.edu.vn', 'QS C', HT, A1);
      const C = tok(c1);
      const mang2 = { subjectCode: 'QC401', subjectName: 'QS Mạng', className: B1, reason: 'cai_thien' };
      const mineOf = async (id) => (await call('GET', `/api/courses/admin?userId=${id}`, { token: ADM })).data.data;
      await q(`DELETE FROM schedule_classes WHERE class_name = $1`, [A1]);
      r = await post(C, mang2);
      let one = (await mineOf(c1))[0];
      const sC = await rooms(c1);
      const queue = (await call('GET', '/api/courses/admin?status=pending', { token: ADM })).data.data.filter((x) => x.userId === c1).length;
      check('TC-GH14', 'Đúng', 'Không trùng giờ: tự duyệt, lịch đổi ngay, admin không phải bấm', 'POST /courses', 'approved, auto = true, QS-3 thay QS-1, hàng chờ trống', r.data.status === 'approved' && one.auto === true && sC === 'QS-2,QS-3' && queue === 0, `${short(r.data)} ${short(one)} ${sC} ${queue}`);

      await call('DELETE', `/api/courses/admin/${one.id}`, { token: ADM });
      const back1 = await post(C, mang2);
      await call('PATCH', `/api/courses/admin/${back1.data.id}`, { token: ADM, body: { action: 'reject' } });
      const back2 = await post(C, { ...mang2, reason: 'hoc_vuot' });
      await call('DELETE', `/api/courses/${back2.data.id}`, { token: C });
      const back3 = await post(C, mang2);
      check('TC-GH15', 'Bảo mật', 'Admin đã gỡ hoặc từ chối: gửi lại, đổi lý do, hủy rồi gửi lại', 'POST /courses x3', 'Lần nào cũng chờ duyệt, không tự duyệt vượt quyết định của admin', [back1, back2, back3].every((x) => x.status === 200 && x.data.status === 'pending') && (await rooms(c1)) === 'QS-1,QS-2', [back1, back2, back3].map((x) => x.data.status).join());
      await call('PATCH', `/api/courses/admin/${back3.data.id}`, { token: ADM, body: { action: 'approve' } });
      one = (await mineOf(c1))[0];
      const c2 = await student('qs-d@student.ctuet.edu.vn', 'QS D', HT, A1);
      const other2 = await post(tok(c2), mang2);
      check('TC-GH16', 'Biên', 'Admin duyệt tay không bị ghi là hệ thống; bạn khác không bị ảnh hưởng bởi lần từ chối', 'PATCH approve; POST /courses', 'auto = false; bạn khác vẫn tự duyệt', one.status === 'approved' && one.auto === false && other2.data.status === 'approved', `${short(one)} ${other2.data.status}`);

      // Hai môn trùng giờ nhau, cùng trống với lịch hiện tại, gửi đồng thời
      await plan(CN, B1, 3, 'QC403', 'QS Hóa'); await plan(CN, B1, 3, 'QC404', 'QS Lý');
      const D3 = await day(5);
      await add(B1, 'QC403', D3, 1, 'QS-5'); await add(B1, 'QC404', D3, 2, 'QS-6');
      const c3 = await student('qs-e@student.ctuet.edu.vn', 'QS E', HT, A1);
      const both = await Promise.all([['QC403', 'QS Hóa'], ['QC404', 'QS Lý']].map(([subjectCode, subjectName]) => post(tok(c3), { subjectCode, subjectName, className: B1, reason: 'hoc_vuot' })));
      const okBoth = (await mineOf(c3)).filter((x) => x.status === 'approved').length;
      check('TC-GH17', 'Bấm trùng', 'Hai môn trùng giờ nhau gửi cùng lúc', 'POST /courses x2', 'Không tự duyệt cả hai', both.every((x) => x.status === 200) && okBoth <= 1, `${both.map((x) => x.data.status)} ${okBoth}`);
    } finally {
      await q(`DELETE FROM admin_audit_logs WHERE action LIKE '%MÔN HỌC GHÉP'`);
      await clean();
    }
  };

  return async (ctx) => {
    await runLinks(ctx);
    await runExams(ctx);
    await runShared(ctx);
    await runLibrary(ctx);
    await runCourses(ctx);
  };
};
