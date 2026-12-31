

import { originalBlockReader } from "../editor/streamed/blockRegistry.js";

// The native streamed document has no text of its own. Reading the active
// Monaco buffer also includes unsaved changes and respects normalized EOLs.
export const CSV_CHUNK_SIZE = 512 * 1024;

export function rangeSource(model, length) {
  const version = model.getVersionId();
  return {
    length,
    streamed: Boolean(model.streamed),
    readBlock: originalBlockReader(model, version, length),
    current: () => !model.isDisposed?.() && model.getVersionId() === version,
    read(start, end) {
      const a = model.getPositionAt(start);
      const b = model.getPositionAt(end);
      return model.getValueInRange({
        startLineNumber: a.lineNumber, startColumn: a.column,
        endLineNumber: b.lineNumber, endColumn: b.column,
      });
    },
  };
}

export function readChunk(source, offset, limit = source.length) {
  const end = Math.min(limit, offset + CSV_CHUNK_SIZE);
  const text = typeof source === "string" ? source.slice(offset, end) : source.read(offset, end);
  // A boundary inside CRLF or a surrogate pair can be adjusted by Monaco.
  // Advance by the number of UTF-16 code units actually returned.
  if (!text.length && offset < limit) throw new Error("CSV range made no progress");
  return text;
}
