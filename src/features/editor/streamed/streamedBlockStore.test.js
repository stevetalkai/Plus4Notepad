import test from "node:test";
import assert from "node:assert/strict";
import { PieceTreeTextBufferBuilder } from "monaco-editor/esm/vs/editor/common/model/pieceTreeTextBuffer/pieceTreeTextBufferBuilder.js";
import { StreamedBlockCodec } from "./streamedBlockCodec.js";
import { StreamedBlockStore } from "./streamedBlockStore.js";

function readAll(snapshot) {
  let text = "";
  for (let part = snapshot.read(); part !== null; part = snapshot.read()) text += part;
  return text;
}

function checkReleased(blocks, buffers) {
  assert.ok(blocks.every(block => block.bytes === null));
  if (typeof ArrayBuffer.prototype.transfer === "function") {
    assert.ok(buffers.every(buffer => buffer.byteLength === 0));
  }
}

function mockWorker() {
  const codec = new StreamedBlockCodec();
  return {
    queue: [],
    postMessage(bytes) { this.queue.push(bytes.slice()); },
    terminate() { this.stopped = true; },
    reply() {
      const raw = this.queue.shift();
      const packed = codec.pack(raw);
      this.onmessage({ data: packed === raw ? null : packed });
    },
  };
}

test("后台压缩保留顺序，最后几块未返回也能立即建立完整模型", () => {
  const builder = new PieceTreeTextBufferBuilder();
  const worker = mockWorker();
  const store = new StreamedBlockStore(builder, worker);
  const parts = ["小\n", "很大的块😀\n".repeat(90000), "结束前\n".repeat(300), "末尾"];
  for (const part of parts) store.accept(part);
  worker.reply();
  worker.reply();
  assert.equal(worker.queue.length, 1);
  assert.ok(builder.chunks[1].bytes.length < builder.chunks[1].rawLength);
  const { textBuffer, disposable } = store.finish().create(1);
  assert.ok(worker.stopped);
  assert.equal(readAll(textBuffer.createSnapshot(false)), parts.join(""));
  disposable.dispose();
});

test("后台拥堵、发送失败或线程出错时保留全部原文，取消后不接受迟到回复", () => {
  for (const reason of ["busy", "send", "error", "messageerror", "cancel"]) {
    const builder = new PieceTreeTextBufferBuilder();
    const worker = mockWorker();
    const store = new StreamedBlockStore(builder, worker);
    const parts = Array.from({ length: 20 }, (_, i) => ("第" + i + "段\n").repeat(100));
    store.accept(parts[0]);
    store.accept(parts[1]);
    const reply = worker.onmessage;
    if (reason === "cancel") {
      const first = builder.chunks[0];
      store.dispose();
      assert.ok(worker.stopped);
      reply({ data: Uint8Array.of(0) });
      assert.equal(first.bytes, null);
      continue;
    }
    if (reason === "send") worker.postMessage = () => { throw new Error("failed"); };
    if (reason === "error") worker.onerror();
    if (reason === "messageerror") worker.onmessageerror();
    for (const part of parts.slice(2)) store.accept(part);
    if (reason === "busy") assert.equal(worker.queue.length, 8);
    else assert.ok(worker.stopped);
    const { textBuffer, disposable } = store.finish().create(1);
    reply({ data: Uint8Array.of(0) });
    assert.equal(readAll(textBuffer.createSnapshot(false)), parts.join(""));
    disposable.dispose();
  }
});

test("原始块独立压缩，跨块 BOM、表情、短原文和末尾 CR 在缓存轮换后仍一致", () => {
  const builder = new PieceTreeTextBufferBuilder();
  const store = new StreamedBlockStore(builder);
  const parts = Array.from({ length: 9 }, (_, i) => "第" + i + "行😀".repeat(5000) + "\r\n");
  parts[3] = "\uFEFFx\r\n";
  parts.push("尾\r");
  for (const part of parts) store.accept(part);
  const { textBuffer, disposable } = store.finish().create(1);
  const blocks = [...builder.chunks];
  const buffers = blocks.map(block => block.bytes.buffer);
  assert.ok(blocks[0].bytes.length < blocks[0].rawLength);
  assert.equal(blocks[3].bytes.length, blocks[3].rawLength);
  assert.equal(readAll(textBuffer.createSnapshot(true)), parts.join("") + "\n");
  assert.equal(textBuffer.getLineContent(4), "\uFEFFx");
  assert.ok(store.cache.size < blocks.length);
  disposable.dispose();
  assert.equal(store.cache.size, 0);
  checkReleased(blocks, buffers);
});

test("混合换行统一时释放被替换的块，取消加载也释放已建好的块", () => {
  for (const cancel of [true, false]) {
    const builder = new PieceTreeTextBufferBuilder();
    const store = new StreamedBlockStore(builder);
    store.accept("中\r\n");
    store.accept("文\n");
    const first = builder.chunks[0];
    const buffer = first.bytes.buffer;
    if (cancel) {
      store.dispose();
    } else {
      const { textBuffer, disposable } = store.finish().create(1);
      assert.equal(first.bytes, null);
      assert.equal(readAll(textBuffer.createSnapshot(false)), "中\n文\n");
      const replacements = [...builder.chunks];
      const buffers = replacements.map(block => block.bytes.buffer);
      disposable.dispose();
      checkReleased(replacements, buffers);
    }
    checkReleased([first], [buffer]);
  }
});

test("重复很少的正文按原始字节保存，和压缩块交替读取时内容完整", () => {
  const builder = new PieceTreeTextBufferBuilder();
  const store = new StreamedBlockStore(builder);
  let seed = 37;
  const parts = Array.from({ length: 10 }, (_, index) => {
    if (index % 2) return ("编号" + index + "😀\n").repeat(30000);
    const bytes = new Uint8Array(256 * 1024);
    for (let i = 0; i < bytes.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      bytes[i] = 32 + ((seed >>> 16) % 95);
    }
    return new TextDecoder().decode(bytes) + "\n";
  });
  for (const part of parts) store.accept(part);
  const { textBuffer, disposable } = store.finish().create(1);
  assert.ok(builder.chunks.some(block => block.bytes.length === block.rawLength));
  assert.ok(builder.chunks.some(block => block.bytes.length < block.rawLength));
  assert.equal(readAll(textBuffer.createSnapshot(false)), parts.join(""));
  for (let i = parts.length - 1; i >= 0; i--) assert.equal(builder.chunks[i].buffer, parts[i]);
  const blocks = [...builder.chunks];
  const buffers = blocks.map(block => block.bytes.buffer);
  disposable.dispose();
  checkReleased(blocks, buffers);
});

test("只复用已压缩的输入，混入等长中文时不截断或覆盖原文", () => {
  const builder = new PieceTreeTextBufferBuilder();
  const store = new StreamedBlockStore(builder);
  const parts = ["a", "b", "中", "c", "d"].map(c => c.repeat(5000) + "\n");
  store.accept(parts[0]);
  store.accept(parts[1]);
  const first = store.inputs[0];
  assert.ok(first);
  store.accept(parts[2]);
  assert.equal(store.inputs[0], first);
  assert.equal(first[0], "b".charCodeAt(0));
  for (const part of parts.slice(3)) store.accept(part);
  const { textBuffer, disposable } = store.finish().create(1);
  assert.equal(store.inputs.length, 0);
  assert.equal(readAll(textBuffer.createSnapshot(false)), parts.join(""));
  disposable.dispose();
});
