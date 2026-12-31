import test from 'node:test';
import assert from 'node:assert/strict';
import { matches, original, valid, windowsBindings } from './keys.js';

test('opening is always app-local and global control requires opting in', () => {
  assert.ok(valid(original));
  assert.deepEqual(windowsBindings(original), []);
  assert.deepEqual(windowsBindings({ ...original, global: true }), [[0, 32], [0, 37], [0, 39], [0, 76]]);
  const event = { code: 'KeyP', ctrlKey: true, altKey: true, shiftKey: true };
  assert.ok(matches(event, original.keys[0]));
  assert.ok(!matches({ ...event, altKey: false }, original.keys[0]));
});

test('reject duplicate shortcuts and unmodified character bindings', () => {
  const keys = [...original.keys];
  keys[1] = keys[0];
  assert.equal(valid({ ...original, keys }), false);
  keys[1] = { modifier: '', key: 'K' };
  assert.equal(valid({ ...original, keys }), false);
});
