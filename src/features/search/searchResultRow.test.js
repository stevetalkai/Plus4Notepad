import assert from "node:assert/strict";
import test from "node:test";
import { buildSearchRow, exportSearchLines } from "./searchResultRow.js";

test("长行只预览，复制和提取按匹配顺序返回完整原文，文件变动后拒绝读取", () => {
  const lines = [1000, 1001, 2400].map(length => "INFO" + "x".repeat(length - 8) + "INFO");
  let version = 1;
  const model = {
    getVersionId: () => version, getLineCount: () => lines.length,
    getLineMaxColumn: n => lines[n - 1].length + 1, getLineContent: n => lines[n - 1],
  };
  const row = (line, column) => buildSearchRow(model, {
    startLineNumber: line, endLineNumber: line, startColumn: column, endColumn: column + 4,
  }, 0);
  assert.equal(row(1, 1).lineText, lines[0]);
  assert.equal(row(2, 1).previewColumnOffset, 0);
  const token = row(2, 1).sourceToken;
  assert.ok(token);
  assert.equal(row(3, 2397).sourceToken, token);
  assert.equal(exportSearchLines(model, token, [2]).text, lines[1]);
  assert.equal(exportSearchLines(model, token, [1, 2, 3, 3]).text, [...lines, lines[2]].join("\n"));
  assert.equal(exportSearchLines(model, token, Array(20000).fill(3)).tooLarge, true);
  assert.equal(exportSearchLines({ ...model }, token, [1]).text, undefined);
  version++;
  assert.equal(exportSearchLines(model, token, [2]).text, undefined);
});
