import { extractCSVModelSnapshot } from "./previewData.js";
import { startIndex } from "./indexTask.js";
import { rangeSource } from "./modelRanges.js";
import { indexedCSV, updateCSVIndex } from "./indexedPreview.js";
import { CSV_PREVIEW_MAX_DATA_ROWS, parseCSVText } from "./parser.js";

export function createCSVPreviewLoader(publish) {
  let task = null;
  let current = null;

  function cancel() {
    task?.stop();
    task = null;
  }

  function clear() {
    cancel();
    current = null;
  }

  function load(model, documentKey, fileName, options, editedCell) {
    const { hasHeaderRow, delimiterMode } = options;
    const version = model?.getVersionId?.();
    const same = item => item && item.model === model && item.version === version
      && item.documentKey === documentKey && item.delimiterMode === delimiterMode
      && item.hasHeaderRow === hasHeaderRow && item.fileName === fileName;
    if (same(task)) return;
    cancel();
    if (same(current)) return;
    const snapshot = extractCSVModelSnapshot(model, 64 * 1024 + 1);
    if (!snapshot) {
      clear();
      publish(null);
      return;
    }

    const request = { model, version, documentKey, hasHeaderRow, delimiterMode, fileName };
    function ready(parsed) {
      current = { ...request, parsed, status: "ready" };
      publish(current);
    }

    // Keep small documents synchronous. The bounded input is a detection
    // sample only. A partial sample is never shown as the whole table.
    const sample = parseCSVText(snapshot.text, {
      fileName, delimiterMode,
      maxDataRows: snapshot.sourceTruncated ? 32 : CSV_PREVIEW_MAX_DATA_ROWS,
      sourceTruncated: snapshot.sourceTruncated,
      totalSourceChars: snapshot.totalSourceChars,
      totalSourceLines: snapshot.totalSourceLines,
    });
    if (!sample.truncatedByChars && !sample.truncatedByRows
      && sample.records.length <= CSV_PREVIEW_MAX_DATA_ROWS) {
      ready({ ...sample, streamed: snapshot.streamed });
      return;
    }

    const text = snapshot.sourceTruncated || snapshot.streamed
      ? rangeSource(model, snapshot.totalSourceChars) : snapshot.text;
    const old = current?.parsed;
    if (editedCell && editedCell.source === current && old?.recordAt
      && current.version + 1 === version && current.model === model
      && current.documentKey === documentKey && old.delimiter === sample.delimiter
      && old.delimiterMode === delimiterMode && current.hasHeaderRow === hasHeaderRow) {
      const delta = snapshot.totalSourceLines - old.totalSourceLines;
      ready(updateCSVIndex(old, text, editedCell.row, delta, editedCell.recordStart));
      return;
    }
    // An edit in the text pane, a document switch or a delimiter change
    // invalidates every outstanding result, including a queued worker message.
    task = request;
    request.stop = startIndex(text, sample.delimiter, index => {
      if (task !== request) return;
      task = null;
      if (model.isDisposed?.() || model.getVersionId() !== version) return;
      ready(indexedCSV(text, sample, index));
    });
  }

  return { clear, load };
}
