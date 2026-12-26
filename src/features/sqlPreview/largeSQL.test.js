import test from "node:test";
import assert from "node:assert/strict";
import { scanDump, readStatement, describeRange } from "./largeSQL.js";
function mock(text) {
  return {
    getValueLength: () => text.length,
    getPositionAt: (n) => ({ lineNumber: 1, column: n + 1 }),
    getValue() {
      throw Error("full read");
    },
    getValueInRange({ startColumn, endColumn }) {
      assert.ok(endColumn - startColumn <= 131072);
      return text.slice(startColumn - 1, endColumn - 1);
    },
  };
}
test("跨块识别注释、转义、美元引号和分号，不读全文", () => {
  const s = "/* a; */ INSERT INTO users VALUES ('a;''b', $tag$;a$tag$); -- ;\nDELETE FROM users;";
  for (const size of [3, 7, 13, 37]) {
    const m = mock(s),
      ranges = [...scanDump(m, size)].flatMap((r) => r.ranges);
    assert.deepEqual(
      ranges.map((r) => describeRange(m, r).kind),
      ["INSERT", "DELETE"],
    );
  }
});
test("超长插入仅解析开头的完整记录，取消扫描后停止读取", () => {
  const m = mock("INSERT INTO t VALUES " + "('a;1'),".repeat(80000) + "('end');");
  const it = scanDump(m);
  it.next();
  it.return();
  assert.equal(it.next().done, true);
  const hit = describeRange(m, [...scanDump(m)].at(-1).ranges[0]);
  const partial = readStatement(m, { ...hit, end: 131072, partial: true });
  assert.equal(partial.truncated, true);
  assert.equal(partial.item.rows.length, 100);
  const { truncated, item } = readStatement(m, hit);
  assert.ok(truncated);
  assert.equal(item.rows.length, 100);
});
