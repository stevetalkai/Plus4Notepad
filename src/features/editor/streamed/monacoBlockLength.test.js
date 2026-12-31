import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { monacoBlockLengthPlugin } from '../../../../vite.monacoBlockLength.js';

const pieceTree = new URL(import.meta.resolve(
  'monaco-editor/esm/vs/editor/common/model/pieceTreeTextBuffer/pieceTreeBase.js'));

test('开发预打包和生产构建都按块长度建索引，升级 Monaco 时检查内部接口', async () => {
  const path = fileURLToPath(pieceTree);
  const source = await readFile(path, 'utf8');
  const plugin = monacoBlockLengthPlugin();
  const patched = plugin.transform(source, path);
  const accesses = source.match(/chunks\[i\]\.buffer\.length/g);
  assert.ok(accesses?.length);
  assert.equal(patched.match(/chunks\[i\]\.textLength \?\? chunks\[i\]\.buffer\.length/g)?.length, accesses.length);
  assert.match(patched, /str\.length >= 256 \* 1024/);
  assert.equal(plugin.transform(source, 'other.js'), null);
  let load;
  plugin.config().optimizeDeps.esbuildOptions.plugins[0].setup({
    onLoad({ filter }, fn) { assert.match(path, filter); load = fn; },
  });
  assert.equal((await load({ path })).contents, patched);
});

test("大块换行索引与原版 Monaco 的行起点、数组精度、字符判断和换行计数完全相同", async () => {
  const original = await import(pieceTree.href);
  const source = await readFile(pieceTree, "utf8");
  const patched = monacoBlockLengthPlugin().transform(source, pieceTree.pathname);
  assert.ok(patched.includes('str.indexOf("\\n"'));
  // 从内存直接运行构建插件的实际输出，保留其相对依赖。
  const moduleText = patched.replace(/from '([.][^']+)'/g, (_, path) => "from '" + new URL(path, pieceTree).href + "'");
  const updated = await import("data:text/javascript;base64," + Buffer.from(moduleText).toString("base64"));
  const long = "x".repeat(256 * 1024);
  const scratch = [];
  for (const text of [
    "", long.slice(1), long, "\n" + long, long + "\t\n\n", "a\n".repeat(150000),
    long + "\u0000\n", long + "\u007f", "中文\n😀\nאב\u2028" + long,
    long + "\r\n", "a\r\nb\nc\r" + long, long + "\r",
  ]) {
    const reference = original.createLineStarts([], text);
    const actual = updated.createLineStarts(scratch, text);
    assert.deepEqual({ ...actual }, { ...reference });
    assert.equal(scratch.length, 0);
  }
});
