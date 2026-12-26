import test from 'node:test';
import assert from 'node:assert/strict';
import { scriptActionFixture } from '../scripts/scriptAppActionsTestSupport.js';

test('the real pair dispatcher uses both captured group sources and refuses a stale or no-longer-adjacent pair', async () => {
  const calls = [];
  let sources = { firstId: 'left', secondId: 'right' };
  const f = scriptActionFixture('body', {
    split: { pair: (first, second) => first === 3 && second === 4 ? sources : null,
      swapPair: (...args) => calls.push(['swap', ...args]) },
    comparison: { close: () => calls.push(['close']), openPair: (...args) => calls.push(['compare', ...args]) },
  });
  f.field.tagName = 'DIV';
  const options = { first: 3, second: 4, firstId: 'left', secondId: 'right' };
  await f.action('editor-pair-compare', undefined, options);
  await f.action('editor-pair-swap', undefined, options);
  assert.deepEqual(calls, [['compare', 'left', 'right'], ['close'], ['swap', 3, 4]]);
  calls.length = 0;
  sources = { firstId: 'replacement', secondId: 'right' };
  await f.action('editor-pair-swap', undefined, options);
  await f.action('editor-pair-compare', undefined, { ...options, first: 1 });
  assert.deepEqual(calls, []); assert.deepEqual(f.calls.errors, []);
});

test('context actions record the originating group before any extension reads it and keep the selection untouched', async () => {
  let role = 'primary';
  const order = [], selection = { startLineNumber: 2, startColumn: 3, endLineNumber: 2, endColumn: 8 };
  const f = scriptActionFixture('body', {
    split: { onFocus(next) { role = next; order.push(['source', next]); return true; },
      focus() { throw new Error('Logical context tracking must not move editor focus'); } },
    extensions: [{ handleAction(id) { order.push([id, role, selection]); return true; } }],
  });
  for (const id of ['script-selection', 'ai-op-summarize', 'ai-sql-assistant', 'export-docx']) {
    await f.action(id, 'group-four-document', { editorRole: 'quaternary' });
    assert.deepEqual(order.splice(0), [['source', 'quaternary'], [id, 'quaternary', selection]]);
  }
  assert.deepEqual(selection, { startLineNumber: 2, startColumn: 3, endLineNumber: 2, endColumn: 8 });
  assert.equal(f.calls.focuses, 0); assert.deepEqual(f.calls.errors, []);
});

test('a late context command from a no-longer-attached group never reaches an extension', async () => {
  let called = false;
  const f = scriptActionFixture('body', { split: { onFocus: () => false },
    extensions: [{ handleAction() { called = true; return true; } }] });
  await f.action('export-docx', 'closed-document', { editorRole: 'quaternary' });
  assert.equal(called, false); assert.deepEqual(f.calls.errors, []);
});

test('an AI palette command restores its captured logical group before the extension runs', async () => {
  const order = [];
  const f = scriptActionFixture('body', {
    split: { onFocus: role => { order.push(role); return true; } },
    extensions: [{ handleAction(id) { order.push(id); return true; } }],
  });
  const target = { documentId: 'body', model: f.model, editor: { getModel: () => f.model }, role: 'quaternary' };
  await f.action('ai-sql-assistant', 'body', { capturedTarget: target });
  assert.deepEqual(order, ['quaternary', 'ai-sql-assistant']);
  f.props.session.entries.delete('body');
  await f.action('ai-sql-assistant', 'body', { capturedTarget: target });
  assert.equal(order.length, 2);
});
