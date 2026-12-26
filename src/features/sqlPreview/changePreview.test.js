import assert from "node:assert/strict";
import test from "node:test";
import { parseSQLTablePreviews as parse } from "./parser.js";

test("UPDATE 子查询内的 WHERE 不会取消全表提醒或截断赋值", () => {
  const value = "(SELECT MAX(quota) FROM plans WHERE tier = 'free')";
  const [all, one] = parse(`
    UPDATE users SET quota = ${value};
    UPDATE users SET quota = ${value}, active = 1 WHERE id = 1;
  `);
  assert.equal(all.dangerous, true);
  assert.equal(all.condition, "");
  assert.deepEqual(all.assignments, [{ column: "quota", value }]);
  assert.equal(one.dangerous, false);
  assert.equal(one.condition, "id = 1");
  assert.deepEqual(one.assignments, [...all.assignments, { column: "active", value: "1" }]);
});

test("DELETE 仅使用外层条件，保留其中的嵌套表达式", () => {
  const using = "USING (SELECT id FROM logs WHERE id IN (SELECT id FROM tmp WHERE ok)) q";
  const outer = "users.id = q.id AND EXISTS (SELECT 1 FROM tmp WHERE ok)";
  const [all, some] = parse(`DELETE FROM users ${using}; DELETE FROM users ${using} wHeRe ${outer};`);
  assert.equal(all.dangerous, true);
  assert.equal(all.condition, "");
  assert.equal(some.dangerous, false);
  assert.equal(some.condition, outer);
});

test("注释、字符串、引号字段和未写完的 WHERE 不能隐藏警告", () => {
  const changes = parse(`
    UPDATE users SET "WHERE" = 'WHERE' /* WHERE x */;
    DELETE FROM users -- WHERE id = 1
    ;
    UPDATE users SET id = 2 WHERE /* pending */;
    DELETE FROM users WHERE;
    UPDATE users SET memo = $msg$don't; WHERE id = 1$msg$;
  `);
  assert.equal(changes.length, 5);
  for (const change of changes) assert.equal(change.dangerous, true);
});
