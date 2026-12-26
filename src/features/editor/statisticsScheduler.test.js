import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatisticsScheduler } from './statisticsScheduler.js';

function timers() {
  const pending = new Map(); let id = 0;
  return { pending, setTimer: (fn, delay) => { pending.set(++id, { fn, delay }); return id; },
    clearTimer: id => pending.delete(id), run() { const [id, { fn }] = pending.entries().next().value; pending.delete(id); fn(); } };
}

test('an edit burst reads only the latest model once and does not keep postponing continuous typing', () => {
  const timer = timers(), seen = [];
  let current = 'first';
  const scheduler = createStatisticsScheduler(() => seen.push(current), timer);
  for (let i = 0; i < 20; i++) { current = `edit-${i}`; scheduler.request(); }
  assert.equal(timer.pending.size, 1); assert.equal([...timer.pending.values()][0].delay, 80);
  timer.run(); assert.deepEqual(seen, ['edit-19']);
  current = 'next model'; scheduler.request(); timer.run();
  assert.deepEqual(seen, ['edit-19', 'next model']); scheduler.dispose();
});

test('disposing cancels the pending refresh and a late timer never reads a released editor', () => {
  const timer = timers(); let reads = 0;
  const scheduler = createStatisticsScheduler(() => { reads++; }, timer);
  scheduler.request(); const stale = [...timer.pending.values()][0].fn;
  scheduler.dispose(); assert.equal(timer.pending.size, 0);
  stale(); scheduler.request(); assert.equal(reads, 0); assert.equal(timer.pending.size, 0);
});
