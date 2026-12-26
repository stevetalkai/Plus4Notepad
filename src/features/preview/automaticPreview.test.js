import assert from 'node:assert/strict';
import test from 'node:test';
import { automaticPreview, writePreviewPreference } from './automaticPreview.js';

test('automatic preview has independent file preferences, a master switch and a read-only image exception', () => {
  const values = new Map();
  const store = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const show = (name, buffer = {}, extra = {}) => automaticPreview({ metadata: { name, ...extra }, buffer }, store);
  for (const ext of ['md', 'html', 'json', 'yaml', 'csv', 'tsv', 'svg']) assert.equal(show('a.' + ext, { requestedLanguage: ext }), true, ext);
  assert.equal(show('a.sql'), false);
  writePreviewPreference('sql', true, store);
  assert.equal(show('a.sql', { getValueLength: () => 524288 }), true);
  assert.equal(show('a.sql', { getValueLength: () => 524289 }), false);
  assert.equal(show('a.sql', {}, { streamed: true }), false);
  assert.equal(show('a.csv', { performanceLarge: true }), false);
  writePreviewPreference('csv', false, store);
  assert.equal(show('a.tsv'), false);
  assert.equal(show('a.md'), true);
  writePreviewPreference('enabled', false, store);
  assert.equal(show('a.md'), false);
  assert.equal(show('a.svg'), false);
  assert.equal(show('a.png', {}, { readOnlyInEditor: true }), true);
  writePreviewPreference('enabled', true, store);
  assert.equal(show('a.csv'), false);
});
