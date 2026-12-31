import assert from "node:assert/strict";
import test from "node:test";
import { PieceTreeTextBufferBuilder } from "monaco-editor/esm/vs/editor/common/model/pieceTreeTextBuffer/pieceTreeTextBufferBuilder.js";
import { StreamedBlockStore } from "../editor/streamed/streamedBlockStore.js";
import { registerStreamedBlockStore } from "../editor/streamed/blockRegistry.js";
import { startIndex, startScan } from "./indexTask.js";
import { buildCSVIndex } from "./indexedPreview.js";
import { rangeSource } from "./modelRanges.js";

function sourceFor(t, parts) {
  const builder = new PieceTreeTextBufferBuilder();
  const store = new StreamedBlockStore(builder);
  for (const part of parts) store.accept(part);
  const { textBuffer, disposable } = store.finish().create(1);
  t.after(() => disposable.dispose());
  function value() {
    const snapshot = textBuffer.createSnapshot(false);
    let result = "";
    for (let next = snapshot.read(); next !== null; next = snapshot.read()) result += next;
    return result;
  }
  let live = value();
  let version = 7;
  const model = {
    getVersionId: () => version,
    getPositionAt: i => ({ column: i + 1, lineNumber: 1 }),
    getValueInRange: range => live.slice(range.startColumn - 1, range.endColumn - 1),
  };
  registerStreamedBlockStore(model, store);
  return {
    value, store,
    source: () => rangeSource(model, live.length),
    edit(text) { version++; live = text; },
  };
}

function captureWorker(t) {
  const previous = globalThis.Worker;
  t.after(() => { globalThis.Worker = previous; });
  const queue = [];
  let worker;
  globalThis.Worker = class {
    constructor() { worker = this; }
    postMessage(value, transfer = []) {
      queue.push(structuredClone(value, { transfer }));
      assert.ok(queue.length <= 2);
    }
    terminate() { this.stopped = true; }
  };
  return { queue, worker: () => worker };
}

test("compressed blocks reach the CSV worker without detaching model data or decoding in the editor", async t => {
  const parts = ["id,name\r\n", "1,上海😀\r\n".repeat(9000) + '2,"abc\r', '\ndef"', '"ghi"\r\n',
    "\uFEFF,ok\r\n", "3,a\r\n".repeat(200), '4,"bad'];
  const fixture = sourceFor(t, parts);
  const text = fixture.value();
  const { queue, worker } = captureWorker(t);
  const savedSelf = globalThis.self;
  t.after(() => { globalThis.self = savedSelf; });
  globalThis.self = {
    postMessage(value, transfer = []) {
      worker().onmessage({ data: structuredClone(value, { transfer }) });
    },
  };
  await import("./indexPreview.worker.js");
  const source = fixture.source();
  source.read = () => assert.fail("unchanged model should not need text ranges");
  const readBlock = source.readBlock;
  let recycled = 0;
  source.readBlock = (index, scratch) => {
    const block = readBlock(index, scratch);
    if (scratch && block.bytes.buffer === scratch) recycled++;
    return block;
  };
  let result;
  startIndex(source, ",", index => { result = index; });
  assert.equal(queue.length, 2);
  while (queue.length) self.onmessage({ data: queue.shift() });
  assert.ok(recycled > 0);
  assert.ok(worker().stopped);
  assert.deepEqual(result, buildCSVIndex(text, ","));
  assert.equal(fixture.value(), text);
});

test("chart scans stream selected columns and use unsaved values after editing", async t => {
  const fixture = sourceFor(t, ["key,val\r\n", "A,2\r\n".repeat(40000), "B,3\r\nB,NA"]);
  const original = fixture.value();
  const { queue, worker } = captureWorker(t);
  const savedSelf = globalThis.self;
  t.after(() => { globalThis.self = savedSelf; });
  globalThis.self = {
    postMessage(value, transfer = []) {
      worker().onmessage({ data: structuredClone(value, { transfer }) });
    },
  };
  for (const edited of [false, true]) {
    if (edited) fixture.edit(original.replace("A,2", "A,7"));
    // Each chart request has its own worker and parser state.
    await import(`./indexPreview.worker.js?chart=${edited}`);
    const source = fixture.source();
    if (!edited) source.read = () => assert.fail("should use compressed blocks");
    let result;
    startScan(source, ",", value => { result = value; }, { group: 0, value: 1, header: true });
    while (queue.length) self.onmessage({ data: queue.shift() });
    assert.ok(worker().stopped);
    assert.deepEqual(result, {
      groups: [
        { label: "A", sum: edited ? 80005 : 80000, count: 40000 },
        { label: "B", sum: 3, count: 1 },
      ],
      used: 40001, skipped: 1,
    });
    assert.equal(fixture.value(), original);
  }
});

test("closing a chart ignores pending results and a failed worker never scans on the UI thread", t => {
  const fixture = sourceFor(t, ["name,val\n", "A,1\n".repeat(200)]);
  const { worker } = captureWorker(t);
  const options = { group: 0, value: -1, header: true };
  const cancel = startScan(fixture.source(), ",", () => assert.fail("closed chart"), options);
  cancel();
  worker().onmessage({ data: { result: { groups: [] } } });
  assert.ok(worker().stopped);
  globalThis.Worker = undefined;
  const source = fixture.source();
  source.read = () => assert.fail("cannot run chart on main thread");
  let result;
  startScan(source, ",", value => { result = value; }, options);
  assert.deepEqual(result, { error: "failed" });
});

test("same-length edits invalidate pending blocks and always use the current text", async t => {
  const fixture = sourceFor(t, ["a,b\r\n", "1,X\n".repeat(40000), "2,c\n"]);
  const { queue, worker } = captureWorker(t);
  const original = fixture.value();
  const edited = original.replace("1,X", "1\nX");
  startIndex(fixture.source(), ",", () => assert.fail("stale index"));
  fixture.edit(edited);
  worker().onmessage({ data: { recycled: queue[0].bytes.buffer } });
  assert.ok(worker().stopped);
  const source = fixture.source();
  assert.equal(source.readBlock, null);
  globalThis.Worker = undefined;
  const result = await new Promise(resolve => startIndex(source, ",", resolve));
  assert.deepEqual(result, buildCSVIndex(edited, ","));
});

test("worker failure after transferring a block restarts from normalized Monaco text", async t => {
  const fixture = sourceFor(t, ["a,b\r\n", "1,X\n".repeat(150000), "2,c\n"]);
  const { queue, worker } = captureWorker(t);
  const expected = buildCSVIndex(fixture.value(), ",");
  const pending = new Promise(resolve => startIndex(fixture.source(), ",", resolve));
  assert.equal(queue.length, 2);
  worker().onerror({ preventDefault() {} });
  assert.deepEqual(await pending, expected);
  assert.ok(worker().stopped);
  assert.deepEqual(buildCSVIndex(fixture.value(), ","), expected);
});

test("custom chart workers continue to receive plain text and never detached blocks", t => {
  const fixture = sourceFor(t, ["key,val\n", "A,1\n".repeat(15000)]);
  const { queue } = captureWorker(t);
  const source = fixture.source();
  source.readBlock = () => assert.fail("custom worker does not support compressed data");
  const cancel = startScan(source, ",", () => {}, { group: 0, value: 1 }, null, () => new Worker());
  assert.equal(queue.length, 1);
  assert.equal(queue[0].text, fixture.value());
  cancel();
});

test("ignore the last message if a same-length edit lands before publication", t => {
  const fixture = sourceFor(t, ["a,b\n1,X\n"]);
  const { worker } = captureWorker(t);
  startIndex(fixture.source(), ",", () => assert.fail("stale final index"));
  fixture.edit("a,b\n1,Y\n");
  worker().onmessage({ data: buildCSVIndex(fixture.value(), ",") });
  assert.ok(worker().stopped);
});
