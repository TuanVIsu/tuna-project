// scripts/migrate-schools.js
// [MT-A1] Thêm bảng trường/cơ sở và cột school_id (xem config/migrations.js). Chạy trong thư mục tuna_server:
//   npm run migrate:schools                            chỉ kiểm tra, KHÔNG ghi gì
//   npm run migrate:schools -- --apply --da-sao-luu    áp dụng (sau khi đã sao lưu CSDL)
//   npm run migrate:schools -- --revert --da-sao-luu   gỡ ra (chỉ khi chưa có trường thứ hai hay cơ sở nào)
require('dotenv').config();
const pool = require('../config/db').platform;
const { inspectSchoolSchema, ensureSchoolSchema, revertSchoolSchema } = require('../config/migrations');

const KNOWN = ['--apply', '--revert', '--da-sao-luu'];
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const revert = args.includes('--revert');

const main = async () => {
  const unknown = args.filter((a) => !KNOWN.includes(a));
  if (unknown.length) throw new Error(`Tham số lạ: ${unknown.join(' ')}. Dùng: ${KNOWN.join(' ')}`);
  if (apply && revert) throw new Error('Chỉ chọn một trong hai: --apply hoặc --revert');
  if ((apply || revert) && !args.includes('--da-sao-luu')) {
    throw new Error('Hãy sao lưu CSDL trước, rồi chạy lại kèm --da-sao-luu');
  }

  const { rows } = await pool.query(`SELECT current_database() AS db`);
  const { host, port } = pool.options;
  console.log(`CSDL: ${rows[0].db}${host ? ` tại ${host}:${port}` : ' (theo DATABASE_URL)'}`);

  if (revert) {
    const r = await revertSchoolSchema(pool);
    return console.log(r.reverted ? '✅ Đã gỡ A1.' : 'CSDL chưa có A1, không cần gỡ.');
  }
  if (apply) {
    const r = await ensureSchoolSchema(pool);
    return console.log(r.changes.length ? `✅ Đã áp dụng ${r.changes.length} thay đổi:\n  - ${r.changes.join('\n  - ')}` : '✅ A1 đã có sẵn, không đổi gì.');
  }
  const r = await inspectSchoolSchema(pool);
  if (r.problems.length) throw new Error(`Chưa áp dụng được:\n  - ${r.problems.join('\n  - ')}`);
  console.log(r.applied ? '✅ A1 đã có đủ.' : `Sẽ thay đổi ${r.todo.length} mục (chưa ghi gì):\n  - ${r.todo.join('\n  - ')}`);
};

main()
  .catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end().catch(() => {}));
