import assert from "node:assert/strict";
import test from "node:test";

import {
  createCSVPreviewScheduler,
  extractCSVModelSnapshot,
} from "./previewData.js";

test("scheduler skips work while preview is closed and coalesces rapid typing bursts when open", () => {
  const timers = new Map();
  let nextId = 1;
  let runCount = 0;

  const scheduler = createCSVPreviewScheduler({
    delayMs: 180,
    setTimer: (fn) => {
      const id = nextId++;
      timers.set(id, () => {
        timers.delete(id);
        fn();
      });
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
    onRun: () => {
      runCount += 1;
    },
  });

  // Closed preview: typing must not schedule any parsing timer
  assert.equal(scheduler.schedule(), false);
  assert.equal(timers.size, 0);
  assert.equal(runCount, 0);

  // Open preview: 8 rapid keystrokes coalesce into a single pending timer
  scheduler.setEnabled(true);
  for (let i = 0; i < 8; i += 1) {
    assert.equal(scheduler.schedule(), true);
  }
  assert.equal(timers.size, 1);
  assert.equal(runCount, 0);

  // Firing the coalesced timer parses once
  const [onlyTimer] = timers.values();
  onlyTimer();
  assert.equal(runCount, 1);

  // Closing preview cancels pending timer before it can fire
  scheduler.schedule();
  assert.equal(timers.size, 1);
  scheduler.setEnabled(false);
  assert.equal(timers.size, 0);
});

test("extractCSVModelSnapshot reads bounded range on large models without copying full text", () => {
  let fullGetValueCalled = false;
  let requestedRange = null;

  const largeModel = {
    isDisposed: () => false,
    getValueLength: () => 2_000_000,
    getLineCount: () => 40_000,
    getPositionAt: (offset) => ({ lineNumber: 520, column: (offset % 100) + 1 }),
    getValueInRange: (range) => {
      requestedRange = range;
      return "id,name\n00123,山田太郎\n";
    },
    getValue: () => {
      fullGetValueCalled = true;
      return "should not be called";
    },
  };

  const snapshot = extractCSVModelSnapshot(largeModel, 1024);
  assert.equal(fullGetValueCalled, false);
  assert.deepEqual(requestedRange, {
    startLineNumber: 1,
    startColumn: 1,
    endLineNumber: 520,
    endColumn: 25,
  });
  assert.equal(snapshot.sourceTruncated, true);
  assert.equal(snapshot.totalSourceChars, 2_000_000);
  assert.equal(snapshot.totalSourceLines, 40_000);
  assert.equal(snapshot.text, "id,name\n00123,山田太郎\n");
});
