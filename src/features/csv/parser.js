export const CSVDelimiterMode = Object.freeze({
  auto: "auto",
  comma: ",",
  semicolon: ";",
  tab: "\t",
});

export const SUPPORTED_CSV_DELIMITERS = Object.freeze([",", ";", "\t"]);

export const CSV_PREVIEW_MAX_DATA_ROWS = 500;
export const CSV_PREVIEW_MAX_COLUMNS = 100;
export const CSV_PREVIEW_MAX_CHARS = 512 * 1024;

const CSV_DETECT_SAMPLE_CHARS = 64 * 1024;
const CSV_DETECT_MAX_RECORDS = 25;
const CSV_MAX_STORED_ISSUES = 20;

export function normalizeCSVDelimiterMode(mode) {
  if (mode === "," || mode === ";" || mode === "\t") {
    return mode;
  }
  return CSVDelimiterMode.auto;
}

export function detectCSVDelimiter(rawText, options = {}) {
  const text = typeof rawText === "string" ? rawText : "";
  const fileName = typeof options.fileName === "string" ? options.fileName.toLowerCase() : "";
  const fallback = fileName.endsWith(".tsv") ? "\t" : ",";
  if (!text) {
    return fallback;
  }

  const sample = text.length > CSV_DETECT_SAMPLE_CHARS
    ? text.slice(0, CSV_DETECT_SAMPLE_CHARS)
    : text;
  if (!sample.trim()) {
    return fallback;
  }

  const sampleTruncated = text.length > CSV_DETECT_SAMPLE_CHARS;
  const preferredOrder = fileName.endsWith(".tsv")
    ? ["\t", ",", ";"]
    : [",", "\t", ";"];

  const candidates = preferredOrder.map((delimiter, priorityIndex) => {
    const probe = scanCSVRecords(sample, {
      delimiter,
      maxStoredRecords: CSV_DETECT_MAX_RECORDS,
      maxColumns: CSV_PREVIEW_MAX_COLUMNS,
      sourceTruncated: sampleTruncated,
      countRemainingRecords: false,
    });
    const nonBlank = probe.records.filter(
      record => !(record.columnCount === 1 && record.cells[0] === "")
    );
    const widthCounts = new Map();
    let multiColRecords = 0;
    let delimiterCount = 0;
    for (const record of nonBlank) {
      if (record.columnCount > 1) {
        multiColRecords += 1;
        delimiterCount += record.columnCount - 1;
        widthCounts.set(
          record.columnCount,
          (widthCounts.get(record.columnCount) || 0) + 1
        );
      }
    }

    let modeWidth = 1;
    let consistentCount = 0;
    for (const [width, count] of widthCounts.entries()) {
      if (
        count > consistentCount
        || (count === consistentCount && width > modeWidth)
      ) {
        modeWidth = width;
        consistentCount = count;
      }
    }

    const nonBlankCount = nonBlank.length;
    const consistencyRatio = nonBlankCount > 0 ? consistentCount / nonBlankCount : 0;

    return {
      delimiter,
      priorityIndex,
      multiColRecords,
      delimiterCount,
      consistentCount,
      consistencyRatio,
      issueCount: probe.totalIssues,
    };
  }).filter(item => item.multiColRecords > 0);

  if (candidates.length === 0) {
    return fallback;
  }

  candidates.sort((left, right) => {
    const leftClean = left.issueCount === 0 ? 1 : 0;
    const rightClean = right.issueCount === 0 ? 1 : 0;
    if (leftClean !== rightClean) {
      return rightClean - leftClean;
    }
    if (left.consistentCount !== right.consistentCount) {
      return right.consistentCount - left.consistentCount;
    }
    if (left.consistencyRatio !== right.consistencyRatio) {
      return right.consistencyRatio - left.consistencyRatio;
    }
    if (left.issueCount !== right.issueCount) {
      return left.issueCount - right.issueCount;
    }
    if (left.delimiterCount !== right.delimiterCount) {
      return right.delimiterCount - left.delimiterCount;
    }
    return left.priorityIndex - right.priorityIndex;
  });

  return candidates[0].delimiter;
}

export function parseCSVText(rawText, options = {}) {
  const input = typeof rawText === "string" ? rawText : "";
  const delimiterMode = normalizeCSVDelimiterMode(options.delimiterMode);
  const maxDataRows = Number.isInteger(options.maxDataRows) && options.maxDataRows > 0
    ? options.maxDataRows
    : CSV_PREVIEW_MAX_DATA_ROWS;
  const maxColumns = Number.isInteger(options.maxColumns) && options.maxColumns > 0
    ? options.maxColumns
    : CSV_PREVIEW_MAX_COLUMNS;
  const maxChars = Number.isInteger(options.maxChars) && options.maxChars > 0
    ? options.maxChars
    : CSV_PREVIEW_MAX_CHARS;

  const callerTruncated = options.sourceTruncated === true;
  const slicedLocally = !callerTruncated && input.length > maxChars;
  const effectiveSourceTruncated = callerTruncated || slicedLocally;
  const text = slicedLocally ? input.slice(0, maxChars) : input;
  const totalSourceChars = Number.isInteger(options.totalSourceChars) && options.totalSourceChars >= text.length
    ? options.totalSourceChars
    : input.length;
  const totalSourceLines = Number.isInteger(options.totalSourceLines) && options.totalSourceLines >= 1
    ? options.totalSourceLines
    : countPhysicalLines(input);

  const detectedDelimiter = detectCSVDelimiter(text, { fileName: options.fileName });
  const delimiter = delimiterMode === CSVDelimiterMode.auto
    ? detectedDelimiter
    : delimiterMode;

  const maxStoredRecords = maxDataRows + 1;
  const scan = scanCSVRecords(text, {
    delimiter,
    maxStoredRecords,
    maxColumns,
    sourceTruncated: effectiveSourceTruncated,
    countRemainingRecords: !effectiveSourceTruncated,
    trackCellEnds: true,
  });

  return {
    delimiter,
    detectedDelimiter,
    delimiterMode,
    records: scan.records,
    totalRecords: effectiveSourceTruncated ? null : scan.totalRecords,
    maxColumns: scan.maxColumns,
    columnLimit: maxColumns,
    rowLimit: maxDataRows,
    charLimit: maxChars,
    scannedChars: text.length,
    totalSourceChars,
    totalSourceLines,
    truncatedByChars: effectiveSourceTruncated,
    truncatedByRows: scan.truncatedByRows,
    truncatedByColumns: scan.maxColumns > maxColumns,
    issues: scan.issues,
    totalIssues: scan.totalIssues,
  };
}

export function buildCSVTableView(parsed, options = {}) {
  if (!parsed) {
    return {
      isEmpty: true,
      hasHeaderRow: true,
      delimiter: ",",
      detectedDelimiter: ",",
      delimiterMode: CSVDelimiterMode.auto,
      headers: [],
      rows: [],
      shownRows: 0,
      totalRows: 0,
      shownColumns: 0,
      totalColumns: 0,
      truncation: {
        isTruncated: false,
        truncatedByRows: false,
        truncatedByChars: false,
        truncatedByColumns: false,
        maxKilobytes: Math.round(CSV_PREVIEW_MAX_CHARS / 1024),
        totalSourceLines: 0,
      },
      issues: [],
      totalIssues: 0,
    };
  }

  const hasHeaderRow = options.hasHeaderRow !== false;
  const maxDataRows = parsed.rowLimit || CSV_PREVIEW_MAX_DATA_ROWS;
  const shownColumns = Math.min(parsed.maxColumns, parsed.columnLimit || CSV_PREVIEW_MAX_COLUMNS);
  const totalColumns = parsed.maxColumns;

  if (parsed.records.length === 0 || shownColumns === 0) {
    return {
      isEmpty: true,
      hasHeaderRow,
      delimiter: parsed.delimiter,
      detectedDelimiter: parsed.detectedDelimiter,
      delimiterMode: parsed.delimiterMode,
      headers: [],
      rows: [],
      shownRows: 0,
      totalRows: 0,
      shownColumns: 0,
      totalColumns,
      truncation: {
        isTruncated: parsed.truncatedByChars,
        truncatedByRows: false,
        truncatedByChars: parsed.truncatedByChars,
        truncatedByColumns: false,
        maxKilobytes: Math.max(1, Math.round((parsed.charLimit || CSV_PREVIEW_MAX_CHARS) / 1024)),
        totalSourceLines: parsed.totalSourceLines,
      },
      issues: parsed.issues,
      totalIssues: parsed.totalIssues,
    };
  }

  let headers;
  let sourceDataRecords;
  let exceededRowLimitInBuffer = false;

  if (hasHeaderRow) {
    const headerRecord = parsed.records[0];
    headers = Array.from({ length: shownColumns }, (_, index) => {
      const cellText = index < headerRecord.cells.length ? String(headerRecord.cells[index]) : "";
      return {
        index,
        text: cellText,
        isGenerated: false,
        isEmpty: cellText.length === 0,
        editable: headerRecord.editable,
        sourceLine: headerRecord.startLine,
      };
    });
    const availableData = parsed.records.slice(1);
    exceededRowLimitInBuffer = availableData.length > maxDataRows;
    sourceDataRecords = availableData.slice(0, maxDataRows);
  } else {
    headers = Array.from({ length: shownColumns }, (_, index) => ({
      index,
      text: "",
      isGenerated: true,
      isEmpty: false,
      sourceLine: 1,
    }));
    exceededRowLimitInBuffer = parsed.records.length > maxDataRows;
    sourceDataRecords = parsed.records.slice(0, maxDataRows);
  }

  const rows = sourceDataRecords.map((record, rowIndex) => ({
    rowNumber: rowIndex + 1,
    recordIndex: rowIndex + (hasHeaderRow ? 1 : 0),
    editable: record.editable,
    sourceLine: record.startLine,
    endLine: record.endLine,
    startOffset: record.startOffset,
    cells: Array.from({ length: shownColumns }, (_, colIndex) => (
      colIndex < record.cells.length ? String(record.cells[colIndex]) : ""
    )),
  }));

  const totalRows = parsed.totalRecords === null
    ? null
    : (hasHeaderRow ? Math.max(0, parsed.totalRecords - 1) : parsed.totalRecords);
  const truncatedByRows = parsed.truncatedByRows || exceededRowLimitInBuffer;
  const truncatedByColumns = totalColumns > shownColumns;
  const truncatedByChars = parsed.truncatedByChars;

  return {
    isEmpty: false,
    hasHeaderRow,
    delimiter: parsed.delimiter,
    detectedDelimiter: parsed.detectedDelimiter,
    delimiterMode: parsed.delimiterMode,
    headers,
    rows,
    shownRows: rows.length,
    totalRows,
    shownColumns,
    totalColumns,
    truncation: {
      isTruncated: truncatedByRows || truncatedByChars || truncatedByColumns,
      truncatedByRows,
      truncatedByChars,
      truncatedByColumns,
      maxKilobytes: Math.max(1, Math.round((parsed.charLimit || CSV_PREVIEW_MAX_CHARS) / 1024)),
      totalSourceLines: parsed.totalSourceLines,
    },
    issues: parsed.issues,
    totalIssues: parsed.totalIssues,
  };
}

function scanCSVRecords(text, {
  delimiter,
  maxStoredRecords,
  maxColumns,
  sourceTruncated,
  countRemainingRecords,
  trackCellEnds = false,
}) {
  const length = text.length;
  if (length === 0) {
    return {
      records: [],
      totalRecords: 0,
      maxColumns: 0,
      truncatedByRows: false,
      issues: [],
      totalIssues: 0,
    };
  }

  const records = [];
  const issues = [];
  let totalIssues = 0;
  let maxDetectedColumns = 0;

  let index = 0;
  let line = 1;
  let column = 1;

  if (text.charCodeAt(0) === 0xFEFF) {
    index = 1;
    column = 2;
    if (length === 1) {
      return {
        records: [],
        totalRecords: 0,
        maxColumns: 0,
        truncatedByRows: false,
        issues: [],
        totalIssues: 0,
      };
    }
  }

  let cells = [];
  let cellEnds = [];
  let recordColumnCount = 0;
  let field = "";
  let atFieldStart = true;
  let hasPendingField = false;
  let inQuotes = false;
  let afterClosingQuote = false;
  let quoteOpen = null;
  let recordStartLine = line;
  let recordStartOffset = index;
  let recordIssueStartCount = 0;

  const recordIssue = (code, issueLine, issueColumn, offset) => {
    totalIssues += 1;
    if (issues.length < CSV_MAX_STORED_ISSUES) {
      issues.push({
        code,
        line: issueLine,
        column: issueColumn,
        offset,
        length: 1,
      });
    }
  };

  const pushCell = (endOffset) => {
    recordColumnCount += 1;
    if (cells.length < maxColumns) {
      cells.push(field);
      if (trackCellEnds) cellEnds.push(endOffset);
    }
    if (recordColumnCount > maxDetectedColumns) {
      maxDetectedColumns = recordColumnCount;
    }
  };

  const finishRecord = (endOffset, complete = true) => {
    pushCell(endOffset);
    records.push({
      cells,
      cellEnds,
      editable: complete && totalIssues === recordIssueStartCount,
      columnCount: recordColumnCount,
      startLine: recordStartLine,
      endLine: line,
      startOffset: recordStartOffset,
      endOffset,
    });
    cells = [];
    cellEnds = [];
    recordColumnCount = 0;
    field = "";
    atFieldStart = true;
    hasPendingField = false;
    inQuotes = false;
    afterClosingQuote = false;
    quoteOpen = null;
    recordIssueStartCount = totalIssues;
  };

  let stoppedForRowCap = false;

  while (index < length) {
    const ch = text[index];

    if (inQuotes) {
      if (ch === "\"") {
        const next = text[index + 1];
        if (next === "\"") {
          field += "\"";
          index += 2;
          column += 2;
          continue;
        }
        if (
          next === undefined
          || next === delimiter
          || next === "\n"
          || next === "\r"
        ) {
          inQuotes = false;
          afterClosingQuote = true;
          quoteOpen = null;
          index += 1;
          column += 1;
          continue;
        }
        recordIssue("unexpected_char_after_quote", line, column + 1, index + 1);
        inQuotes = false;
        afterClosingQuote = true;
        quoteOpen = null;
        index += 1;
        column += 1;
        continue;
      }

      if (ch === "\r") {
        const step = text[index + 1] === "\n" ? 2 : 1;
        field += "\n";
        index += step;
        line += 1;
        column = 1;
        continue;
      }

      if (ch === "\n") {
        field += "\n";
        index += 1;
        line += 1;
        column = 1;
        continue;
      }

      field += ch;
      index += 1;
      column += 1;
      continue;
    }

    if (ch === delimiter) {
      pushCell(index);
      field = "";
      atFieldStart = true;
      afterClosingQuote = false;
      hasPendingField = true;
      index += 1;
      column += 1;
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      const step = ch === "\r" && text[index + 1] === "\n" ? 2 : 1;
      finishRecord(index);
      index += step;
      line += 1;
      column = 1;
      recordStartLine = line;
      recordStartOffset = index;
      if (records.length >= maxStoredRecords && index < length) {
        stoppedForRowCap = true;
        break;
      }
      continue;
    }

    if (ch === "\"") {
      if (atFieldStart) {
        inQuotes = true;
        atFieldStart = false;
        hasPendingField = true;
        quoteOpen = { line, column, offset: index };
        index += 1;
        column += 1;
        continue;
      }
      if (!afterClosingQuote) {
        recordIssue("unescaped_quote", line, column, index);
      }
      field += "\"";
      atFieldStart = false;
      hasPendingField = true;
      index += 1;
      column += 1;
      continue;
    }

    field += ch;
    atFieldStart = false;
    hasPendingField = true;
    index += 1;
    column += 1;
  }

  if (!stoppedForRowCap) {
    const hasTrailingRecord = recordColumnCount > 0 || field.length > 0 || hasPendingField || inQuotes;
    if (hasTrailingRecord) {
      if (sourceTruncated && records.length > 0) {
        // The preview slice stopped mid-record at the byte/char cap; drop the incomplete tail record
        // and any syntax issues belonging only to that cut-off tail.
        while (issues.length > 0 && issues[issues.length - 1].offset >= recordStartOffset) {
          issues.pop();
        }
        totalIssues = recordIssueStartCount;
      } else {
        if (inQuotes && quoteOpen && !sourceTruncated) {
          recordIssue("unclosed_quote", quoteOpen.line, quoteOpen.column, quoteOpen.offset);
        }
        finishRecord(length, !sourceTruncated);
      }
    }
  }

  // Treat a file containing only a single empty newline ("\n" or "\r\n") as empty.
  if (
    records.length === 1
    && !stoppedForRowCap
    && !sourceTruncated
    && records[0].columnCount === 1
    && records[0].cells[0] === ""
    && records[0].startOffset === records[0].endOffset
    && totalIssues === 0
  ) {
    return {
      records: [],
      totalRecords: 0,
      maxColumns: 0,
      truncatedByRows: false,
      issues: [],
      totalIssues: 0,
    };
  }

  let totalRecords = records.length;
  let truncatedByRows = stoppedForRowCap;

  if (stoppedForRowCap && countRemainingRecords) {
    const extraRecords = countRemainingCSVRecords(text, index, delimiter);
    totalRecords += extraRecords;
    truncatedByRows = extraRecords > 0;
  }

  return {
    records,
    totalRecords,
    maxColumns: maxDetectedColumns,
    truncatedByRows,
    issues,
    totalIssues,
  };
}

function countRemainingCSVRecords(text, startIndex, delimiter) {
  const length = text.length;
  let index = startIndex;
  let count = 0;
  let inQuotes = false;
  let atFieldStart = true;
  let hasContentInRecord = false;

  while (index < length) {
    const ch = text[index];
    if (inQuotes) {
      if (ch === "\"") {
        if (text[index + 1] === "\"") {
          index += 2;
          continue;
        }
        inQuotes = false;
        index += 1;
        continue;
      }
      index += 1;
      continue;
    }

    if (ch === delimiter) {
      atFieldStart = true;
      hasContentInRecord = true;
      index += 1;
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      const step = ch === "\r" && text[index + 1] === "\n" ? 2 : 1;
      count += 1;
      atFieldStart = true;
      hasContentInRecord = false;
      index += step;
      continue;
    }

    if (ch === "\"" && atFieldStart) {
      inQuotes = true;
      atFieldStart = false;
      hasContentInRecord = true;
      index += 1;
      continue;
    }

    atFieldStart = false;
    hasContentInRecord = true;
    index += 1;
  }

  if (hasContentInRecord || inQuotes) {
    count += 1;
  }
  return count;
}

function countPhysicalLines(text) {
  if (!text) {
    return 0;
  }
  let count = 1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "\r") {
      count += 1;
      if (text[i + 1] === "\n") {
        i += 1;
      }
    } else if (ch === "\n") {
      count += 1;
    }
  }
  return count;
}
