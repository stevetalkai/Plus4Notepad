// 预览只展示第一段已解码的开头，绝不作为可搜索、可保存的文档模型。
const PROGRESS_INTERVAL_MS = 100;
const MAX_LINES = 120;
const MAX_CHARS = 32 * 1024;

export function firstStreamedLines(text) {
  let end = Math.min(text.length, MAX_CHARS);
  if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
  return text.slice(0, end).split(/\r\n|\r|\n/, MAX_LINES);
}

// Each session has one foreground preview. A slower previous file may finish
// after a new file starts, but cannot overwrite or dismiss the new preview.
const sessions = new WeakMap();
export function loadingPreview(session) {
  if (sessions.has(session)) return sessions.get(session);
  let snapshot = null;
  const listeners = new Set();
  const publish = value => {
    snapshot = value;
    for (const listener of listeners) listener();
  };
  const state = {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => snapshot,
    begin(name, now = () => performance.now()) {
      let nextProgress = 0;
      const id = Symbol();
      const lines = [];
      publish({ id, name, lines, percent: 0 });
      return {
        onText(text) {
          if (snapshot?.id === id && !lines.length && text) lines.push(...firstStreamedLines(text));
        },
        onProgress(loaded, total) {
          // Paint the first lines immediately, then avoid a React update per IPC range.
          if (snapshot?.id !== id) return;
          const time = now();
          if (loaded < total && time < nextProgress && (snapshot.ready || !lines.length)) return;
          const percent = Math.min(99, Math.floor(100 * loaded / (total || 1)));
          if (percent !== snapshot.percent || (lines.length && !snapshot.ready)) {
            nextProgress = time + PROGRESS_INTERVAL_MS;
            publish({ id, name, lines, percent, ready: !!lines.length });
          }
        },
        finish() { if (snapshot?.id === id) publish(null); },
      };
    },
  };
  sessions.set(session, state);
  return state;
}
