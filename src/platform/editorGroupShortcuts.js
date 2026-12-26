import { shortcutComposing } from './shortcutEvent.js';

export function editorGroupShortcut(event) {
  if (shortcutComposing(event) || !(event.metaKey || event.ctrlKey) || !event.shiftKey || event.altKey
    || event.getModifierState?.('AltGraph')) return null;
  const digit = /^F([1-4])$/i.exec(event.code || event.key || '')?.[1];
  if (digit) return `editor-layout-${['single', 'columns', 'rows', 'grid'][Number(digit) - 1]}`;
  return event.key === 'F6' || event.code === 'F6' ? 'editor-group-next' : null;
}
