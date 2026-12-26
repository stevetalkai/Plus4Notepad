// 普通和大文件的结果列表只显示命中附近的预览，保留完整跳转坐标。
export const RESULT_ROWS = 20_000;
const ROW_PREVIEW_MAX_LENGTH = 1000;
const ROW_PREVIEW_CONTEXT_BEFORE = 200;

export const buildSearchRow = (model, range, index) => {
  const lineNumber = range.startLineNumber;
  const line = model.getLineContent(lineNumber) || "";
  const startColumn = Math.max(1, range.startColumn);
  let endColumn = range.endLineNumber === lineNumber ? range.endColumn : line.length + 1;
  if (endColumn <= startColumn) endColumn = startColumn + 1;
  const row = { id: `${lineNumber}:${startColumn}-${endColumn}:${index}`, lineNumber, startColumn, endColumn, lineText: line };
  if (line.length > ROW_PREVIEW_MAX_LENGTH) {
    // 超长行只截命中附近一段，前面补「…」；previewColumnOffset 让 Swift 仍能高亮命中位置。
    const windowStart = Math.max(0, startColumn - 1 - ROW_PREVIEW_CONTEXT_BEFORE);
    const windowEnd = Math.min(line.length, windowStart + ROW_PREVIEW_MAX_LENGTH);
    const prefix = windowStart > 0 ? "…" : "";
    row.lineText = prefix + line.slice(windowStart, windowEnd) + (windowEnd < line.length ? "…" : "");
    row.sourceToken = sourceToken(model);
    row.previewColumnOffset = windowStart - prefix.length;
  }
  return row;
};

const sourceIDs = new WeakMap();
let nextSourceID = 0;
function sourceToken(model) {
  if (!sourceIDs.has(model)) sourceIDs.set(model, ++nextSourceID);
  return sourceIDs.get(model) + ":" + model.getVersionId?.();
}

// 同一行可能命中数万次。先按完整行计算输出大小，避免重复拼接耗尽内存。
export function exportSearchLines(model, token, lines) {
  if (!model || model.isDisposed?.() || token !== sourceToken(model) ||
      !Array.isArray(lines) || !lines.length || lines.length > RESULT_ROWS) return {};
  const count = model.getLineCount();
  let size = lines.length - 1;
  for (const line of lines) {
    if (!Number.isSafeInteger(line) || line < 1 || line > count) return {};
    size += model.getLineMaxColumn(line) - 1;
    if (size > 32 * 1024 * 1024) return { tooLarge: true };
  }
  const contents = new Map();
  return { text: lines.map(line => {
    if (!contents.has(line)) contents.set(line, model.getLineContent(line));
    return contents.get(line);
  }).join("\n") };
}
