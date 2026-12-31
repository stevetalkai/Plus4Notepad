export const CSV_ROW_HEIGHT = 30;
// WebView2 caps layout dimensions in physical pixels. At 125% scaling a
// 30M CSS pixel spacer stops near row 894,796. Leave space for the header
// and borders even at 500% display scaling, independent of the monitor.
const MAX_SCROLL_HEIGHT = 6000000;
const BUFFER = 12;

// Reuse the rows on either side of the viewport for short scrolls. For
// compressed heights the spacer offset must follow every pixel of movement.
export function needsRowRefresh(count, top, previousTop) {
  const distance = Math.abs(top - previousTop);
  return count * CSV_ROW_HEIGHT > MAX_SCROLL_HEIGHT
    ? distance > 0 : distance >= CSV_ROW_HEIGHT * BUFFER / 2;
}

// WebKit has a finite coordinate range. Compress empty space for very tall
// documents but keep the visible rows at their normal height.
export function csvWindow(count, scrollTop, height) {
  const full = count * CSV_ROW_HEIGHT;
  const extent = Math.min(MAX_SCROLL_HEIGHT, full);
  const range = Math.max(0, extent - height);
  const top = Math.round(Math.min(range, Math.max(0, scrollTop)));
  const logical = range ? Math.round(top * (full - height) / range) : 0;
  const start = Math.max(0, Math.floor(logical / CSV_ROW_HEIGHT) - BUFFER);
  const end = Math.min(count, Math.ceil((logical + height) / CSV_ROW_HEIGHT) + BUFFER);
  const before = Math.max(0, top + start * CSV_ROW_HEIGHT - logical);
  const after = Math.max(0, extent - before - (end - start) * CSV_ROW_HEIGHT);
  return { start, end, before, after, extent };
}

// Leave the active input mounted offscreen, including during IME composition.
// Its own scrollIntoView can then reveal the next row after Tab or Enter.
export function visibleItems(window, pinned, reuse = false) {
  const { start, end, before, after } = window;
  const items = [];
  function gap(height, key) {
    if (height > 0) items.push({ height, key });
  }
  function row(index) {
    // Keep physical rows in place during read-only scrolling. Editable
    // records retain their own identity, including an offscreen draft.
    items.push({ index, key: reuse && pinned < 0 ? index - start : index });
  }
  if (pinned >= 0 && pinned < start) {
    const inner = Math.min(before - CSV_ROW_HEIGHT, (start - pinned - 1) * CSV_ROW_HEIGHT);
    gap(before - inner - CSV_ROW_HEIGHT, "head");
    row(pinned);
    gap(inner, "before");
  } else {
    gap(before, "before");
  }
  for (let i = start; i < end; i++) row(i);
  if (pinned >= end) {
    const inner = Math.min(after - CSV_ROW_HEIGHT, (pinned - end) * CSV_ROW_HEIGHT);
    gap(inner, "after");
    row(pinned);
    gap(after - inner - CSV_ROW_HEIGHT, "tail");
  } else {
    gap(after, "after");
  }
  return items;
}
