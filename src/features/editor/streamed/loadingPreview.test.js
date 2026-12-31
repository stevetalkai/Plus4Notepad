import test from 'node:test';
import assert from 'node:assert/strict';
import { firstStreamedLines, loadingPreview } from './loadingPreview.js';

test('preview bounds lines and does not split a Unicode character at its limit', () => {
  assert.equal(firstStreamedLines('hello\r\n'.repeat(1000)).length, 120);
  const prefix = 'a'.repeat(32767);
  assert.deepEqual(firstStreamedLines(prefix + '😀'), [prefix]);
});

test('stale file cannot publish progress into the next preview', () => {
  const state = loadingPreview({});
  const old = state.begin('old.log');
  const current = state.begin('now.csv');
  old.onText('stale');
  old.onProgress(48, 100);
  old.finish();
  current.onText('a,b');
  current.onText('c,d');
  current.onProgress(2, 10);
  assert.equal(state.getSnapshot().percent, 20);
  assert.deepEqual(state.getSnapshot().lines, ['a,b']);
  current.finish();
  assert.equal(state.getSnapshot(), null);
});

test('预览首段和结束立即更新，其余进度每 100 毫秒最多绘制一次', () => {
  const state = loadingPreview({});
  let time = 0;
  const current = state.begin('events.log', () => time);
  current.onProgress(1, 100);
  current.onText('ready');
  current.onProgress(2, 100);
  assert.equal(state.getSnapshot().ready, true);
  time = 99;
  current.onProgress(30, 100);
  assert.equal(state.getSnapshot().percent, 2);
  time = 100;
  current.onProgress(80, 100);
  assert.equal(state.getSnapshot().percent, 80);
  current.onProgress(100, 100);
  assert.equal(state.getSnapshot().percent, 99);
  current.finish();
  assert.equal(state.getSnapshot(), null);
});
