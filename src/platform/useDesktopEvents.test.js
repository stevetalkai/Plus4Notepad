import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { transform } from 'esbuild';
import * as search from './searchShortcuts.js';
import * as script from './scriptShortcuts.js';
import * as help from './keyboardShortcuts.js';
import * as shortcut from './shortcutEvent.js';
import * as groups from './editorGroupShortcuts.js';

const source = (await transform(await readFile(new URL('./useDesktopEvents.js', import.meta.url), 'utf8'), { format: 'cjs' })).code;
function fixture(platform = 'Win32', desktopAvailable = true) {
  const listeners = [], calls = [], cleanups = [];
  const modules = { react: { useRef: current => ({ current }), useEffect: fn => cleanups.push(fn()) },
    './desktop.js': { desktopAvailable, desktop: { onMenu: async () => () => {}, onClose: async () => () => {} } },
    './searchShortcuts.js': search, './scriptShortcuts.js': script, './keyboardShortcuts.js': help,
    './shortcutEvent.js': shortcut, './editorGroupShortcuts.js': groups };
  const module = { exports: {} };
  const context = vm.createContext({ module, exports: module.exports, navigator: { platform },
    window: { addEventListener: (type, fn, capture) => listeners.push({ type, fn, capture }),
      removeEventListener: (type, fn, capture) => { const index = listeners.findIndex(x => x.type === type && x.fn === fn && x.capture === capture); assert.notEqual(index, -1); listeners.splice(index, 1); } },
    require: id => { if (!modules[id]) throw new Error(id); return modules[id]; } });
  new vm.Script(source).runInContext(context);
  module.exports.useDesktopEvents(id => calls.push(id), error => { throw error; });
  const key = (key, extra = {}) => {
    const event = { key, ctrlKey: !/Mac/.test(platform), metaKey: /Mac/.test(platform),
      target: { closest: () => null }, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...extra };
    for (const { fn, capture } of [...listeners]) { assert.equal(capture, true); fn(event); if (event.stopped) break; }
    return event;
  };
  return { calls, key, dispose: () => { cleanups.forEach(fn => fn?.()); assert.equal(listeners.length, 0); } };
}

for (const platform of ['Win32', 'Linux x86_64']) {
  test(`${platform} desktop handles keys which reach the page once before Monaco or browser defaults`, () => {
    const f = fixture(platform);
    try {
      for (const [key, extra, expected] of [['f', {}, 'find'], ['f', { altKey: true }, 'replace'],
        ['f', { shiftKey: true }, 'workspace-search'], ['s', {}, 'save'], ['s', { shiftKey: true }, 'save-as'],
        ['w', {}, 'close'], ['n', {}, 'new'], ['p', {}, 'quick-open'], ['p', { shiftKey: true }, 'commands']]) {
        const event = f.key(key, extra);
        assert.equal(event.defaultPrevented, true); assert.equal(f.calls.pop(), expected); assert.equal(f.calls.length, 0);
      }
    } finally { f.dispose(); }
  });
}

test('native Mac file/search keys remain with the menu, while browser preview still works', () => {
  const native = fixture('MacIntel'), preview = fixture('MacIntel', false);
  try {
    native.key('s'); native.key('f'); assert.deepEqual(native.calls, []);
    preview.key('s'); preview.key('f'); assert.deepEqual(preview.calls, ['save', 'find']);
  } finally { native.dispose(); preview.dispose(); }
});

test('code find, composition, AltGraph and consumed events never dispatch a body search or save', () => {
  const f = fixture();
  try {
    f.key('f', { target: { closest: () => ({}) } });
    f.key('f', { isComposing: true });
    f.key('f', { altKey: true, getModifierState: name => name === 'AltGraph' });
    f.key('s', { defaultPrevented: true });
    assert.deepEqual(f.calls, []);
  } finally { f.dispose(); }
});
