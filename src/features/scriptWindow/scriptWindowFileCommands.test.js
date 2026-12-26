import test from 'node:test';
import assert from 'node:assert/strict';
import { ScriptWindowClient } from './ScriptWindowClient.js';
import { runScriptWindowFileCommand, scriptWindowFileShortcut } from './scriptWindowFileCommands.js';

const ready = () => ({ panel: { selectedId: 'script', selectedPlugin: { id: 'script' }, source: 'base',
  library: { ready: true, writable: true } }, saveCopy: {}, packages: {}, demo: {} });
const root = { querySelector: () => null };

test('script save waits behind its own source edit and opens the same naming form as its toolbar', async () => {
  const requests = [];
  const client = new ScriptWindowClient({ sendScriptWindowAction: request => new Promise(resolve => requests.push({ ...request, resolve })) });
  client.acceptFrame({ revision: 1, state: ready() });
  try {
    const edit = client.setSource('script', 'edited');
    const save = runScriptWindowFileCommand({ id: 'save', client, root });
    assert.deepEqual(requests.map(x => x.name), ['setSource']);
    requests[0].resolve({ accepted: true, id: 'script', source: 'edited' }); await edit;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests[1].name, 'openSaveCopy'); assert.equal(requests[1].payload.selectedId, 'script');
    requests[1].resolve({ accepted: true }); assert.equal(await save, true);
  } finally { client.dispose(); }
});

test('script close dismisses a child form before closing the window, and save never escapes another dialog', async () => {
  const state = ready(), calls = [];
  const client = { getSnapshot: () => ({ state }), action: async id => calls.push(id), selectedAction: async (...args) => calls.push(args) };
  state.saveCopy.open = true;
  await runScriptWindowFileCommand({ id: 'close', client, root }); assert.deepEqual(calls, ['closeSaveCopy']);
  state.saveCopy.open = false;
  await runScriptWindowFileCommand({ id: 'save-as', client, root: { querySelector: () => ({}) } }); assert.equal(calls.length, 1);
  await runScriptWindowFileCommand({ id: 'close', client, root }); assert.equal(calls.at(-1), 'closePanel');
  state.panel.busy = true;
  await runScriptWindowFileCommand({ id: 'save', client, root }); assert.equal(calls.length, 2);
});

test('script file key mapping keeps normal text, composition and unrelated keys untouched', () => {
  for (const platform of ['Win32', 'MacIntel']) {
    const modifier = /Mac/.test(platform) ? { metaKey: true } : { ctrlKey: true };
    assert.equal(scriptWindowFileShortcut({ key: 's', ...modifier }, platform), 'save');
    assert.equal(scriptWindowFileShortcut({ key: 's', shiftKey: true, ...modifier }, platform), 'save-as');
    assert.equal(scriptWindowFileShortcut({ key: 'w', ...modifier }, platform), 'close');
    assert.equal(scriptWindowFileShortcut({ key: 's', isComposing: true, ...modifier }, platform), null);
    assert.equal(scriptWindowFileShortcut({ key: 's', altKey: true, ...modifier }, platform), null);
    assert.equal(scriptWindowFileShortcut({ key: 's' }, platform), null);
  }
});
