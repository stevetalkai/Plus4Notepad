import test from 'node:test';
import assert from 'node:assert/strict';
import { documentPreviewKind } from './previewTarget.js';

test('CSV and TSV preview is available on demand for ordinary and streamed text models', () => {
  const kind = (name, buffer = {}, streamed = false) => documentPreviewKind({ metadata: { name, streamed }, buffer });
  assert.equal(kind('data.CSV'), 'csv');
  assert.equal(kind('records.tsv'), 'csv');
  assert.equal(kind('records.tsv.bak'), null);
  assert.equal(kind('data.csv', { performanceLarge: true }), 'csv');
  assert.equal(kind('data.csv', {}, true), 'csv');
});

test('SQL inspection remains available on demand for streamed input and SQL language overrides', () => {
  assert.equal(documentPreviewKind({ metadata: { name: 'dump.SQL', streamed: true }, buffer: { performanceLarge: true } }), 'sql');
  assert.equal(documentPreviewKind({ metadata: { name: 'Untitled' }, buffer: { requestedLanguage: 'sql' } }), 'sql');
});
