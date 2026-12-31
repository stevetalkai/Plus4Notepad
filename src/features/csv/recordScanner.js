const CSV_MAX_STORED_ISSUES = 20;

export function scanCSVRecords(text, options) {
  return createCSVScanner(options)(text, true);
}

// Carry CSV syntax across text ranges. All positions reported to the editor
// are absolute UTF-16 offsets, including diagnostics inside multiline fields.
export function createCSVScanner({
  delimiter,
  maxStoredRecords,
  maxColumns,
  sourceTruncated,
  countRemainingRecords,
  trackCellEnds = false,
  // Indexing visits boundaries without allocating a string or array per field.
  onBoundary,
  // Optional projection for aggregate scans. Other fields stay allocation-free.
  projection,
  startOffset = 0,
  startLine = 1,
  sourceOffset = 0,
  fieldLimit = Infinity,
}) {
  let base = sourceOffset;
  let pending = "";
  const records = [];
  const issues = [];
  let totalIssues = 0;
  let maxDetectedColumns = 0;

  let line = startLine;
  let column = 1;
  let visited = 0;
  let cells = [];
  let cellEnds = [];
  let recordColumnCount = 0;
  const selected = index => projection
    ? projection.columns.has(index)
    : !onBoundary && index < maxColumns;
  const firstSelected = selected(0);
  let capture = firstSelected;
  let field = "";
  let atFieldStart = true;
  let hasPendingField = false;
  let inQuotes = false;
  let afterClosingQuote = false;
  let quoteOpen = null;
  let recordStartLine = line;
  let recordStartOffset = base + startOffset;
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
    if (projection && capture) projection.cell(recordColumnCount, field);
    recordColumnCount += 1;
    if (projection || !onBoundary) capture = selected(recordColumnCount);
    if (!onBoundary && cells.length < maxColumns) {
      if (field.length > fieldLimit) {
        // A supplementary character (such as an emoji) takes two UTF-16 units.
        const last = field.charCodeAt(fieldLimit - 1);
        const end = last >= 0xd800 && last <= 0xdbff ? fieldLimit - 1 : fieldLimit;
        cells.push(field.slice(0, end) + "…");
      } else {
        cells.push(field);
      }
      if (trackCellEnds) cellEnds.push(endOffset);
    }
    if (recordColumnCount > maxDetectedColumns) {
      maxDetectedColumns = recordColumnCount;
    }
  };

  const finishRecord = (endOffset, complete = true) => {
    pushCell(endOffset);
    if (onBoundary) {
      onBoundary(visited++, recordStartOffset, recordStartLine);
    } else {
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
    }
    recordColumnCount = 0;
    capture = firstSelected;
    field = "";
    atFieldStart = true;
    hasPendingField = false;
    inQuotes = false;
    afterClosingQuote = false;
    quoteOpen = null;
    recordIssueStartCount = totalIssues;
  };

  return function accept(chunk, final) {
    const text = pending ? pending + chunk : chunk;
    pending = "";
    const length = text.length;
    let index = base === sourceOffset ? startOffset : 0;
    if (!base && !index && text.charCodeAt(0) === 0xFEFF) {
      index = 1;
      column = 2;
      recordStartOffset = 1;
    }
    let stoppedForRowCap = false;

    while (index < length) {
      const ch = text[index];
      // Only CR and quotes inside a quoted field need a lookahead.
      if (!final && index + 1 === length && (ch === "\r" || (inQuotes && ch === '"'))) {
        pending = ch;
        break;
      }

      if (inQuotes) {
        if (ch === "\"") {
          const next = text[index + 1];
          if (next === "\"") {
            if (capture && field.length <= fieldLimit) field += "\"";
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
          recordIssue("unexpected_char_after_quote", line, column + 1, base + index + 1);
          inQuotes = false;
          afterClosingQuote = true;
          quoteOpen = null;
          index += 1;
          column += 1;
          continue;
        }

        if (ch === "\r") {
          const step = text[index + 1] === "\n" ? 2 : 1;
          if (capture && field.length <= fieldLimit) field += "\n";
          index += step;
          line += 1;
          column = 1;
          continue;
        }

        if (ch === "\n") {
          if (capture && field.length <= fieldLimit) field += "\n";
          index += 1;
          line += 1;
          column = 1;
          continue;
        }

        if (capture && field.length <= fieldLimit) field += ch;
        index += 1;
        column += 1;
        continue;
      }

      if (ch === delimiter) {
        pushCell(base + index);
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
        finishRecord(base + index);
        index += step;
        line += 1;
        column = 1;
        recordStartLine = line;
        recordStartOffset = base + index;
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
          quoteOpen = { line, column, offset: base + index };
          index += 1;
          column += 1;
          continue;
        }
        if (!afterClosingQuote) {
          recordIssue("unescaped_quote", line, column, base + index);
        }
        if (capture && field.length <= fieldLimit) field += "\"";
        atFieldStart = false;
        hasPendingField = true;
        index += 1;
        column += 1;
        continue;
      }

      if (capture && field.length <= fieldLimit) field += ch;
      atFieldStart = false;
      hasPendingField = true;
      index += 1;
      column += 1;
    }

    if (!final && !stoppedForRowCap) {
      base += index;
      return null;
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
          finishRecord(base + length, !sourceTruncated);
        }
      }
    }

    // Treat a file containing only a single empty newline ("\n" or "\r\n") as empty.
    if (
      !sourceOffset && !startOffset
      && records.length === 1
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

    let totalRecords = onBoundary ? visited : records.length;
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
