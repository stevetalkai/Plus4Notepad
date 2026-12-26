import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCSVTableView,
  CSV_PREVIEW_MAX_CHARS,
  CSV_PREVIEW_MAX_COLUMNS,
  CSV_PREVIEW_MAX_DATA_ROWS,
  CSVDelimiterMode,
  detectCSVDelimiter,
  parseCSVText,
} from "./parser.js";

test("auto-detects comma, semicolon, and tab delimiters and allows manual override", () => {
  const commaCSV = "社員番号,氏名,部署\r\n00123,山田太郎,営業部\r\n00124,佐藤花子,開発部\r\n";
  const semicolonCSV = "社員番号;氏名;部署\n00123;山田太郎;営業部\n00124;佐藤花子;開発部\n";
  const tabCSV = "社員番号\t氏名\t部署\n00123\t山田太郎\t営業部\n";
  const quotedSemicolonsInCommaCSV = "id,name,notes\n00123,\"山田;太郎\",\"A;B;C\"\n00124,佐藤花子,\"D;E\"\n";

  assert.equal(detectCSVDelimiter(commaCSV), ",");
  assert.equal(detectCSVDelimiter(semicolonCSV), ";");
  assert.equal(detectCSVDelimiter(tabCSV), "\t");
  assert.equal(detectCSVDelimiter(quotedSemicolonsInCommaCSV), ",");
  assert.equal(detectCSVDelimiter("single_column\nvalue", { fileName: "items.tsv" }), "\t");

  const manualCommaOnSemicolon = parseCSVText(semicolonCSV, {
    delimiterMode: CSVDelimiterMode.comma,
  });
  assert.equal(manualCommaOnSemicolon.delimiter, ",");
  assert.equal(manualCommaOnSemicolon.detectedDelimiter, ";");
  assert.equal(manualCommaOnSemicolon.maxColumns, 1);
});

test("preserves leading zeros, quoted delimiters, multiline cells, paired quotes, and trailing empty columns", () => {
  const raw = [
    "\uFEFF社員番号,氏名,住所,メモ,",
    "00123,\"山田, 太郎\",\"東京都千代田区\r\n丸の内1-1\",\"担当者 \"\"A\"\"\",",
    "00007,佐藤花子,,\"080-0000-0000\",",
    "",
  ].join("\r\n");

  const parsed = parseCSVText(raw);
  assert.equal(parsed.issues.length, 0);
  assert.equal(parsed.records.length, 3);
  assert.equal(parsed.maxColumns, 5);

  const withHeader = buildCSVTableView(parsed, { hasHeaderRow: true });
  assert.equal(withHeader.shownColumns, 5);
  assert.equal(withHeader.shownRows, 2);
  assert.deepEqual(
    withHeader.headers.map(h => h.text),
    ["社員番号", "氏名", "住所", "メモ", ""]
  );
  assert.equal(withHeader.headers[4].isEmpty, true);
  assert.deepEqual(
    withHeader.rows[0].cells,
    ["00123", "山田, 太郎", "東京都千代田区\n丸の内1-1", "担当者 \"A\"", ""]
  );
  assert.deepEqual(
    withHeader.rows[1].cells,
    ["00007", "佐藤花子", "", "080-0000-0000", ""]
  );

  const withoutHeader = buildCSVTableView(parsed, { hasHeaderRow: false });
  assert.equal(withoutHeader.shownRows, 3);
  assert.equal(withoutHeader.headers[0].isGenerated, true);
  assert.equal(withoutHeader.rows[0].cells[0], "社員番号");
  assert.equal(withoutHeader.rows[1].cells[0], "00123");
});

test("preserves trailing empty column even without a trailing newline", () => {
  const parsed = parseCSVText("a,b,\n001,val,");
  const view = buildCSVTableView(parsed, { hasHeaderRow: true });

  assert.equal(view.shownColumns, 3);
  assert.equal(view.shownRows, 1);
  assert.deepEqual(view.rows[0].cells, ["001", "val", ""]);
});

test("reports malformed quote issues with exact line and column while keeping parsed rows available", () => {
  const unclosed = parseCSVText("id,name\n00123,\"山田太郎\n00124,佐藤花子");
  assert.equal(unclosed.issues.length, 1);
  assert.equal(unclosed.issues[0].code, "unclosed_quote");
  assert.equal(unclosed.issues[0].line, 2);
  assert.equal(unclosed.issues[0].column, 7);

  const strayAfterQuote = parseCSVText("id,name\n00123,\"山田\"太郎\n");
  assert.equal(strayAfterQuote.issues[0].code, "unexpected_char_after_quote");
  assert.equal(strayAfterQuote.issues[0].line, 2);
  assert.equal(strayAfterQuote.issues[0].column, 11);

  const unescapedInField = parseCSVText("id,name\n00123,山田\"太郎\n");
  assert.equal(unescapedInField.issues[0].code, "unescaped_quote");
  assert.equal(unescapedInField.issues[0].line, 2);
  assert.equal(unescapedInField.issues[0].column, 9);
});

test("limits row, column, and character preview scope and reports exact counts without false tail quote errors", () => {
  const manyRows = ["id,code"];
  for (let i = 1; i <= 620; i += 1) {
    manyRows.push(`${String(i).padStart(5, "0")},ITEM-${i}`);
  }
  const parsedRows = parseCSVText(manyRows.join("\n"));
  const rowView = buildCSVTableView(parsedRows, { hasHeaderRow: true });
  assert.equal(rowView.shownRows, CSV_PREVIEW_MAX_DATA_ROWS);
  assert.equal(rowView.totalRows, 620);
  assert.equal(rowView.truncation.isTruncated, true);
  assert.equal(rowView.truncation.truncatedByRows, true);
  assert.equal(rowView.rows[0].cells[0], "00001");
  assert.equal(rowView.rows[CSV_PREVIEW_MAX_DATA_ROWS - 1].cells[0], "00500");

  const wideHeader = Array.from({ length: 125 }, (_, i) => `c${i + 1}`).join(",");
  const wideRow = Array.from({ length: 125 }, (_, i) => `v${i + 1}`).join(",");
  const parsedWide = parseCSVText(`${wideHeader}\n${wideRow}\n`);
  const wideView = buildCSVTableView(parsedWide, { hasHeaderRow: true });
  assert.equal(wideView.shownColumns, CSV_PREVIEW_MAX_COLUMNS);
  assert.equal(wideView.totalColumns, 125);
  assert.equal(wideView.truncation.truncatedByColumns, true);

  // Simulate a 512 KB slice cutting mid-quote on the final record
  const cutSlice = "id,name\n00123,\"山田太郎\"\n00124,\"切れた途中";
  const parsedSlice = parseCSVText(cutSlice, {
    sourceTruncated: true,
    totalSourceChars: CSV_PREVIEW_MAX_CHARS + 50000,
    totalSourceLines: 9000,
  });
  const sliceView = buildCSVTableView(parsedSlice, { hasHeaderRow: true });
  assert.equal(sliceView.issues.length, 0);
  assert.equal(sliceView.shownRows, 1);
  assert.deepEqual(sliceView.rows[0].cells, ["00123", "山田太郎"]);
  assert.equal(sliceView.truncation.isTruncated, true);
  assert.equal(sliceView.truncation.truncatedByChars, true);
  assert.equal(sliceView.truncation.totalSourceLines, 9000);
});
