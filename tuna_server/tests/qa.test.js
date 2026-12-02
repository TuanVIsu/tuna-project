// tests/qa.test.js
// [P10] Chạy bộ QA bằng node:test — mỗi test case là một sub-test, in rõ Mã TC + kết quả thực tế khi Fail.
// Cần CSDL PostgreSQL kiểm thử riêng: xem tests/README.md.
const test = require('node:test');
const assert = require('node:assert');
const { runQa } = require('./qa.harness');

test('TUNA QA – API (phân quyền, IDOR, biên, rò rỉ, bấm trùng)', async (t) => {
  const results = await runQa();
  assert.ok(results.length > 0, 'Không có test case nào được chạy');
  for (const r of results) {
    await t.test(`${r.id} [${r.group}] ${r.name}`, () => {
      assert.strictEqual(r.status, 'Pass', `Mong đợi: ${r.expected} | Thực tế: ${JSON.stringify(r.actual)}`);
    });
  }
});
