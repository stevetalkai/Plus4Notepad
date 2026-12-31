import assert from "node:assert/strict";
import test from "node:test";
import { createIndexBuilder } from "./indexBuilder.js";
import { buildCSVTableView, parseCSVText } from "./parser.js";
import { indexedCSV } from "./indexedPreview.js";
import { CSV_CHUNK_SIZE, rangeSource } from "./modelRanges.js";
import { createCSVPreviewLoader } from "./previewLoader.js";
import { csvModelInput } from "./modelInput.js";


function modelFor(text) {
  const reads = [];
  let version = 1;
  return {
    reads,
    modify: () => version++,
    getVersionId: () => version,
    getValue: () => assert.fail("preview must not copy the document"),
    getLineCount: () => text.split("\n").length,
    getValueLength: () => text.length,
    getPositionAt: offset => ({ lineNumber: 1, column: 1 + offset }),
    getValueInRange: ({ startColumn, endColumn }) => {
      reads.push(endColumn - startColumn);
      return text.slice(startColumn - 1, endColumn - 1);
    },
  };
}

function streamed(t, model) { model.streamed = true; }

const options = { hasHeaderRow: true, delimiterMode: "auto" };
const load = (model, name = "a.csv") => new Promise(resolve => {
  createCSVPreviewLoader(resolve).load(model, name, name, options);
});

test("every split of a quoted or malformed record preserves CRLF, BOM and absolute offsets", () => {
  for (const sep of [",", ";", "\t"]) {
    const text = '\uFEFFa,b\r\n1,"𠮷,\r\n""引号"""\r\n2,"bad"x\n3,b"ad\n\n4,"end'.replaceAll(",", sep);
    const expected = parseCSVText(text, { delimiterMode: sep });
    for (let i = 1; i < text.length; i++) {
      const append = createIndexBuilder(sep);
      assert.equal(append(text.slice(0, i), false), null);
      const result = append(text.slice(i), true);
      assert.equal(result.totalRecords, expected.totalRecords);
      assert.equal(result.maxColumns, expected.maxColumns);
      assert.deepEqual(result.issues, expected.issues);
    }
  }
});

test("streamed TSV reads bounded ranges, handles quoted newlines and revisits the last page", async t => {
  const prefix = "a".repeat(16383);
  const long = prefix + "😀" + "b".repeat(CSV_CHUNK_SIZE);
  const text = "id\tnote\r\n" + "00001\t你好\r\n".repeat(120000)
    + '120001\t"' + long + '\r\nb"\r\n120002\tlast\r\n';
  const model = modelFor(text);
  streamed(t, model);
  const result = await load(model, "a.TSV");
  const parsed = result.parsed;
  const view = buildCSVTableView(parsed);
  assert.equal(view.shownRows, 120002);
  assert.equal(parsed.streamed, true);
  assert.equal(view.headers[0].editable, true);
  const end = view.rowAt(120001);
  assert.equal(end.editable, true);
  assert.equal(end.sourceLine, 120004);
  assert.equal(end.startOffset, text.indexOf("120002\tlast"));
  assert.deepEqual(end.cells, ["120002", "last"]);
  assert.equal(view.rowAt(120000).cells[1], prefix + "…");
  const before = model.reads.length;
  for (let i = 0; i < 20; i++) view.rowAt(120001);
  assert.equal(model.reads.length, before);
  assert.ok(Math.max(...model.reads) <= CSV_CHUNK_SIZE);
  model.modify();
  assert.equal(parsed.recordAt(30000), undefined, "do not apply stale offsets to a different version");
});

test("large editable models never need a full-text preview, even when the final page is a blank record", async () => {
  const text = "id,name\n" + "1,unchanged\n".repeat(65535) + "\n";
  const { parsed } = await load(modelFor(text));
  assert.deepEqual(parsed.recordAt(65536).cells, [""]);
  assert.equal(parsed.recordAt(65536).startOffset, text.length - 1);
  assert.equal(parsed.recordAt(65535).editable, true);
  assert.equal(parsed.recordAt(65535).cellEnds[1], text.length - 2);
});

test("enabling headers while a scrolled preview is being reindexed keeps the matching header", async t => {
  const model = modelFor("id,名称\n" + "12,北京\n".repeat(30000));
  streamed(t, model);
  const { parsed } = await new Promise(resolve => {
    createCSVPreviewLoader(resolve).load(model, "a", "a.csv", { ...options, hasHeaderRow: false });
  });
  const view = buildCSVTableView(parsed, { hasHeaderRow: false });
  assert.equal(view.rowAt(20000).cells[0], "12");
  model.modify();
  const reads = model.reads.length;
  const updated = buildCSVTableView(parsed, { hasHeaderRow: true });
  assert.deepEqual(updated.headers.map(cell => cell.text), ["id", "名称"]);
  assert.equal(updated.rowAt(1500), undefined);
  assert.equal(model.reads.length, reads);
});

test("worker input is bounded, abandoned jobs stop reading and fallback stays incremental", async t => {
  const saved = globalThis.Worker;
  t.after(() => { globalThis.Worker = saved; });
  const jobs = [];
  globalThis.Worker = class {
    constructor() { jobs.push(this); this.queue = []; }
    postMessage(part) { this.queue.push(part); }
    terminate() { this.stopped = true; }
  };
  const text = "a,b\n" + "1,abcdefghijkl\n".repeat(155000);
  const model = modelFor(text);
  streamed(t, model);
  let publication = null;
  const loader = createCSVPreviewLoader(value => { publication = value; });
  loader.load(model, "first", "a.csv", options);
  assert.equal(jobs[0].queue.length, 2);
  model.modify();
  const reads = model.reads.length;
  jobs[0].onmessage({ data: null });
  assert.ok(jobs[0].stopped);
  assert.equal(model.reads.length, reads);
  assert.equal(publication, null);
  loader.load(model, "first", "a.csv", options);
  const append = createIndexBuilder(",");
  const job = jobs[1];
  while (job.queue.length) {
    const part = job.queue.shift();
    job.onmessage({ data: append(part.text, part.final) });
    assert.ok(job.queue.length <= 2);
  }
  assert.equal(publication.parsed.totalRecords, 155001);
  const fallback = load(model);
  jobs[2].onerror({ preventDefault() {} });
  assert.equal((await fallback).parsed.totalRecords, 155001);
  assert.ok(model.reads.every(n => n <= CSV_CHUNK_SIZE));
});

test("CSV buffer construction preserves boundary characters and standard model editing input", () => {
  const chunk = 60 * 1024;
  const text = "0".repeat(chunk - 1) + "\r\n" + "B".repeat(chunk - 2) + "😀\r\n" + "001,数据\r\n".repeat(140000);
  assert.equal(csvModelInput(text, "a.log"), text);
  assert.equal(csvModelInput("short", "a.csv"), "short");
  const { textBuffer, disposable } = csvModelInput(text, "TABLE.CSV").create(1);
  try {
    assert.equal(textBuffer.getLineCount(), 140003);
    assert.equal(textBuffer.getLineContent(1).length, chunk - 1);
    assert.ok(textBuffer.getLineContent(2).endsWith("😀"));
    assert.equal(textBuffer.getLineContent(140002), "001,数据");
    assert.equal(textBuffer.getEOL(), "\r\n");
  } finally {
    disposable.dispose();
  }
});

test("a streamed CSV over 32 MiB can reach row one million without copying the document", async () => {
  const text = "id,note\n" + "123456,example of a longer description\n".repeat(999999) + "999999,last\n";
  assert.ok(text.length > 32 * 1024 * 1024);
  const model = modelFor(text);
  model.streamed = true;
  model.getLineCount = () => 1000002;
  const view = buildCSVTableView((await load(model)).parsed);
  assert.equal(view.shownRows, 1000000);
  assert.deepEqual(view.rowAt(999999).cells, ["999999", "last"]);
  assert.ok(model.reads.every(length => length <= CSV_CHUNK_SIZE));
});
