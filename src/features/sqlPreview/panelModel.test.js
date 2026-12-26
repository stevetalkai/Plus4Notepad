import test from "node:test";
import assert from "node:assert/strict";
import { copyGrid, filteredRows, inspectSQL, statementAt, tableGrid } from "./panelModel.js";
import { panelStrings } from "./panelStrings.js";
const t = panelStrings(["en"]);

test("10 列 20 行，搜索、复制和定位末格", () => {
  const names = Array.from({ length: 10 }, (_, i) => "c" + i);
  const rows = Array.from({ length: 20 }, (_, i) => "(" + names.map((n) => "'r" + i + n + "'").join(",") + ")");
  const text = "INSERT INTO t (" + names.join(",") + ") VALUES " + rows.join(",\n");
  const [item] = inspectSQL(text).statements;
  const grid = tableGrid(item, t);
  assert.equal(grid.offset(19, 9), text.indexOf("'r19c9'"));
  const found = filteredRows(grid.rows, "R19c9");
  assert.deepEqual(found, [19]);
  assert.ok(copyGrid(grid, found).endsWith("'r19c9'"));
});
test("带库名的表结构、索引和四类语句可以双向定位", () => {
  const text =
    "CREATE TABLE a.t (id INT PRIMARY KEY); CREATE INDEX ix ON a.t(id); CREATE TABLE b.t (n INT); INSERT INTO a.t VALUES (1); UPDATE a.t SET id=2; DELETE FROM a.t;";
  const { tables, statements } = inspectSQL(text);
  const [a, b] = Array.from(tables.values());
  assert.equal(a.indexes[0].name, "ix");
  assert.equal(b.items.length, 1);
  assert.equal(a.items.length, 4);
  for (const item of statements) assert.equal(statementAt(statements, item.tableRange.start), item);
  assert.equal(tableGrid(a.items[2], t).offset(0), text.indexOf("id=2"));
});
