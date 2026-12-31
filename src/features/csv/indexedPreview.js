import { CSV_PREVIEW_MAX_COLUMNS } from "./parser.js";
import { createCSVScanner } from "./recordScanner.js";
import { createIndexBuilder, PAGE } from "./indexBuilder.js";
import { readChunk } from "./modelRanges.js";

const CACHE_PAGES = 5;

export function buildCSVIndex(text, delimiter) {
  return createIndexBuilder(delimiter)(text, true);
}

function loadPage(source, delimiter, anchors, page) {
  const start = page ? anchors[page * 2] : 0;
  const end = anchors[page * 2 + 2] ?? source.length;
  const scan = createCSVScanner({
    delimiter, sourceOffset: start, startLine: anchors[page * 2 + 1],
    maxStoredRecords: PAGE, maxColumns: CSV_PREVIEW_MAX_COLUMNS,
    // Only the cached pages need cell offsets. Read a shortened field in full on edit.
    trackCellEnds: true,
    fieldLimit: source.streamed ? 16384 : Infinity,
  });
  let offset = start;
  while (offset < end) {
    const part = readChunk(source, offset, end);
    offset += part.length;
    const result = scan(part, offset === end);
    if (result) return result.records;
  }
  return [];
}

export function indexedCSV(text, sample, index) {
  const { delimiter, detectedDelimiter, delimiterMode, totalSourceLines } = sample;
  const pages = new Map();
  // Pin the header while the index and the model still refer to the same
  // version. React may render after an edit, or enable headers while scrolled.
  const firstPage = index.totalRecords ? loadPage(text, delimiter, index.anchors, 0) : [];
  function recordAt(n) {
    if (!Number.isInteger(n) || n < 0 || n >= index.totalRecords) return undefined;
    const page = Math.floor(n / PAGE);
    if (page === 0) return firstPage[n];
    let records = pages.get(page);
    if (!records) {
      if (text.current?.() === false) return undefined;
      records = loadPage(text, delimiter, index.anchors, page);
      if (pages.size === CACHE_PAGES - 1) pages.delete(pages.keys().next().value);
      pages.set(page, records);
    }
    return records[n % PAGE];
  }
  return {
    ...index, recordAt, streamed: Boolean(text.streamed), records: [], delimiter, detectedDelimiter, delimiterMode,
    totalSourceLines, totalSourceChars: text.length,
    columnLimit: CSV_PREVIEW_MAX_COLUMNS, rowLimit: index.totalRecords,
    truncatedByChars: false, truncatedByRows: false,
    truncatedByColumns: index.maxColumns > CSV_PREVIEW_MAX_COLUMNS,
  };
}

// A confirmed cell edit escapes separators and newlines. Only anchors after
// that record move. Never mutate the source of an in-flight edit or undo.
export function updateCSVIndex(old, text, record, lineDelta, editOffset = old.recordAt(record)?.startOffset) {
  const anchors = old.anchors.slice();
  const charDelta = text.length - old.totalSourceChars;
  for (let i = (Math.floor(record / PAGE) + 1) * 2; i < anchors.length; i += 2) {
    anchors[i] += charDelta;
    anchors[i + 1] += lineDelta;
  }
  return indexedCSV(text, { ...old, totalSourceLines: old.totalSourceLines + lineDelta }, {
    anchors, totalRecords: old.totalRecords, maxColumns: old.maxColumns,
    issues: old.issues.map(issue => issue.offset < editOffset ? issue : {
      ...issue, line: issue.line + lineDelta, offset: issue.offset + charDelta,
    }),
    totalIssues: old.totalIssues,
  });
}
