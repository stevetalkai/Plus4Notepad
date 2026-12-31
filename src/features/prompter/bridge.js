import { invoke } from '@tauri-apps/api/core';
import { currentMonitor, getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window';
import { setSessionLocale } from '../../i18n/localeStore.js';

export const panel = getCurrentWindow();

export function receiveScript(show, unlock) {
  let closed = false, revision = 0;
  async function read() {
    const script = await invoke('take_prompter_text');
    if (!script || closed) return;
    const id = ++revision;
    setSessionLocale(script.locale);
    if (script.wholeDocument && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script.text));
      script.key = 'prompter.position.' + Array.from(new Uint8Array(digest)).join('-');
      try {
        if (JSON.parse(localStorage.getItem('prompter.style.v1'))?.resume !== false) {
          script.offset = Number(localStorage.getItem(script.key)) || 0;
        }
      } catch { /* position unavailable */ }
    }
    if (!closed && id === revision) show({ ...script, id });
  }
  const events = Promise.all([panel.listen('prompter-refresh', read), panel.listen('prompter-unlock', unlock)]);
  events.then(read);
  return () => { closed = true; events.then(stops => stops.forEach(stop => stop())); };
}

export function snapEdges() {
  let timer;
  const stop = panel.onMoved(({ payload: { x, y } }) => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const [screen, size] = await Promise.all([currentMonitor(), panel.outerSize()]);
      if (!screen) return;
      const { position, size: bounds } = screen.workArea ?? screen;
      const snap = (value, start, end) => Math.abs(value - start) < 16 ? start : Math.abs(value - end) < 16 ? end : value;
      const left = snap(x, position.x, position.x + bounds.width - size.width);
      const top = snap(y, position.y, position.y + bounds.height - size.height);
      if (x !== left || y !== top) await panel.setPosition(new PhysicalPosition(left, top));
    }, 220);
  });
  return () => { clearTimeout(timer); stop.then(remove => remove()); };
}
