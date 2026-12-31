import assert from 'node:assert/strict';
import test from 'node:test';
import { timeline, defaults, locate } from './timeline.js';

test('wrapping respects CRLF, emoji, source offsets and clock boundaries', () => {
  const doc = '你好\r\n👨‍👩‍👧‍👧，好啊！';
  const { lines, duration } = timeline(doc, 2, () => 1, defaults);
  assert.deepEqual(lines.map(l => l.text), ['你好', '👨‍👩‍👧‍👧，', '好啊', '！']);
  assert.equal(locate(lines, doc.indexOf('啊'), 'offset'), 2);
  assert.equal(locate(lines, lines[1].start), 1);
  assert.equal(locate(lines, duration), 3);
  assert.ok(duration > timeline(doc, 2, () => 1, { ...defaults, pauses: false }).duration);
});

test('empty input and repeated line breaks do not create blank cues', () => {
  assert.equal(timeline(' \r\n  \n', 20, () => 1, defaults).lines.length, 0);
  assert.equal(timeline('a\n\n\nb', 2, () => 1, defaults).lines.length, 2);
});
