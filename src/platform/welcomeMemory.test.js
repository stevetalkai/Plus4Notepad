import test from 'node:test';
import assert from 'node:assert/strict';
import { watchWelcomeMemory } from './welcomeMemory.js';

function welcome() {
  const changes = [];
  const target = new EventTarget();
  let pending;
  target.setTimeout = (callback, delay) => {
    assert.equal(delay, 4000);
    pending = callback;
    return 1;
  };
  target.clearTimeout = id => {
    assert.equal(id, 1);
    pending = undefined;
  };
  const leave = watchWelcomeMemory(target, idle => changes.push(idle));
  return {
    changes, leave,
    settle() {
      const callback = pending;
      pending = undefined;
      callback?.();
    },
    interact(type) {
      assert.equal(target.dispatchEvent(new Event(type, { cancelable: true })), true);
    },
  };
}

test('opening a document or interacting before the timeout cancels low memory mode', () => {
  for (const event of [null, 'pointerdown', 'keydown', 'wheel', 'dragenter']) {
    const screen = welcome();
    if (event) screen.interact(event);
    else screen.leave();
    screen.settle();
    screen.leave();
    assert.deepEqual(screen.changes, []);
  }
});

test('the first interaction resumes the idle welcome screen without consuming input', () => {
  for (const event of ['keydown', 'pointerdown', 'compositionstart', 'beforeinput', 'wheel', 'dragenter', 'pagehide']) {
    const screen = welcome();
    screen.settle();
    assert.deepEqual(screen.changes, [true]);
    screen.interact(event);
    assert.deepEqual(screen.changes, [true, false]);
    screen.interact('keydown');
    screen.leave();
    assert.deepEqual(screen.changes, [true, false]);
  }
});

test('leaving an idle welcome without a DOM event restores normal memory use once', () => {
  const screen = welcome();
  screen.settle();
  screen.leave();
  screen.leave();
  assert.deepEqual(screen.changes, [true, false]);
});
