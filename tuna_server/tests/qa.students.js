// tests/qa.students.js — Ca kiểm thử nhập danh sách sinh viên một lượt (DS1) và lịch cá nhân khi chưa duyệt (LCN1).
// Nằm trong bộ QA chung (npm run test:qa), chạy cùng phần "study": QA_ONLY=study npm run test:qa
const path = require('path');
const XLSX = require('xlsx');

module.exports = ({ q, call, check, short, tok, app, PORT }) => {
  const googleAuth = require(path.join(__dirname, '..', 'utils', 'googleAuth'));
  const { parseList } = require(path.join(__dirname, '..', 'utils', 'studentImport'));
  const HT = 'QD Hệ thống', A1 = 'QDHT2311', A2 = 'QDHT2312';
  const mail = (k) => `qd-${k}@student.ctuet.edu.vn`;
  const user = async (k) => (await q(`SELECT id, name, student_code AS code, class_name AS cls, faculty, cohort, verification_status AS st, is_verified AS ok, google_id AS gg, last_active_date AS seen, school_id AS sid FROM users WHERE email = $1`, [mail(k)]))[0];
  const make = async (k, cls, { code = null, status = 'approved', active = true, role = 'student' } = {}) => (await q(
    `INSERT INTO users (email, name, role, student_code, class_name, faculty, cohort, is_active, is_verified, verification_status, school_id)
     VALUES ($1, $2, $3, $4, $5, $6, 'K23', $7, $8, $9, 1) RETURNING id`, [mail(k), `QD ${k}`, role, code, cls, HT, active, status === 'approved', status]))[0].id;
  const day = async (n) => (await q(`SELECT TO_CHAR((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + $1::int, 'YYYY-MM-DD') AS d`, [n]))[0].d;
  const session = async (cls, title, date, start = 1, end = 3) => (await q(
    `INSERT INTO schedules (schedule_scope, faculty_major, cohort, class_name, title, schedule_type, specific_date, day_of_week, start_period, end_period, room)
     VALUES ('academic', $1, 'K23', $2, $3, 'study', $4, 2, $5, $6, 'QD-1') RETURNING id`, [HT, cls, title, date, start, end]))[0].id;
  const clean = async () => {
    await q(`DELETE FROM schedules WHERE faculty_major LIKE 'QD %' OR title ILIKE 'QD %'`);
    await q(`DELETE FROM users WHERE email LIKE 'qd-%'`);
    await q(`DELETE FROM curriculum_plans WHERE major_name LIKE 'QD %'`);
    await q(`DELETE FROM admin_audit_logs WHERE action = 'NHẬP DANH SÁCH SINH VIÊN'`);
  };
  const tkb = async (id) => (await call('GET', '/api/schedules/student-schedule', { token: tok(id) })).data;
  const login = (k, extra = {}) => call('POST', '/api/auth/student-google-login', { body: { credential: 'fake:' + JSON.stringify({ email: mail(k), email_verified: true, sub: `qd-sub-${k}`, name: 'Tên Google' }), ...extra } });

  return async ({ ADM, SV }) => {
    await clean();
    const send = (text, o = {}, token = ADM) => call('POST', '/api/users/import', { token, body: { text, className: A1, ...o } });
    const kinds = (r) => (r.data.rows || []).map((x) => x.kind).join();
    const oldIo = app.get('io'), oldVerify = googleAuth.verify, oldId = process.env.GOOGLE_CLIENT_ID;
    const emitted = [];
    app.set('io', { to: (room) => ({ emit: (event, data) => emitted.push({ room, event, data }), except() { return this; } }), emit() {} });
    process.env.GOOGLE_CLIENT_ID = 'qa';
    googleAuth.verify = async (t) => JSON.parse(String(t).slice(5));
    try {
      await q(`INSERT INTO curriculum_plans (major_code, major_name, cohort, class_name, academic_year, semester_index, semester_name, subject_code, subject_name, credits)
               VALUES ('QD', $1, 'K23', $2, '2023-2024', 2, 'Học kỳ', 'QD101', 'QD Mạng', 3), ('QD', $1, 'K23', $3, '2023-2024', 2, 'Học kỳ', 'QD101', 'QD Mạng', 3)`, [HT, A1, A2]);
      const D = await day(2);
      const s1 = await session(A1, 'QD Mạng', D);
      const cho = await make('cho', A2, { code: 'QD0009', status: 'pending' });
      const tuchoi = await make('tuchoi', A1, { code: 'QD0010', status: 'rejected' });
      await make('lopkhac', A2, { code: 'QD0011' });
      await make('thieuma', A1);
      await make('daco', A1, { code: 'QD0012' });
      await make('khoa', A1, { code: 'QD0013', active: false });
      await make('gv', null, { role: 'teacher' });

      // Đọc danh sách ở nhiều dạng dán
      const isClass = (c) => c === A1;
      const forms = [
        `STT\tMã số SV\tHọ và tên đệm\tTên\tLớp\tEmail\n1\tQD1\tNguyễn Văn\tAn\t${A1}\tA@x.vn`,
        `1\tQD1\tNguyễn Văn\tAn\t${A1}\tA@x.vn`,
        `A@x.vn, QD1, Nguyễn Văn An, ${A1}`,
        `A@x.vn ${A1} QD1 Nguyễn Văn An`,
        `Email MSSV Họ tên\r\nA@x.vn QD1 Nguyễn Văn An ${A1}`,
      ].map((t) => { const r = parseList(t, isClass); return r.length === 1 && r[0].email === 'A@x.vn' && r[0].studentCode === 'QD1' && r[0].name === 'Nguyễn Văn An' && r[0].className === A1; });
      const only = parseList('Email\na@x.vn\n\nb@x.vn', isClass);
      check('TC-DS01', 'Biên', 'Dán từ Excel: có/không tiêu đề, có STT, họ và tên tách cột, ngăn bằng phẩy hoặc dấu cách, chỉ có email', 'parseList', 'Cùng một kết quả', forms.every(Boolean) && only.length === 2 && only[1].email === 'b@x.vn', `${forms} ${short(only)}`);

      // Xem trước: phân loại đúng, chưa ghi gì
      const LIST = [
        `${mail('moi').toUpperCase()}\tqd0001\tQD Nguyễn Văn Mới`, mail('khongma'), `${mail('cho')}\tQD0008\tQD Tên Đúng`, `${mail('tuchoi')}\tQD0010`,
        `${mail('lopkhac')}\tQD0011`, `${mail('thieuma')}\tQD0014`, `${mail('daco')}\tQD0099`,
        `${mail('moi')}\tQD0002`, `${mail('trungma')}\tQD0012`, `${mail('trungma2')}\tQD0001`, 'qd-x@gmail.com\tQD0003', 'qd-goc@ctuet.edu.vn\tQD0004', 'khong phai email', `${mail('khoa')}\tQD0013`, mail('gv'), `${mail('sai')}\tQD<1>`,
      ].join('\n');
      const n0 = (await q('SELECT COUNT(*)::int AS n FROM users'))[0].n;
      let r = await send(LIST);
      const n1 = (await q('SELECT COUNT(*)::int AS n FROM users'))[0].n;
      check('TC-DS02', 'Đúng', 'Xem trước 16 dòng đủ loại', 'POST /users/import', 'Phân loại đúng, chưa ghi CSDL', r.status === 200 && kinds(r) === 'add,add,approve,approve,keep,fill,keep,skip,skip,skip,skip,skip,skip,skip,skip,skip' && n0 === n1 && r.data.unknownClasses.length === 0, `${kinds(r)} ${short(r.data.rows.map((x) => x.note))}`);
      const deny = [await send(LIST, {}, SV), await call('POST', '/api/users/import', { body: { text: LIST, className: A1, save: true } }), await call('POST', '/api/users/import/read-file', { token: SV })].map((x) => x.status);
      check('TC-DS03', 'Phân quyền', 'Sinh viên / khách gọi nhập danh sách, đọc file', 'POST /users/import', '403,401,403', deny.join() === '403,401,403', deny.join());
      const bad = [await send(''), await send(mail('moi'), { className: '' }), await send({ a: 1 }), await send(Array.from({ length: 1001 }, (_, i) => mail(`n${i}`)).join('\n')), await send('qd-x@gmail.com', { save: true })];
      check('TC-DS04', 'Biên', 'Rỗng / thiếu lớp / sai kiểu / 1.001 dòng / không có dòng nào lưu được', 'POST /users/import', '400 x5', bad.every((x) => x.status === 400 && x.data.message), bad.map((x) => `${x.status} ${x.data.message}`).join(' | '));

      // Lưu: bấm trùng vẫn một tài khoản
      emitted.length = 0;
      const two = await Promise.all([send(LIST, { save: true }), send(LIST, { save: true })]);
      const n2 = (await q('SELECT COUNT(*)::int AS n FROM users'))[0].n;
      const moi = await user('moi'), khongma = await user('khongma'), c = await user('cho'), tc = await user('tuchoi'), lk = await user('lopkhac'), tm = await user('thieuma'), dc = await user('daco');
      check('TC-DS05', 'Bấm trùng', 'Lưu hai lần cùng lúc', 'POST /users/import save', 'Chỉ thêm 2 tài khoản, không lỗi 500', n2 === n1 + 2 && two.some((x) => x.status === 200) && two.every((x) => x.status < 500), two.map((x) => `${x.status} ${short(x.data)}`).join(' | '));
      check('TC-DS06', 'Đúng', 'Tài khoản tạo sẵn', 'users', 'Đã duyệt, đúng trường, có ngành và khóa của lớp, chưa đăng nhập', moi.ok && moi.st === 'approved' && moi.code === 'QD0001' && moi.cls === A1 && moi.faculty === HT && moi.cohort === 'K23' && moi.sid === 1 && !moi.gg && !moi.seen && khongma.code === null, short(moi));
      check('TC-DS07', 'Đúng', 'Đang chờ, bị từ chối, thiếu MSSV, đã duyệt', 'users', 'Theo danh sách; lớp khác và người đủ thông tin giữ nguyên', c.ok && c.cls === A1 && c.code === 'QD0008' && c.name === 'QD Tên Đúng' && tc.ok && lk.cls === A2 && tm.code === 'QD0014' && tm.name === 'QD thieuma' && dc.code === 'QD0012', short([c, tc, lk, tm, dc].map((x) => [x.cls, x.code, x.st])));
      const told = emitted.filter((x) => x.event.startsWith('user_verify_status_')).map((x) => x.event);
      const logs = await q(`SELECT details FROM admin_audit_logs WHERE action = 'NHẬP DANH SÁCH SINH VIÊN'`);
      check('TC-DS08', 'Đúng', 'Báo người vừa được duyệt đang mở app; ghi nhật ký', 'socket + audit', 'Có sinh viên chờ và bị từ chối', told.includes(`user_verify_status_${cho}`) && told.includes(`user_verify_status_${tuchoi}`) && logs.length >= 1, `${told} ${short(logs)}`);

      // Danh sách quản trị và báo cáo
      const inList = (await call('GET', `/api/users?search=qd-`, { token: ADM })).data.data;
      const flag = (k) => inList.find((x) => x.email === mail(k))?.neverLoggedIn;
      const rep = async () => (await call('GET', `/api/admin/reports?className=${A1}`, { token: ADM })).data;
      const rep1 = JSON.stringify(await rep());
      check('TC-DS09', 'Đúng', 'Nhãn "Chưa đăng nhập"; báo cáo học tập không tính người chưa vào', 'GET /users, báo cáo', 'moi = true, daco = false; báo cáo không có QD0001', flag('moi') === true && flag('daco') === false && !rep1.includes('QD0001') && rep1.includes('QD0012'), `${flag('moi')} ${flag('daco')} ${rep1.slice(0, 200)}`);

      // Đăng nhập lần đầu: vào thẳng, thấy lịch lớp
      r = await login('moi');
      const seen = await tkb(moi.id);
      check('TC-DS10', 'Đúng', 'Sinh viên trong danh sách đăng nhập lần đầu', 'student-google-login', 'Vào thẳng, có lịch lớp, không phải chờ duyệt', r.status === 200 && r.data.token && !r.data.needsProfile && seen.isPending === false && seen.data.map((x) => x.id).join() === String(s1) && (await user('moi')).gg === 'qd-sub-moi', `${r.status} ${short(seen.data)}`);
      const need = await login('khongma');
      const taken = await login('khongma', { userCode: 'QD0012', name: 'QD A' });
      r = await login('khongma', { userCode: 'QD0020', name: 'QD Tự khai' });
      const km = await user('khongma');
      check('TC-DS11', 'Biên', 'Danh sách không có MSSV: hỏi một lần, gợi ý tên Google', 'student-google-login', 'needsProfile; MSSV của người khác bị chặn; khai xong vẫn đã duyệt', need.data.needsProfile && need.data.profile.name === 'Tên Google' && taken.status === 409 && r.data.token && km.ok && km.code === 'QD0020' && km.name === 'QD Tự khai' && (await tkb(km.id)).data.length === 1, `${short(need.data)} ${taken.status} ${short(km)}`);
      const out = await login('ngoai');
      check('TC-DS12', 'Phân quyền', 'Người không có trong danh sách', 'student-google-login', 'Vẫn phải khai MSSV và chờ duyệt', out.data.needsProfile === true && !out.data.token, short(out.data));

      // File Excel
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['DANH SÁCH LỚP'], [], ['STT', 'MSSV', 'Họ tên', 'Lớp', 'Email'], [1, 2311001234567, 'QD Một', A1, mail('f1')], [2, 'QD0031', 'QD Hai', A2, mail('f2')], [], ['Tổng', 2]]), 'S');
      const up = async (buf, name) => { const fd = new FormData(); fd.append('file', new Blob([buf]), name); const x = await fetch(`http://127.0.0.1:${PORT}/api/users/import/read-file`, { method: 'POST', headers: { Authorization: 'Bearer ' + ADM }, body: fd }); return { status: x.status, data: await x.json().catch(() => null) }; };
      const f = await up(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), 'ds.xlsx');
      const csv = await up(Buffer.from(`\ufeffEmail,MSSV,Họ tên\n${mail('f3')},QD0032,QD Ba`), 'ds.csv');
      const wrong = [await up(Buffer.from('x'), 'ds.pdf'), await up(XLSX.write((() => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([['a', 'b']]), 'S'); return w; })(), { type: 'buffer', bookType: 'xlsx' }), 'trong.xlsx')].map((x) => x.status);
      r = await send(f.data?.text || '', { className: '' });
      check('TC-DS13', 'Đúng', 'File Excel có tiêu đề, cột Lớp, MSSV dạng số dài; CSV; sai loại file; file không có email', 'read-file', '2 dòng, lớp lấy theo file; CSV đọc đúng dấu; hai file sau bị từ chối', f.data?.total === 2 && r.data.rows.map((x) => [x.studentCode, x.className, x.kind].join('/')).join() === `2311001234567/${A1}/add,QD0031/${A2}/add` && /QD Ba/.test(csv.data?.text) && csv.data.total === 1 && wrong[0] >= 400 && wrong[1] === 400, `${short(f)} ${short(r.data.rows)} ${short(csv.data)} ${wrong}`);
      r = await send(mail('la'), { className: 'QDLA99' });
      check('TC-DS14', 'Biên', 'Tên lớp chưa có trong TUNA', 'POST /users/import', 'Báo để admin soát lại, không chặn', r.data.unknownClasses?.join() === 'QDLA99' && kinds(r) === 'add', short(r.data));

      // [LCN1] Lịch cá nhân khi chưa duyệt
      const p = await make('pend', A1, { code: 'QD0040', status: 'pending' }), rej = await make('rej', A1, { code: 'QD0041', status: 'rejected' });
      const scan = (id, list) => call('POST', '/api/schedules/bulk-import', { token: tok(id), body: { schedules: list } });
      const mineList = [{ title: 'qd mạng', specificDate: D, startPeriod: 2, endPeriod: 3 }, { title: 'QD Mạng', specificDate: D, startPeriod: 7, endPeriod: 8 }, { title: 'QD Môn khác', specificDate: D, startPeriod: 1, endPeriod: 3 }];
      await scan(p, mineList); await scan(rej, mineList.slice(2));
      const t1 = await tkb(p), t2 = await tkb(rej);
      check('TC-LCN01', 'Phân quyền', 'Hồ sơ chờ duyệt / bị từ chối xem lịch', 'GET /student-schedule', 'Chỉ có lịch tự quét, không có buổi nào của trường', t1.isPending && t1.verificationStatus === 'pending' && t1.data.length === 3 && t1.data.every((x) => x.scheduleScope === 'personal') && t2.isPending && t2.verificationStatus === 'rejected' && t2.data.length === 1 && t1.message && t2.message, `${short(t1)} ${short(t2)}`);
      await send(mail('pend'), { save: true });
      const t3 = await tkb(p);
      const rows3 = (await q(`SELECT COUNT(*)::int AS n FROM schedules WHERE user_id = $1`, [p]))[0].n;
      check('TC-LCN02', 'Đúng', 'Được duyệt: buổi tự quét trùng môn, ngày, tiết thì ẩn; khác tiết hoặc khác môn vẫn hiện; không xóa dữ liệu', 'GET /student-schedule', '1 buổi trường + 2 buổi tự thêm; CSDL còn 3', t3.isPending === false && t3.data.filter((x) => x.scheduleScope === 'academic').length === 1 && t3.data.length === 3 && !t3.data.some((x) => x.title === 'qd mạng') && rows3 === 3, `${short(t3.data)} ${rows3}`);
      const other = (await tkb(rej)).data.some((x) => t3.data.some((y) => y.id === x.id));
      check('TC-LCN03', 'IDOR', 'Lịch tự quét của người khác', 'GET /student-schedule', 'Không thấy', !other, String(other));
    } finally {
      app.set('io', oldIo);
      googleAuth.verify = oldVerify;
      if (oldId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = oldId;
      await clean();
    }
  };
};
