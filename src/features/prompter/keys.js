const storageKey = 'prompter.keys.v1';
export const names = ['title', 'toggle', 'previous', 'next', 'passthrough'];
export const choices = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
export const modifiers = ['Ctrl+Alt+Shift', 'Ctrl+Alt', 'Ctrl+Shift'];
export const original = {
  global: false,
  keys: ['P', 'Space', 'ArrowLeft', 'ArrowRight', 'L'].map(key => ({ key, modifier: modifiers[0] })),
};

export function valid(settings) {
  if (typeof settings?.global !== 'boolean' || settings.keys?.length !== names.length) return false;
  const seen = new Set();
  return settings.keys.every(entry => {
    if (!choices.includes(entry?.key) || !modifiers.includes(entry?.modifier)) return false;
    const id = entry.modifier + ':' + entry.key;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function preferences() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    if (valid(value)) return value;
  } catch { /* unavailable */ }
  return original;
}

export function save(settings) {
  try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* session only */ }
}

export function matches(event, { key, modifier }) {
  const code = key.length === 1 ? (/\d/.test(key) ? 'Digit' : 'Key') + key : key;
  return event.code === code && event.ctrlKey && !event.metaKey &&
    event.shiftKey === modifier.includes('Shift') && event.altKey === modifier.includes('Alt');
}

// Only the four playback controls can be global. Never register the open command.
export function windowsBindings(settings) {
  if (!settings.global) return [];
  const special = { Space: 32, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 };
  return settings.keys.slice(1).map(({ key, modifier }) =>
    [modifiers.indexOf(modifier), special[key] ?? key.charCodeAt(0)]);
}
