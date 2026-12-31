export const defaults = {
  mode: 'speech', pace: 240, size: 28, opacity: 0.87, ink: '#ffffff', paper: '#0c101b',
  countdown: 0, pauses: true, resume: true, snap: true, bold: true, pure: false,
};

export function loadStyle() {
  try {
    const saved = JSON.parse(localStorage.getItem('prompter.style.v1'));
    if (['lyrics', 'speech', 'scroll'].includes(saved.mode) && saved.pace >= 60 && saved.pace <= 600
      && saved.size >= 16 && saved.size <= 54 && saved.opacity >= 0 && saved.opacity <= 1
      && [0, 3, 5].includes(saved.countdown) && [saved.ink, saved.paper].every(c => /^#[a-f0-9]{6}$/i.test(c))) {
      return { ...defaults, ...saved };
    }
  } catch { /* unavailable or not configured */ }
  return defaults;
}

// Keep source offsets across changes of font, window width and reading speed.
// Use grapheme boundaries so an emoji or a combined character remains intact.
export function timeline(text, width, measure, { pace, pauses }) {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const lines = [];
  let time = 0;
  let pending = [], length = 0;
  function flush(count = pending.length, paragraph = false) {
    const row = pending.splice(0, count);
    const content = row.map(item => item.segment).join('').trim();
    length = pending.reduce((n, item) => n + item.width, 0);
    if (!content) return;
    const extra = pauses ? row.reduce((sum, { segment }) =>
      sum + (/[。？！?!.…]/u.test(segment) ? .38 : /[,，、：:;；]/u.test(segment) ? .18 : 0), paragraph ? .28 : 0) : 0;
    const duration = Math.max(.85, row.length * 60 / pace) + extra;
    lines.push({ text: content, offset: row[0].index, start: time, duration });
    time += duration;
  }
  for (const { segment, index } of segmenter.segment(text)) {
    if (/[\r\n]/u.test(segment)) { flush(pending.length, true); continue; }
    const w = measure(segment);
    if (pending.length && length + w > width) {
      let cut = pending.length;
      const lower = Math.ceil(cut * .6);
      for (let i = cut; i >= lower; i--) {
        if (/[\s,.?!，。！？；、]/u.test(pending[i - 1].segment)) { cut = i; break; }
      }
      flush(cut);
      if (pending.length && length + w > width) flush();
    }
    if (!pending.length && !segment.trim()) continue;
    pending.push({ segment, index, width: w });
    length += w;
  }
  flush();
  return { lines, duration: time };
}

export function locate(lines, value, field = 'start') {
  let low = 0, high = lines.length;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (lines[middle][field] <= value) low = middle;
    else high = middle;
  }
  return low;
}

export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}
