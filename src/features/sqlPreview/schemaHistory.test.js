import test from "node:test";
import assert from "node:assert/strict";
import { parseSQLTablePreviews as parse } from "./parser.js";

const fields = (preview) => preview.columns.map((column) => column.name);

test("前面的语句不会使用稍后才创建或重建的表结构", () => {
  const [before, , first, dropped, , second] = parse(`
    DELETE FROM users;
    CREATE TABLE users (id INT, name TEXT);
    INSERT INTO users VALUES (1, 'Alex');
    DROP TABLE IF EXISTS users;
    DELETE FROM users;
    CREATE TABLE users (id INT, status TEXT);
    INSERT INTO users VALUES (2, 'active');
  `);
  assert.deepEqual(fields(before), []);
  assert.deepEqual(fields(first), ["id", "name"]);
  assert.deepEqual(fields(dropped), []);
  assert.deepEqual(fields(second), ["id", "status"]);
});

test("同名表仅按完整路径匹配，带点的引号名称独立处理", () => {
  const changes = parse(`
    CREATE TABLE sales.users (region TEXT);
    CREATE TABLE support.users (team TEXT);
    CREATE TABLE "sales.users" (literal TEXT);
    DELETE FROM sales.users;
    DELETE FROM support.users;
    DELETE FROM "sales.users";
    DELETE FROM users;
    DELETE FROM hr.users;
  `).slice(3);
  assert.deepEqual(changes.map(fields), [["region"], ["team"], ["literal"], [], []]);
});

test("ALTER 或批量 DROP 后不沿用旧字段，仍保留明确的更新值", () => {
  const changes = parse(`
    CREATE TABLE a (id INT);
    CREATE TABLE b (name TEXT);
    ALTER TABLE a ADD status TEXT;
    UPDATE a SET status = 'new';
    DELETE FROM b;
    DROP TABLE a, b;
    DELETE FROM b;
  `).slice(2);
  assert.deepEqual(changes.map(fields), [["status"], ["name"], []]);
});
