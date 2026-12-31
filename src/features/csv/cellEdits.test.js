import assert from "node:assert/strict";
import test from "node:test";
import { createCSVCellEdits } from "./cellEdits.js";
import { parseCSVText } from "./parser.js";

function fixture(original, options = {}) {
  let text = original;
  let version = 1;
  let preview;
  let readOnly = false;
  const changes = [];
  const lines = () => text.split("\n");
  function offsetAt(line, column) {
    return lines().slice(0, line - 1).reduce((sum, part) => sum + part.length + 1, column - 1);
  }
  function offsets(range) {
    return [offsetAt(range.startLineNumber, range.startColumn), offsetAt(range.endLineNumber, range.endColumn)];
  }
  const model = {
    getVersionId: () => version,
    getEOL: () => text.includes("\r\n") ? "\r\n" : "\n",
    isDisposed: () => false,
    getPositionAt(offset) {
      const before = text.slice(0, offset).split("\n");
      return { lineNumber: before.length, column: before.at(-1).length + 1 };
    },
    getValueInRange: range => text.slice(...offsets(range)),
  };
  const editor = {
    getModel: () => model,
    getRawOptions: () => ({ readOnly }),
    focus() {},
    pushUndoStop() { changes.push("stop"); },
    executeEdits(_, [{ range, text: replacement }]) {
      const [start, end] = offsets(range);
      changes.push({ start, end, replacement });
      text = text.slice(0, start) + replacement + text.slice(end);
      version++;
      return true;
    },
  };
  function refresh() {
    preview = {
      model, version, documentKey: "doc", hasHeaderRow: options.hasHeaderRow !== false,
      parsed: { ...parseCSVText(text, options), streamed: Boolean(options.streamed) },
    };
  }
  refresh();
  const edits = createCSVCellEdits({ largeEdits: options.largeEdits, currentPreview: () => preview, currentEditor: () => editor, refresh });
  return {
    begin: (row, column) => edits.begin(preview, row, column), edits, changes,
    text: () => text,
    externalEdit(value) { text = value; version++; },
    lock() { readOnly = true; },
  };
}

test("changes only the raw field, including escaped quotes and multiline CRLF, in one undo step", () => {
  const source = '\uFEFFid;id;z\r\n0001;"🦊;中""文\r\n次行";\r\n';
  const f = fixture(source, { delimiterMode: ";" });
  const field = f.begin(1, 1);
  assert.equal(field.value, '🦊;中"文\n次行');
  assert.ok(f.edits.commit(field, '🦊;"new"\nrow'));
  assert.equal(f.text(), '\uFEFFid;id;z\r\n0001;"🦊;""new""\r\nrow";\r\n');
  assert.deepEqual(f.changes, ["stop", {
    start: source.indexOf('"'), end: source.lastIndexOf(";"), replacement: '"🦊;""new""\r\nrow"',
  }, "stop"]);
  const next = f.edits.adjacent(field, "Tab", false);
  assert.ok(f.edits.commit(next, "0012"));
  assert.ok(f.text().endsWith(';0012\r\n'));
});

test("empty, missing and already quoted cells round-trip without modifying neighboring columns", () => {
  const f = fixture('a,b,c\n1,\n2\n"003",x,y');
  const missing = f.begin(2, 2);
  assert.ok(f.edits.commit(missing, ""));
  assert.deepEqual(f.changes, []);
  assert.ok(f.edits.commit(missing, "new"));
  assert.equal(f.text(), 'a,b,c\n1,\n2,,new\n"003",x,y');
  assert.ok(f.edits.commit(f.begin(3, 0), "004"));
  assert.equal(f.text(), 'a,b,c\n1,\n2,,new\n"004",x,y');
  assert.ok(f.edits.commit(f.begin(1, 1), '"hi", there'));
  assert.ok(f.text().includes('1,"""hi"", there"\n'));

  const single = fixture("last", { hasHeaderRow: false });
  assert.ok(single.edits.commit(single.begin(0, 0), ""));
  assert.equal(single.text(), '""');
  assert.equal(single.begin(0, 0).value, "");
});

test("incomplete and malformed records, hidden columns and rows are never editing targets", () => {
  const capInFirst = fixture('a,"0123456789\n012345"', { maxChars: 7 });
  assert.equal(capInFirst.begin(0, 1), null);
  const malformed = fixture('a,b\nok,1\nbad,"unclosed', { delimiterMode: "," });
  assert.ok(malformed.begin(1, 1));
  assert.equal(malformed.begin(2, 1), null);
  const limited = fixture('a,b,c\n1,2,3\n4,5,6', { maxColumns: 2, maxDataRows: 1 });
  assert.equal(limited.begin(1, 2), null);
  assert.equal(limited.edits.adjacent(limited.begin(1, 1), "Tab", false), null);
  assert.equal(limited.edits.adjacent(limited.begin(1, 0), "Enter", false), null);
  assert.ok(limited.edits.commit(limited.begin(1, 1), "changed"));
  assert.equal(limited.text(), 'a,b,c\n1,changed,3\n4,5,6');
});

test("a stale or read-only source rejects edits before touching the undo history", () => {
  const f = fixture("id,x\n1,a");
  const field = f.begin(1, 1);
  f.externalEdit("id,x\n22,new");
  assert.equal(f.edits.commit(field, "old"), false);
  assert.equal(f.text(), "id,x\n22,new");
  assert.deepEqual(f.changes, []);
  assert.equal(f.begin(1, 1), null); // The stale view requests a refresh.
  const fresh = f.begin(1, 1);
  assert.equal(fresh.value, "new");
  f.lock();
  assert.equal(f.edits.commit(fresh, "ignored"), false);
  assert.equal(f.begin(0, 0), null);
});

test("double-click after undo and redo revalidates an identical visible record immediately", () => {
  const f = fixture("id,name\n1,Kat\n2,Lee");
  f.externalEdit("id,name\n1,Kat\n2,Lee");
  const field = f.begin(2, 1);
  assert.equal(field.value, "Lee");
  assert.ok(f.edits.commit(field, "003"));
  assert.equal(f.text(), "id,name\n1,Kat\n2,003");
});

test("streamed models require a range editing extension at open and commit", () => {
  const text = "item,value\nA,2";
  assert.equal(fixture(text, { streamed: true }).begin(1, 1), null);
  let allowed = false;
  const largeEdits = { request: () => allowed, allowed: () => allowed, decode: value => value };
  const f = fixture(text, { streamed: true, largeEdits });
  assert.equal(f.begin(1, 1), null);
  allowed = true;
  const cell = f.begin(1, 1);
  assert.equal(cell.value, "2");
  allowed = false;
  assert.equal(f.edits.commit(cell, "3"), false);
  assert.equal(f.edits.adjacent(cell, "Tab", true), null);
  assert.equal(f.text(), text);
  allowed = true;
  assert.equal(f.edits.commit(cell, "3"), true);
  assert.equal(f.text(), "item,value\nA,3");
});
