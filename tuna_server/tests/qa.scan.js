// tests/qa.scan.js — [TKB-TRUNG1] Quét ảnh thời khóa biểu: lưu lại không bị trùng, gộp ảnh chồng nhau, lịch trùng cũ chỉ hiện một buổi.
// Nằm trong bộ QA chung (npm run test:qa), chạy cùng phần "study": QA_ONLY=study npm run test:qa
const path = require('path');
const http = require('http');
const express = require('express');

module.exports = ({ q, call, check, short, tok }) => {
  const mail = (k) => `qt-${k}@student.ctuet.edu.vn`;
  const make = async (k) => (await q(
    `INSERT INTO users (email, name, role, student_code, class_name, faculty, cohort, is_active, is_verified, verification_status, school_id)
     VALUES ($1, $2, 'student', $3, 'QTHT2311', 'QT Hệ thống', 'K23', TRUE, TRUE, 'approved', 1) RETURNING id`, [mail(k), `QT ${k}`, `QT${k.toUpperCase()}`]))[0].id;
  const day = async (n) => (await q(`SELECT TO_CHAR((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + $1::int, 'YYYY-MM-DD') AS d`, [n]))[0].d;
  const rowsOf = (id) => q(`SELECT id, title, TO_CHAR(specific_date, 'YYYY-MM-DD') AS d, start_period AS a, end_period AS b, room, teacher_name AS gv, schedule_type AS t FROM schedules WHERE user_id = $1 ORDER BY id`, [id]);
  const raw = async (id, title, date, a, b, room, type = 'study') => (await q(
    `INSERT INTO schedules (schedule_scope, user_id, title, specific_date, day_of_week, start_period, end_period, room, schedule_type)
     VALUES ('personal', $1, $2, $3, 2, $4, $5, $6, $7) RETURNING id`, [id, title, date, a, b, room, type]))[0].id;
  const save = (id, schedules) => call('POST', '/api/schedules/bulk-import', { token: tok(id), body: { schedules } });
  const tkb = async (id) => (await call('GET', '/api/schedules/student-schedule', { token: tok(id) })).data.data;
  const del = (id, sid) => call('DELETE', `/api/schedules/${sid}`, { token: tok(id) });
  const sum = (r) => `${r.data.added}/${r.data.updated}/${r.data.skipped}`;
  const clean = async () => {
    await q(`DELETE FROM schedules WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'qt-%') OR title LIKE 'QT %'`);
    await q(`DELETE FROM users WHERE email LIKE 'qt-%'`);
  };

  // Router lịch riêng với AI giả: mỗi ảnh trả một danh sách cho trước (router chính đã giữ tham chiếu tới AI thật)
  const scanWith = async (id, answers) => {
    const gem = require(path.join(__dirname, '..', 'utils', 'gemini'));
    const file = require.resolve(path.join(__dirname, '..', 'routes', 'schedules.routes'));
    const real = gem.generateContentWithFallback, cached = require.cache[file];
    let n = 0, srv;
    try {
      gem.generateContentWithFallback = async () => answers[n++];
      delete require.cache[file];
      const mini = express();
      mini.use(express.json());
      mini.use(require(path.join(__dirname, '..', 'middlewares', 'auth')).optionalAuth);
      mini.use('/api/schedules', require(file));
      srv = http.createServer(mini);
      await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
      const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/schedules/ocr-parse`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok(id)}` },
        body: JSON.stringify({ images: answers.map(() => 'data:image/png;base64,AAAA') }),
      });
      return await res.json();
    } finally {
      if (srv) await new Promise((ok) => srv.close(ok));
      gem.generateContentWithFallback = real;
      if (cached) require.cache[file] = cached; else delete require.cache[file];
    }
  };

  return async () => {
    await clean();
    try {
      const D = await day(3), D2 = await day(4);
      const [y, m, d] = D.split('-');
      const base = [
        { title: 'QT Mạng máy tính', specificDate: D, dayOfWeek: 3, startPeriod: 1, endPeriod: 3, room: 'C202', teacherName: 'Cô A', scheduleType: 'study' },
        { title: 'QT Mạng máy tính', specificDate: D, dayOfWeek: 3, startPeriod: 7, endPeriod: 9, room: 'C202', teacherName: 'Cô A', scheduleType: 'study' },
        { title: 'QT Cơ sở dữ liệu', specificDate: D2, dayOfWeek: 4, startPeriod: 1, endPeriod: 3, teacherName: 'Giảng viên bộ môn', scheduleType: 'study' },
      ];
      const sv = await make('a'), sv2 = await make('b');

      let r = await save(sv, base);
      const first = await rowsOf(sv);
      check('TC-QA01', 'Đúng', 'Quét và lưu lần đầu; một môn có ca sáng và ca chiều', 'POST /schedules/bulk-import', 'Đủ 3 buổi', r.status === 200 && sum(r) === '3/0/0' && first.length === 3 && first[2].room === 'C201' && first[2].gv === 'Giảng viên bộ môn', `${short(r.data)} ${short(first)}`);
      r = await save(sv, base);
      check('TC-QA02', 'Bấm trùng', 'Quét lại đúng ảnh cũ rồi lưu', 'bulk-import lần 2', 'Không thêm buổi nào, dữ liệu không đổi, báo rõ', r.status === 200 && r.data.success && sum(r) === '0/0/3' && /đã có/.test(r.data.message) && short(await rowsOf(sv)) === short(first), short(r.data));
      r = await save(sv, [{ ...base[0], title: '  qt mạng  MÁY tính ', endPeriod: 4 }, { ...base[1], specificDate: `${d}/${m}/${y}`, startPeriod: '9', endPeriod: '7' }]);
      check('TC-QA03', 'Biên', 'AI đọc khác hoa thường, thừa dấu cách, lệch một tiết, ngày dạng DD/MM/YYYY, tiết ngược', 'bulk-import', 'Vẫn nhận ra buổi cũ', sum(r) === '0/0/2' && (await rowsOf(sv)).length === 3, short(r.data));
      r = await save(sv, [
        { ...base[0], startPeriod: 4, endPeriod: 5 }, { ...base[0], specificDate: D2, startPeriod: 7, endPeriod: 9 },
        { ...base[0], title: 'QT Mạng máy tính nâng cao' }, { ...base[0], scheduleType: 'exam' }, base[0],
      ]);
      check('TC-QA04', 'Biên', 'Khác tiết, khác ngày, tên gần giống, lịch thi cùng giờ; lẫn một buổi đã có', 'bulk-import', 'Thêm 4, bỏ qua 1', sum(r) === '4/0/1' && /Đã thêm 4 buổi, bỏ qua 1 buổi đã có/.test(r.data.message) && (await rowsOf(sv)).length === 7, short(r.data));

      r = await save(sv, [{ ...base[0], room: 'C305', teacherName: 'Thầy B' }, { ...base[2], room: '', teacherName: 'Giảng viên bộ môn' }, { ...base[1], room: '', teacherName: 'Thầy C' }]);
      const now = await rowsOf(sv);
      check('TC-QA05', 'Đúng', 'Trường đổi phòng, giảng viên; ảnh không đọc được phòng', 'bulk-import', 'Sửa buổi cũ, không thêm; phần không đọc được giữ nguyên', sum(r) === '0/2/1' && now.length === 7 && now[0].room === 'C305' && now[0].gv === 'Thầy B' && now[1].room === 'C202' && now[1].gv === 'Thầy C' && now[2].room === 'C201', `${short(r.data)} ${short(now.slice(0, 3))}`);

      const two = await Promise.all([save(sv2, base), save(sv2, base), save(sv2, base)]);
      check('TC-QA06', 'Bấm trùng', 'Bấm lưu ba lần cùng lúc', 'bulk-import x3', 'Chỉ lưu một lượt: 3 buổi', two.every((x) => x.status === 200) && two.map(sum).sort().join() === '0/0/3,0/0/3,3/0/0' && (await rowsOf(sv2)).length === 3 && short(await rowsOf(sv)) === short(now), two.map(sum).join());
      const bad = await save(sv2, [{ ...base[0], startPeriod: 11, endPeriod: 12 }, { ...base[0], specificDate: 'không rõ' }]);
      const anon = await call('POST', '/api/schedules/bulk-import', { body: { schedules: base } });
      check('TC-QA07', 'Biên', 'Một dòng ngày sai; khách chưa đăng nhập', 'bulk-import', 'Báo lỗi, không lưu nửa chừng; khách 401', bad.status >= 400 && anon.status === 401 && (await rowsOf(sv2)).length === 3, `${bad.status} ${anon.status}`);

      const scan = await scanWith(sv2, [
        JSON.stringify([{ ...base[0], room: '' }, base[1]]),
        JSON.stringify([{ ...base[0], title: 'QT MẠNG máy tính', endPeriod: 4 }, base[2], { specificDate: D }, null]),
      ]);
      check('TC-QA08', 'Đúng', 'Hai ảnh chụp chồng nhau, ảnh đầu bị mất phòng', 'POST /schedules/ocr-parse (AI giả)', '3 buổi; buổi trùng lấy phòng từ ảnh sau', scan.success && scan.totalScanned === 3 && scan.data[0].room === 'C202' && scan.data[0].endPeriod === 3, short(scan));

      // Dữ liệu đã lỡ trùng từ trước khi có bản sửa
      const old = await make('c');
      const o1 = await raw(old, 'QT Cũ', D, 1, 3, 'C1'), o2 = await raw(old, 'QT cũ', D, 1, 3, 'C2'), o3 = await raw(old, 'QT Cũ', D, 1, 4, 'C3');
      const pm = await raw(old, 'QT Cũ', D, 7, 9, 'C1'), exam = await raw(old, 'QT Cũ', D, 1, 3, 'truc tuyen', 'exam'), foreign = await raw(sv2, 'QT Cũ', D, 1, 3, 'C1');
      const seen = (await tkb(old)).map((x) => x.id).sort((a, b) => a - b).join();
      check('TC-QA09', 'Đúng', 'Lịch đã trùng từ trước', 'GET /schedules/student-schedule', 'Mỗi buổi hiện một lần (bản mới nhất); ca chiều và lịch thi vẫn hiện; chưa xóa dữ liệu', seen === [o3, pm, exam].join() && (await rowsOf(old)).length === 5, `${seen} (${[o1, o2, o3, pm, exam]})`);
      const steal = await del(sv2, o3), odd = await del(old, 2147483647);
      const intact = (await rowsOf(old)).length;
      r = await del(old, o3);
      const left = (await rowsOf(old)).map((x) => x.id).join();
      const kept = (await rowsOf(sv2)).some((x) => x.id === foreign);
      check('TC-QA10', 'IDOR', 'Xóa buổi có bản trùng; xóa lịch người khác', 'DELETE /schedules/:id', 'Xóa hết bản trùng của buổi đó, không hiện lại; của người khác còn nguyên, 404', steal.status === 404 && odd.status === 404 && intact === 5 && r.status === 200 && left === [pm, exam].join() && kept && (await tkb(old)).length === 2, `${steal.status} ${odd.status} ${r.status} ${left}`);
    } finally {
      await clean();
    }
  };
};
