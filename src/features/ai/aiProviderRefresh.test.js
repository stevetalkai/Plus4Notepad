import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleProviderRefresh, guideProviders } from './aiProviderRefresh.js';

test('provider suggestions refresh once at the build deadline and cancel on unmount', () => {
  let now = 100, pending, delay, refreshed = 0, cancelled;
  const options = { now: () => now, schedule: (callback, ms) => { pending = callback; delay = ms; return 7; }, cancel: id => { cancelled = id; } };
  const dispose = scheduleProviderRefresh(200, () => refreshed++, options);
  assert.equal(delay, 150);
  now = 210; pending(); assert.equal(refreshed, 1);
  dispose(); assert.equal(cancelled, 7);
  pending(); assert.equal(refreshed, 1);
  pending = null;
  scheduleProviderRefresh(null, () => refreshed++, options);
  assert.equal(pending, null);
  scheduleProviderRefresh(100, () => refreshed++, options);
  assert.equal(delay, 0);
  pending(); assert.equal(refreshed, 2);
});

test('a clock rollback reschedules, and guide filtering accepts native camel-case ids', () => {
  let now = 100, pending, refreshed = false;
  scheduleProviderRefresh(200, () => { refreshed = true; }, {
    now: () => now, schedule: fn => { pending = fn; }, cancel() {},
  });
  now = 90; pending(); assert.equal(refreshed, false);
  now = 201; pending(); assert.equal(refreshed, true);
  const cards = ['deepseek', 'openai', 'zhipu', 'openrouter'].map(id => ({ id }));
  assert.deepEqual(guideProviders(cards, [{ id: 'deepSeek' }, { id: 'zhipu' }]).map(x => x.id), ['deepseek', 'zhipu']);
  assert.deepEqual(guideProviders(cards, [{ id: 'openAi' }, { id: 'openRouter' }]).map(x => x.id), ['openai', 'openrouter']);
});
