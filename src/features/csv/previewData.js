import { CSV_PREVIEW_MAX_CHARS } from "./parser.js";

export const CSV_PREVIEW_PARSE_DELAY_MS = 180;

export function extractCSVModelSnapshot(model, maxChars = CSV_PREVIEW_MAX_CHARS) {
  if (!model || model.isDisposed?.() || model.streamed) {
    return null;
  }

  const totalChars = model.getValueLength?.() ?? model.getValue().length;
  const totalLines = typeof model.getLineCount === "function"
    ? model.getLineCount()
    : 1;

  if (
    totalChars > maxChars
    && typeof model.getPositionAt === "function"
    && typeof model.getValueInRange === "function"
  ) {
    const endPosition = model.getPositionAt(maxChars);
    const text = model.getValueInRange({
      startLineNumber: 1,
      startColumn: 1,
      endLineNumber: endPosition.lineNumber,
      endColumn: endPosition.column,
    });
    return {
      text,
      sourceTruncated: true,
      totalSourceChars: totalChars,
      totalSourceLines: totalLines,
    };
  }

  const fullText = model.getValue?.() ?? "";
  if (fullText.length > maxChars) {
    return {
      text: fullText.slice(0, maxChars),
      sourceTruncated: true,
      totalSourceChars: fullText.length,
      totalSourceLines: totalLines,
    };
  }

  return {
    text: fullText,
    sourceTruncated: false,
    totalSourceChars: fullText.length,
    totalSourceLines: totalLines,
  };
}

export function createCSVPreviewScheduler({
  delayMs = CSV_PREVIEW_PARSE_DELAY_MS,
  setTimer = globalThis.setTimeout?.bind(globalThis) || setTimeout,
  clearTimer = globalThis.clearTimeout?.bind(globalThis) || clearTimeout,
  onRun,
}) {
  let enabled = false;
  let timerId = null;
  let requestId = 0;

  const cancelPending = () => {
    requestId += 1;
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
  };

  return {
    setEnabled(nextEnabled) {
      enabled = Boolean(nextEnabled);
      if (!enabled) {
        cancelPending();
      }
    },
    isEnabled() {
      return enabled;
    },
    schedule() {
      if (!enabled) {
        return false;
      }
      const currentRequest = ++requestId;
      if (timerId !== null) {
        clearTimer(timerId);
      }
      timerId = setTimer(() => {
        timerId = null;
        if (!enabled || currentRequest !== requestId) {
          return;
        }
        onRun?.(currentRequest);
      }, delayMs);
      return true;
    },
    runNow() {
      if (!enabled) {
        return false;
      }
      cancelPending();
      const currentRequest = requestId;
      onRun?.(currentRequest);
      return true;
    },
    dispose() {
      enabled = false;
      cancelPending();
    },
  };
}
