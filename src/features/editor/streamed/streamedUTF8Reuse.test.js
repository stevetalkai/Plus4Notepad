import test from "node:test";
import assert from "node:assert/strict";
import { PieceTreeTextBufferBuilder } from "monaco-editor/esm/vs/editor/common/model/pieceTreeTextBuffer/pieceTreeTextBufferBuilder.js";
import { StreamedBlockStore } from "./streamedBlockStore.js";
import { createUTF8Reuse } from "./streamedUTF8Reuse.js";

const size = 512 * 1024 * 1024;

test("多个旧块逐字节相同才复用，支持非对齐输入和变长区间", () => {
  const source = { chunks: [{ buffer: "新" }, { buffer: "😀abc" }] };
  createUTF8Reuse(source, size, "utf-8").remember();
  const reuse = createUTF8Reuse({ chunks: [] }, size, "utf-8");
  const bytes = text => new TextEncoder().encode(text);
  assert.deepEqual(reuse.match(bytes("新😀abc")), ["新", "😀abc"]);
  assert.deepEqual(reuse.match(bytes("_新😀abc").subarray(1)), ["新", "😀abc"]);
  assert.deepEqual(reuse.match(bytes("新")), ["新"]);
  for (const changed of ["旧😀abc", "新😀abd", "新😀ab", "新😀abcd"]) {
    assert.equal(reuse.match(bytes(changed)), null);
  }
  assert.equal(reuse.match(bytes("新").slice(0, 2)), null);
  assert.equal(createUTF8Reuse({ chunks: [{}, {}] }, size, "utf-8").match(bytes("新")), null);
});

test("普通文件、非 UTF-8 文件、没有原始分块接口的版本走正常解码", () => {
  assert.equal(createUTF8Reuse({ chunks: [] }, 32 * 1024 * 1024, "utf-8"), null);
  assert.equal(createUTF8Reuse({ chunks: [] }, size, "big5"), null);
  assert.equal(createUTF8Reuse({}, size, "utf-8"), null);
});

test("重开只复用仍有原文且字节一致的区间，关闭旧文档后不再访问旧块", () => {
  const builder = new PieceTreeTextBufferBuilder();
  const store = new StreamedBlockStore(builder);
  const parts = ["标题\n", "数据😀\n".repeat(50000), "末尾"];
  for (const part of parts) store.accept(part);
  const { disposable } = store.finish().create(1);
  createUTF8Reuse(builder, size, "utf-8").remember();
  const reuse = createUTF8Reuse({ chunks: [{}] }, size, "utf-8");
  const bytes = text => new TextEncoder().encode(text);
  const tail = parts.slice(1).join("");
  assert.deepEqual(reuse.match(bytes(tail)), parts.slice(1));
  assert.equal(reuse.match(bytes(tail.replace("末尾", "修改"))), null);
  disposable.dispose();
  assert.equal(reuse.match(bytes(tail)), null);
});
