import test from "node:test";
import assert from "node:assert/strict";
import { checkSQL, formatSQL } from "./sqlTools.js";
import { inspectSQL } from "./panelModel.js";
import { candidates } from "./candidates.js";

const inspect = inspectSQL;
test("排版可往返，保留注释、引号、连续运算符、占位符", () => {
  const text = "select 'a   b', \"from\", x::int, y->>'id' from t where a = 2 -- ; WHERE\n AND c=1;";
  const formatted = formatSQL(text, "format");
  assert.match(formatted, /\nfrom t\nwhere/);
  assert.equal(formatSQL(formatted, "compact"), text);
  assert.equal(
    formatSQL(text, "upper"),
    text.replace("select", "SELECT").replace("from t", "FROM t").replace("where", "WHERE"),
  );
  assert.equal(formatSQL(text, "lower"), text.replace(" AND ", " and "));
  assert.match(formatSQL("CREATE TABLE x(a INT,b TEXT);", "format"), /\n  b TEXT\n\)/);
});
test("检查括号、缺失值、引号、全表风险、清空与删除", () => {
  const s =
    "DELETE FROM x; UPDATE x SET a=1 WHERE (1=1); TRUNCATE x; DROP TABLE x; INSERT INTO t VALUES (1,2),(3); SELECT (1; SELECT 'open";
  assert.deepEqual(
    checkSQL(inspect(s)).map((i) => i.key),
    ["allRows", "always", "truncate", "drop", "shape", "paren", "quote"],
  );
  assert.deepEqual(checkSQL(inspect("DELETE FROM x WHERE id=1; SELECT '()'; -- TRUNCATE t;")), []);
});
test("同名表的别名补全互不干扰，切文档不保留候选", () => {
  const text = "CREATE TABLE a.t(x INT); CREATE TABLE b.t(y INT); SELECT u. FROM b.t AS u";
  assert.deepEqual(candidates(inspect(text), text.indexOf("u.") + 2), ["y"]);
  assert.deepEqual(candidates(inspect("SELECT u."), 9), []);
  const changed = "CREATE TABLE t(old INT); ALTER TABLE t RENAME COLUMN old TO new; SELECT t.";
  assert.deepEqual(candidates(inspect(changed), changed.length), []);
});
