import assert from "node:assert/strict";
import test from "node:test";
import { buildCSVTableView, parseCSVText } from "./parser.js";
import { buildCSVIndex, indexedCSV, updateCSVIndex } from "./indexedPreview.js";
import { csvWindow, CSV_ROW_HEIGHT, needsRowRefresh, visibleItems } from "./virtualRows.js";
import { createCSVPreviewLoader } from "./previewLoader.js";
import { createCSVCellEdits } from "./cellEdits.js";

function index(text, delimiter = ",") {
  const sample = parseCSVText(text, { delimiterMode: delimiter });
  return indexedCSV(text, sample, buildCSVIndex(text, delimiter));
}

test("reads any record past both initial sample limits with global field offsets", () => {
  const source = ["\uFEFFid,amount", ...Array.from({ length: 56045 }, (_, i) =>
    i === 500 ? '501,"a,🦊""x\r\nb"' : (i + 1) + ",00123456789")].join("\r\n");
  const parsed = index(source);
  const view = buildCSVTableView(parsed, { hasHeaderRow: true });
  assert.equal(view.shownRows, 56045);
  assert.equal(view.truncation.isTruncated, false);
  assert.deepEqual(view.rowAt(500).cells, ["501", 'a,🦊"x\nb']);
  assert.equal(view.rowAt(501).sourceLine, 504);
  const last = view.rowAt(56044);
  assert.equal(last.recordIndex, 56045);
  assert.equal(source.slice(last.startOffset), "56045,00123456789");
  assert.equal(parsed.recordAt(56045).cellEnds[1], source.length);
  assert.equal(buildCSVTableView(parsed, { hasHeaderRow: false }).rowAt(0).cells[0], "id");
});

test("page boundaries preserve blank rows, delimiters, malformed rows and late extra columns", () => {
  for (const delimiter of [",", ";", "\t"]) {
    const text = "a,b\n" + "1,ok\n".repeat(509) + '\n2,"A\nB"\n3,bad"x\n4,ok,extra\n\n';
    const input = text.replaceAll(",", delimiter);
    const parsed = index(input, delimiter);
    const original = parseCSVText(input, { delimiterMode: delimiter, maxDataRows: 1000 });
    assert.equal(parsed.totalRecords, original.records.length);
    assert.equal(parsed.maxColumns, 3);
    assert.deepEqual(parsed.issues, original.issues);
    for (const [n, record] of original.records.entries()) assert.deepEqual(parsed.recordAt(n), record);
  }
});

test("cell edits adjust later page positions without changing a previous snapshot", () => {
  const text = "a,b\n" + "1,ok\n".repeat(1200);
  const old = index(text);
  const updated = text.replace("1,ok", '1,"多\n行"');
  const next = updateCSVIndex(old, updated, 1, 1);
  assert.equal(old.recordAt(1200).startLine, 1201);
  assert.deepEqual(next.recordAt(1200), index(updated).recordAt(1200));
  assert.equal(next.recordAt(1).cells[1], "多\n行");
});

test("virtual windows cover the first and final rows and keep the scroll surface bounded", () => {
  for (const n of [501, 50000, 100000, 500000, 1000000, 10000000]) {
    const height = 615;
    const top = csvWindow(n, 0, height);
    assert.equal(top.start, 0);
    assert.equal(top.before, 0);
    assert.ok((top.extent + height) * 5 < 33554432);
    const end = csvWindow(n, top.extent - height, height);
    assert.equal(end.end, n);
    assert.equal(end.after, 0);
    for (const pos of [0, 75, top.extent / 2, top.extent]) {
      const win = csvWindow(n, pos, height);
      assert.ok(win.end - win.start < 100);
      assert.equal(win.before + (win.end - win.start) * CSV_ROW_HEIGHT + win.after, top.extent);
    }
  }
});

test("short scrolls reuse buffered rows without exposing gaps, and long jumps refresh immediately", () => {
  for (const count of [50000, 1000000]) {
    let previous = 0;
    const height = 615;
    const end = csvWindow(count, 0, height).extent - height;
    for (const top of [40, 120, 175, 230, 10000, 9900, end, end - 100, 0]) {
      if (needsRowRefresh(count, top, previous)) previous = top;
      const win = csvWindow(count, previous, height);
      assert.ok(win.before <= top && win.extent - win.after >= top + height);
    }
  }
  assert.equal(needsRowRefresh(50000, 90, 0), false);
  assert.equal(needsRowRefresh(2000000, 1, 0), true);
});

test("a scrolled-away draft remains mounted exactly once, without expanding the window", () => {
  const range = csvWindow(1000000, 3000000, 670);
  for (const pinned of [0, range.start - 1, range.start, range.end, 999999]) {
    const items = visibleItems(range, pinned);
    assert.equal(items.filter(item => item.index === pinned).length, 1);
    assert.equal(items.reduce((h, item) => h + (item.height || CSV_ROW_HEIGHT), 0), range.extent);
    assert.ok(items.length < 80);
  }
});

test("late background replies cannot repopulate a closed, switched or changed table", t => {
  const pending = [];
  const Worker = globalThis.Worker;
  t.after(() => { globalThis.Worker = Worker; });
  globalThis.Worker = class {
    postMessage({ text, delimiter }) {
      pending.push(() => this.onmessage({ data: buildCSVIndex(text, delimiter) }));
    }
    terminate() {}
  };
  const results = [];
  const loader = createCSVPreviewLoader(source => results.push(source));
  let version = 1;
  const model = { getVersionId: () => version, getValue: () => "a,b\n" + "1,2\n".repeat(600) };
  const options = { hasHeaderRow: true, delimiterMode: "auto" };
  loader.load(model, "A", "a.csv", options);
  loader.load(model, "B", "b.csv", options);
  pending.shift()();
  version++;
  pending.shift()();
  loader.load(model, "B", "b.csv", options);
  loader.clear();
  pending.shift()();
  assert.deepEqual(results, []);
  loader.load(model, "A", "a.csv", options);
  pending.shift()();
  assert.equal(results[0].parsed.totalRecords, 601);
  assert.equal(results.length, 1);
});

test("editing at the end of a large model leaves the preceding bytes and adjacent navigation intact", async () => {
  const prefix = "id,label\r\n" + "0001,unchanged\r\n".repeat(40000);
  let text = prefix + "last,old\r\nend,done";
  let version = 1, source;
  const lines = () => text.split("\r\n");
  function offset(n, column) {
    return lines().slice(0, n - 1).reduce((i, line) => i + line.length + 2, column - 1);
  }
  const model = {
    getValueLength: () => text.length, getLineCount: () => lines().length,
    getValue: () => text, getEOL: () => "\r\n", isDisposed: () => false, getVersionId: () => version,
    getPositionAt(i) {
      const before = text.slice(0, i).split("\r\n");
      return { lineNumber: before.length, column: before.at(-1).length + 1 };
    },
    getValueInRange: r => text.slice(offset(r.startLineNumber, r.startColumn), offset(r.endLineNumber, r.endColumn)),
  };
  const editor = {
    getModel: () => model, getRawOptions: () => ({}), pushUndoStop() {}, focus() {},
    executeEdits(_, [{ range, text: field }]) {
      text = text.slice(0, offset(range.startLineNumber, range.startColumn))
        + field + text.slice(offset(range.endLineNumber, range.endColumn));
      version++;
      return true;
    },
  };
  let ready;
  const first = new Promise(resolve => { ready = resolve; });
  const loader = createCSVPreviewLoader(value => { source = value; ready(); });
  const refresh = cell => loader.load(model, "doc", "orders.csv", { hasHeaderRow: true, delimiterMode: "auto" }, cell);
  const edits = createCSVCellEdits({ currentPreview: () => source, currentEditor: () => editor, refresh });
  refresh();
  await first;
  const cell = edits.begin(source, 40001, 1);
  assert.equal(cell.value, "old");
  assert.ok(edits.commit(cell, 'new,"\nword'));
  assert.equal(text, prefix + 'last,"new,""\r\nword"\r\nend,done');
  const next = edits.adjacent(cell, "Enter", false);
  assert.equal(next.value, "done");
  assert.equal(next.range.startLineNumber, 40004);
  loader.clear();
});

test("a scaled WebView2 scroll surface can reach the millionth record", () => {
  const height = 524;
  const extent = csvWindow(1000000, 0, height).extent;
  for (const scale of [1, 1.25, 1.5, 2, 3, 4, 5]) {
    const webViewLimit = Math.floor(33554432 / scale) - 100;
    const bottom = Math.min(extent, webViewLimit) - height;
    const win = csvWindow(1000000, bottom, height);
    assert.equal(win.end, 1000000);
    assert.equal(win.after, 0);
    assert.ok(visibleItems(win, -1).some(item => item.index === 999999));
  }
});
