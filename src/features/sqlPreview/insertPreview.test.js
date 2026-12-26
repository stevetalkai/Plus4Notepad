import test from "node:test";
import assert from "node:assert/strict";
import { parseSQLTablePreviews as parse } from "./parser.js";

test("无建表语句和列名时使用编号，区分空字符串、NULL 和缺少的值", () => {
  const [insert] = parse("INSERT INTO users VALUES (1, ''), (2, NULL), (3), (4, , 'end');");
  assert.deepEqual(
    insert.columns.map((column) => column.name),
    ["#1", "#2", "#3"],
  );
  assert.deepEqual(insert.rows, [["1", "''"], ["2", "NULL"], ["3"], ["4", "", "'end'"]]);
  assert.deepEqual(insert.issueRows, [3, 4]);
});

test("对照已知列数提示缺列和多列，保留多余内容，忽略 VALUES 后的其他括号", () => {
  const [, insert, explicit] = parse(`
    CREATE TABLE t (id INT, name TEXT);
    INSERT INTO t VALUES (1), (2, 'b'), (3, 'c', 4);
    INSERT INTO t (id, name) VALUES (4, concat('a', 'b')), (5,)
      ON CONFLICT (id) DO UPDATE SET name = upper(name);
  `);
  assert.deepEqual(
    insert.columns.map((column) => column.name),
    ["id", "name", "#3"],
  );
  assert.deepEqual(insert.issueRows, [1, 3]);
  assert.deepEqual(explicit.issueRows, [2]);
  assert.deepEqual(explicit.rows, [
    ["4", "concat('a', 'b')"],
    ["5", ""],
  ]);
});

test("多行记录只提示有问题的数据行，超出预览的记录也检查", () => {
  const [insert] = parse("INSERT INTO t VALUES (1, 'a'), (2, 'b'), (3, 'c'), (4), (5, 'd');");
  assert.deepEqual(insert.issueRows, [4]);
  assert.deepEqual(
    insert.columns.map((column) => column.name),
    ["#1", "#2"],
  );
});

test("连续插入同一张宽表时复用字段，显式列仍按语句指定的顺序显示", () => {
  const fields = Array.from({ length: 100 }, (_, i) => `c${i} INT`).join(", ");
  const [create, first, second, named] = parse(`
    CREATE TABLE metrics (${fields});
    INSERT INTO metrics VALUES (1);
    INSERT INTO metrics VALUES (2);
    INSERT INTO metrics (c99, c1) VALUES (99, 1);
  `);
  assert.equal(first.columns, create.columns);
  assert.equal(second.columns, first.columns);
  assert.deepEqual(named.columns, [create.columns[99], create.columns[1]]);
  assert.deepEqual(named.issueRows, []);
});
