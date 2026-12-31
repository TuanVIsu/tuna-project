// tests/qa.students.js — Ca kiểm thử nhập danh sách sinh viên một lượt (DS1) và lịch cá nhân khi chưa duyệt (LCN1), yêu cầu sửa hồ sơ (HS1), duyệt một lượt (DTC1).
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
    await q(`DELETE FROM admin_audit_logs WHERE action IN ('NHẬP DANH SÁCH SINH VIÊN', 'DUYỆT SỬA HỒ SƠ', 'TỪ CHỐI SỬA HỒ SƠ', 'DUYỆT NHIỀU SINH VIÊN')`);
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

      // [HS1] Sinh viên đã duyệt xin sửa hồ sơ, admin quyết định
      const hs = await make('hs', A1, { code: 'QD0050' }), hs2 = await make('hs2', A1, { code: 'QD0051' });
      const s2 = await session(A2, 'QD Mạng', D, 5, 6);
      const same = { name: 'QD hs', studentCode: 'QD0050', className: A1, faculty: HT, cohort: 'K23' };
      const ask = (id, body, url = '/api/users/sync') => call('POST', url, { token: tok(id), body: { ...same, ...body } });
      const full = async (id) => (await q(`SELECT name, student_code AS code, class_name AS cls, faculty, cohort, verification_status AS st, is_verified AS ok, profile_request AS rq FROM users WHERE id = $1`, [id]))[0];
      const decide = (id, action, at, token = ADM) => call('POST', `/api/users/${id}/profile-request`, { token, body: { action, at } });
      const untouched = (u) => u.ok && u.st === 'approved' && u.name === 'QD hs' && u.code === 'QD0050' && u.cls === A1 && u.faculty === HT && u.cohort === 'K23';
      const pend = async (id) => (await call('GET', '/api/users/pending', { token: ADM })).data.data.find((x) => x.id === id);

      r = await ask(hs, { faculty: HT.toUpperCase(), cohort: '2023', studentCode: ' qd0050 ' });
      let u = await full(hs);
      check('TC-HS01', 'Biên', 'Lưu hồ sơ không đổi gì (khác hoa thường, "2023" = K23)', 'POST /users/sync', 'Không tạo yêu cầu, vẫn Đã duyệt', r.status === 200 && r.data.requested === false && u.rq === null && untouched(u) && !(await pend(hs)), `${short(r.data)} ${short(u)}`);
      const each = [];
      for (const [k, v] of [['name', 'QD Tên khác'], ['studentCode', 'QD0059'], ['className', A2], ['faculty', 'QD Ngành khác'], ['cohort', 'K24']]) {
        r = await ask(hs, { [k]: v });
        u = await full(hs);
        each.push(r.data.requested === true && untouched(u) && short(u.rq.changes) === short({ [k]: v }));
      }
      check('TC-HS02', 'Đúng', 'Đổi lần lượt họ tên, MSSV, lớp, ngành, khóa', 'POST /users/sync x5', 'Mỗi lần chỉ ghi đúng trường đổi, hồ sơ giữ nguyên', each.every(Boolean), each.join());
      emitted.length = 0;
      await ask(hs, { className: A2.toLowerCase(), name: 'QD Tên mới' });
      let row = await pend(hs);
      const wait = await tkb(hs);
      check('TC-HS03', 'Đúng', 'Trong lúc chờ duyệt', 'GET /student-schedule, /users/pending', 'Vẫn thấy lịch lớp cũ; admin thấy cũ và mới, được báo', wait.isPending === false && wait.data.map((x) => x.id).join() === String(s1) && row.className === A1 && row.profileRequest.changes.className === A2 && row.classKnown && emitted.some((x) => x.event === 'student_profile_updated'), `${short(wait.data)} ${short(row)}`);
      const old = row.profileRequest.at;
      await new Promise((ok) => setTimeout(ok, 5));
      await ask(hs, { className: A2, name: 'QD Tên mới 2' });
      r = await decide(hs, 'approve', old);
      check('TC-HS04', 'Biên', 'Sinh viên gửi lại khi admin đang xem bản cũ', 'approve với mốc cũ', '409, hồ sơ giữ nguyên', r.status === 409 && untouched(await full(hs)), `${r.status} ${short(r.data)}`);
      row = await pend(hs);
      const deny2 = [await decide(hs, 'approve', row.profileRequest.at, SV), await call('POST', `/api/users/${hs}/profile-request`, { body: { action: 'approve', at: row.profileRequest.at } }), await decide(hs, 'xoa', row.profileRequest.at), await decide('abc', 'approve', row.profileRequest.at)].map((x) => x.status).join();
      check('TC-HS05', 'Phân quyền', 'Sinh viên / khách tự duyệt; thao tác lạ; id sai', 'POST /users/:id/profile-request', '403,401,400,400', deny2 === '403,401,400,400' && untouched(await full(hs)), deny2);
      emitted.length = 0;
      const dbl = (await Promise.all([decide(hs, 'approve', row.profileRequest.at), decide(hs, 'approve', row.profileRequest.at)])).map((x) => x.status).sort().join();
      u = await full(hs);
      const after = await tkb(hs);
      const log = await q(`SELECT details FROM admin_audit_logs WHERE action = 'DUYỆT SỬA HỒ SƠ'`);
      check('TC-HS06', 'Bấm trùng', 'Duyệt hai lần cùng lúc', 'approve x2', '200 + 409; hồ sơ và lịch sang lớp mới, vẫn Đã duyệt; một dòng nhật ký', dbl === '200,409' && u.cls === A2 && u.name === 'QD Tên mới 2' && u.code === 'QD0050' && u.ok && u.rq === null && after.data.map((x) => x.id).join() === String(s2) && log.length === 1 && log[0].details.includes(`${A1} → ${A2}`) && emitted.some((x) => x.event === `user_verify_status_${hs}` && x.data.request === 'approved'), `${dbl} ${short(u)} ${short(after.data)} ${short(log)}`);

      // Hai người cùng xin một MSSV; MSSV đã có chủ
      const mine2 = { name: 'QD hs2', studentCode: 'QD0060' };
      const own = await ask(hs2, { ...mine2, studentCode: 'QD0050' });
      await ask(hs2, mine2);
      await ask(hs, { name: 'QD Tên mới 2', className: A2, studentCode: 'QD0060' });
      const a1 = await decide(hs2, 'approve', (await pend(hs2)).profileRequest.at);
      const a2 = await decide(hs, 'approve', (await pend(hs)).profileRequest.at);
      u = await full(hs);
      check('TC-HS07', 'Biên', 'MSSV của người khác; hai sinh viên cùng xin một MSSV', 'gửi, duyệt', 'Gửi bị chặn 409; người duyệt sau nhận 409, yêu cầu còn nguyên', own.status === 409 && a1.status === 200 && a2.status === 409 && u.code === 'QD0050' && u.rq?.status === 'pending' && (await full(hs2)).code === 'QD0060', `${own.status} ${a1.status} ${a2.status} ${short(a2.data)} ${short(u)}`);
      r = await decide(hs, 'reject', u.rq.at);
      u = await full(hs);
      const prof = (await call('GET', `/api/student/profile/${hs}`, { token: tok(hs) })).data.data.user;
      const peek = (await call('GET', `/api/student/profile/${hs}`, { token: tok(hs2) })).data.data.user;
      check('TC-HS08', 'Đúng', 'Từ chối; sinh viên mở lại app; người khác xem hồ sơ', 'reject, GET /student/profile', 'Hồ sơ giữ nguyên, chủ hồ sơ thấy bị từ chối, người khác không thấy, hết trong hàng chờ', r.status === 200 && u.code === 'QD0050' && u.ok && prof.profile_request?.status === 'rejected' && !('profile_request' in peek) && !(await pend(hs)), `${short(prof)} ${short(peek)}`);
      await call('DELETE', '/api/users/me/profile-request', { token: tok(hs) });
      const cleared = (await full(hs)).rq;
      await ask(hs2, { ...mine2, className: A2 });
      await call('DELETE', '/api/users/me/profile-request', { token: tok(hs) });
      const kept = (await full(hs2)).rq?.status;
      await call('DELETE', '/api/users/me/profile-request', { token: tok(hs2) });
      const anon = (await call('DELETE', '/api/users/me/profile-request', {})).status;
      check('TC-HS09', 'IDOR', 'Tắt dòng báo, hủy yêu cầu của mình; khách gọi', 'DELETE /users/me/profile-request', 'Chỉ xóa của chính mình; khách 401', cleared === null && kept === 'pending' && (await full(hs2)).rq === null && anon === 401, `${short(cleared)} ${kept} ${anon}`);

      // Admin tự sửa
      const put = (id, body) => call('PUT', `/api/users/${id}`, { token: ADM, body: { name: 'QD hs2', studentCode: 'QD0060', className: A1, faculty: HT, cohort: 'K23', ...body } });
      await ask(hs2, { ...mine2, className: A2, name: 'QD Xin' });
      await put(hs2, { className: A2 });
      const half = await full(hs2);
      await put(hs2, { className: A2, name: 'QD Xin' });
      const done = await full(hs2);
      check('TC-HS10', 'Đúng', 'Admin tự sửa hồ sơ đang có yêu cầu', 'PUT /users/:id', 'Lưu ngay, vẫn Đã duyệt; sửa đủ những gì được xin thì yêu cầu tự hết', half.ok && half.cls === A2 && half.rq?.status === 'pending' && done.ok && done.name === 'QD Xin' && done.rq === null, `${short(half)} ${short(done)}`);
      await ask(hs2, { ...mine2, name: 'QD Xin nữa', className: A2 });
      const rev = await put(hs2, { studentCode: '', className: A2 });
      const gone = await full(hs2);
      const again = await ask(hs2, { name: 'QD Khai lại', studentCode: 'QD0061', className: A2 });
      const redo = await full(hs2);
      check('TC-HS11', 'Đúng', 'Admin thu hồi MSSV, sinh viên khai lại', 'PUT studentCode rỗng, POST /users/sync', 'Về Chờ duyệt, bỏ yêu cầu cũ; khai lại thì lưu thẳng và chờ duyệt', rev.status === 200 && !gone.ok && gone.st === 'pending' && gone.code === null && gone.rq === null && again.data.requested === undefined && redo.code === 'QD0061' && redo.st === 'pending' && redo.rq === null, `${short(rev.data)} ${short(gone)} ${short(redo)}`);
      await ask(hs, { name: '<img src=x onerror=alert(1)>QD X', className: 'L'.repeat(200), cohort: 'K23' });
      const dirty = (await full(hs)).rq.changes;
      const linked = await ask(hs, { name: 'QD Qua link', studentCode: 'QD0050', className: A2 }, '/api/student/link');
      check('TC-HS12', 'Bảo mật', 'Nội dung yêu cầu có thẻ HTML, lớp 200 ký tự; đường cũ /student/link', 'POST /users/sync, /student/link', 'Bỏ thẻ, cắt 50 ký tự; đường cũ cũng chỉ ghi yêu cầu', dirty.name === 'QD X' && dirty.className.length === 50 && linked.status === 200 && (await full(hs)).name === 'QD Tên mới 2' && (await full(hs)).rq.changes.name === 'QD Qua link', `${short(dirty)} ${short(linked.data)}`);

      // [DTC1] Duyệt một lượt
      const P = { status: 'pending' };
      const g1 = await make('dt1', A1, { ...P, code: 'QD0071' }), g2 = await make('dt2', A1.toLowerCase(), { ...P, code: 'QD0072' });
      const noCode = await make('dt3', A1, P), noClass = await make('dt4', null, { ...P, code: 'QD0074' }), odd = await make('dt5', 'QDLA2311', { ...P, code: 'QD0075' });
      const wrongMajor = await make('dt6', A1, { ...P, code: 'QD0076' }), noCohort = await make('dt7', A1, { ...P, code: 'QD0077' });
      const refused = await make('dt8', A1, { status: 'rejected', code: 'QD0078' }), teacher = await make('dt9', A1, { ...P, code: 'QD0079', role: 'teacher' });
      await q(`UPDATE users SET faculty = 'QD Ngành khác' WHERE id = $1`, [wrongMajor]);
      await q(`UPDATE users SET cohort = NULL WHERE id = $1`, [noCohort]);
      const all = [g1, g2, noCode, noClass, odd, wrongMajor, noCohort, refused, teacher, hs, 2147483647];
      const okIds = async () => (await q(`SELECT id FROM users WHERE id = ANY($1::int[]) AND is_verified AND verification_status = 'approved' ORDER BY id`, [all.filter((x) => x !== hs)])).map((x) => x.id).join();
      const verifyAll = (userIds, token = ADM) => call('POST', '/api/users/verify-all', { token, body: { userIds } });
      const queue = (await call('GET', '/api/users/pending', { token: ADM })).data.data;
      const get = (id) => queue.find((x) => x.id === id);
      check('TC-DT01', 'Đúng', 'Hàng chờ: hồ sơ nào duyệt ngay được', 'GET /users/pending', 'Chỉ hai hồ sơ đủ và khớp lớp có ready; cảnh báo đúng chỗ; không lộ stamp', get(g1).ready && get(g2).ready && [noCode, noClass, odd, wrongMajor, noCohort, refused].every((id) => get(id).ready === false) && get(odd).warnings.length === 1 && get(wrongMajor).warnings[0].includes('QD Ngành khác') && get(noCohort).warnings[0].includes('khóa') && !('stamp' in get(g1)), short(queue.filter((x) => all.includes(x.id)).map((x) => [x.name, x.ready, x.warnings])));
      const deny3 = [await verifyAll([g1], SV), await call('POST', '/api/users/verify-all', { body: { userIds: [g1] } }), await verifyAll([]), await verifyAll('1'), await verifyAll([`${g1}`]), await verifyAll([1.5]), await verifyAll([-1])].map((x) => x.status).join();
      check('TC-DT02', 'Phân quyền', 'Sinh viên / khách gọi; danh sách rỗng, sai kiểu', 'POST /users/verify-all', '403,401,400 x5; chưa ai được duyệt', deny3 === '403,401,400,400,400,400,400' && (await okIds()) === '', deny3);
      const skip = await verifyAll([noCode, noClass, odd, wrongMajor, noCohort, refused, teacher, hs]);
      check('TC-DT03', 'Bảo mật', 'Cố gửi thẳng id của hồ sơ có cảnh báo, bị từ chối, giảng viên, người đang xin sửa', 'POST /users/verify-all', '409, không ai được duyệt; yêu cầu sửa còn nguyên', skip.status === 409 && (await okIds()) === '' && (await full(hs)).rq?.status === 'pending', `${skip.status} ${short(skip.data)}`);
      emitted.length = 0;
      const twice = await Promise.all([verifyAll(all), verifyAll(all)]);
      const logAll = await q(`SELECT target, details FROM admin_audit_logs WHERE action = 'DUYỆT NHIỀU SINH VIÊN'`);
      const toldAll = emitted.filter((e) => e.event.startsWith('user_verify_status_'));
      check('TC-DT04', 'Bấm trùng', 'Bấm Duyệt tất cả hai lần cùng lúc', 'POST /users/verify-all x2', '200 + 409; đúng 2 người; mỗi người một tin, đúng phòng; một dòng nhật ký có MSSV', twice.map((x) => x.status).sort().join() === '200,409' && twice.find((x) => x.status === 200).data.approved === 2 && (await okIds()) === [g1, g2].sort((a, b) => a - b).join() && toldAll.length === 2 && toldAll.every((e) => e.room.endsWith(e.event.split('_').pop())) && logAll.length === 1 && logAll[0].details.includes('QD0071'), `${twice.map((x) => x.status)} ${await okIds()} ${toldAll.length} ${short(logAll)}`);
      const seen2 = await tkb(g2);
      check('TC-DT05', 'Đúng', 'Sinh viên vừa được duyệt một lượt mở lịch', 'GET /student-schedule', 'Thấy lịch lớp', seen2.isPending === false && seen2.data.some((x) => x.id === s1), short(seen2.data.map((x) => x.id)));
    } finally {
      app.set('io', oldIo);
      googleAuth.verify = oldVerify;
      if (oldId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = oldId;
      await clean();
    }
  };
};
