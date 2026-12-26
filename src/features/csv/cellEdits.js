import { CSVDelimiterMode, SUPPORTED_CSV_DELIMITERS } from "./parser.js";

function sameTable(left, right) {
  return left && right && left.model === right.model && left.documentKey === right.documentKey
    && left.parsed.delimiter === right.parsed.delimiter
    && left.parsed.delimiterMode === right.parsed.delimiterMode && left.hasHeaderRow === right.hasHeaderRow;
}

function sameRow(displayed, current, row) {
  if (!sameTable(displayed, current)) return false;
  const before = displayed.parsed.records[row];
  const after = current.parsed.records[row];
  return before?.editable && after?.editable && before.startOffset === after.startOffset
    && before.endOffset === after.endOffset && before.columnCount === after.columnCount
    && before.cellEnds.every((end, i) => end === after.cellEnds[i] && before.cells[i] === after.cells[i]);
}

function visibleSize(source) {
  const { parsed, hasHeaderRow } = source;
  return {
    rows: Math.min(parsed.records.length, parsed.rowLimit + Number(hasHeaderRow)),
    columns: Math.min(parsed.maxColumns, parsed.columnLimit),
  };
}

function cellAt(source, row, column) {
  const { rows, columns } = visibleSize(source);
  if (!Number.isInteger(row) || !Number.isInteger(column) || row < 0 || row >= rows || column < 0 || column >= columns) return null;
  const record = source.parsed.records[row];
  if (!record.editable) return null;

  // Short records are padded for display. Materialize only the separators needed
  // to reach the requested column, and only if the user actually enters a value.
  const missing = Math.max(0, column + 1 - record.columnCount);
  const fieldStart = column === 0 ? record.startOffset : record.cellEnds[column - 1] + 1;
  const start = missing ? record.endOffset : fieldStart;
  const end = missing ? record.endOffset : record.cellEnds[column];
  const from = source.model.getPositionAt(start);
  const to = source.model.getPositionAt(end);
  const range = {
    startLineNumber: from.lineNumber, startColumn: from.column,
    endLineNumber: to.lineNumber, endColumn: to.column,
  };
  return {
    source, row, column, range, missing, value: record.cells[column] ?? "",
    wasQuoted: source.model.getValueInRange(range).startsWith('"'),
    onlyField: record.columnCount === 1 && column === 0,
  };
}

function replacementFor(cell, value) {
  const { parsed, model } = cell.source;
  const delimiters = parsed.delimiterMode === CSVDelimiterMode.auto ? SUPPORTED_CSV_DELIMITERS : [parsed.delimiter];
  const quote = cell.wasQuoted || (cell.onlyField && value === "")
    || /["\r\n]/u.test(value) || delimiters.some(delimiter => value.includes(delimiter));
  const text = value.replace(/\r\n|[\r\n]/gu, model.getEOL());
  const field = quote ? '"' + text.replaceAll('"', '""') + '"' : text;
  return parsed.delimiter.repeat(cell.missing) + field;
}

// Owns no document text. The visible field holds its draft and Monaco owns every
// confirmed edit, including undo, dirty state and the normal native save path.
export function createCSVCellEdits({ currentPreview, currentEditor, refresh }) {
  let input = null;

  function writableSource() {
    const source = currentPreview();
    const editor = currentEditor();
    if (!source?.model || editor?.getModel() !== source.model || source.model.isDisposed()
      || source.model.getVersionId() !== source.version || editor.getRawOptions().readOnly) return null;
    return source;
  }

  function handleHistory(command) {
    if ((command !== "undo" && command !== "redo") || !input?.canUndoDocument()) return false;
    const editor = currentEditor();
    if (input.cell.source.model !== editor?.getModel()) return false;
    input.finish();
    editor.focus();
    editor.trigger("csv-cell", command, null);
    return true;
  }

  return {
    begin(displayed, row, column) {
      let source = writableSource();
      if (!sameTable(displayed, source) || displayed.version !== source.version) {
        refresh();
        source = writableSource();
        // Undo/redo and edits elsewhere can arrive before the delayed repaint.
        // Accept the double-click only if the visible record still matches the latest text.
        if (!sameRow(displayed, source, row)) return null;
      }
      const cell = cellAt(source, row, column);
      if (cell) currentEditor().focus(); // Route File > Save and Edit > Undo to the primary document.
      return cell;
    },

    commit(cell, value) {
      if (value === cell.value) return true;
      const latest = writableSource();
      if (!sameTable(cell.source, latest) || cell.source.version !== latest.version) return false;
      const editor = currentEditor();
      editor.pushUndoStop();
      const applied = editor.executeEdits("csv-cell", [{ range: cell.range, text: replacementFor(cell, value) }]);
      editor.pushUndoStop();
      if (applied) refresh(); // Tab can start the next field before the debounced preview runs.
      return applied;
    },

    adjacent(cell, key, backwards) {
      const source = writableSource();
      if (!source || source.model !== cell.source.model || source.parsed.delimiter !== cell.source.parsed.delimiter
        || source.hasHeaderRow !== cell.source.hasHeaderRow) return null;
      const { columns } = visibleSize(source);
      const step = backwards ? -1 : 1;
      if (key === "Enter") return cellAt(source, cell.row + step, cell.column);
      const index = cell.row * columns + cell.column + step;
      return cellAt(source, Math.floor(index / columns), index % columns);
    },

    attach(field) {
      input = field;
      return () => { if (input === field) input = null; };
    },

    finishPending(documentID) {
      if (!input || (documentID && input.cell.source.documentKey !== documentID)) return true;
      return input.finish();
    },

    handleHistory,
  };
}
