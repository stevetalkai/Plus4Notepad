import test from 'node:test';
import assert from 'node:assert/strict';
import { captureComparisonRecovery, recoverComparison, comparisonUpdate } from './comparisonRecovery.js';
import { setup } from '../documents/documentTestSupport.js';
import { captureOpenTabs } from '../documents/sessionRecovery.js';
import { SessionPersistence } from '../documents/SessionPersistence.js';

test('recovered comparisons bind live IDs to latest models and preserve read-only references', () => {
  const { session } = setup();
  session.add({ id: 'source', name: 'A.txt', text: 'latest live text' });
  const captured = captureComparisonRecovery(session, { originalId: 'source', originalName: 'A', originalText: 'old',
    modifiedId: null, modifiedName: 'Clipboard', modifiedText: 'reference text' }, 'inline');
  assert.deepEqual(captured.original, { kind: 'document', id: 'source', name: 'A' });
  const restored = recoverComparison(session, captured);
  assert.equal(restored.mode, 'inline');
  assert.equal(restored.comparison.originalId, 'source');
  assert.equal(restored.comparison.originalText, 'latest live text');
  assert.equal(restored.comparison.modifiedId, null);
  assert.equal(restored.comparison.modifiedText, 'reference text');
  session.remove('source');
  assert.equal(recoverComparison(session, captured), null);
  assert.equal(captureComparisonRecovery(session, { kind: 'workspace' }), null);
  session.dispose();
});

test('comparison snapshots are sent once after acknowledgement, retried on failure, and explicitly cleared', async () => {
  const requests = []; let fail = true;
  const { session } = setup({ saveOpenTabs: async request => { requests.push(request); if (fail) throw Error('retry'); } });
  const persistence = new SessionPersistence(session);
  session.recoveryReady = true; session.comparisonVersion = 1;
  session.comparisonRecovery = { original: { kind: 'reference', name: 'A', text: 'reference-only' },
    modified: { kind: 'reference', name: 'B', text: 'other' }, fileName: 'A', mode: 'side-by-side' };
  try {
    await persistence.flush(); fail = false; await persistence.flush(); await persistence.flush();
    assert.ok(requests[0].comparison); assert.ok(requests[1].comparison);
    assert.equal('comparison' in requests[2], false);
    assert.deepEqual(comparisonUpdate(session, session.comparisonRecovery), {});
    session.comparisonRecovery = null; session.comparisonVersion++;
    await persistence.flush(); assert.deepEqual(requests[3].comparison, { value: null });
  } finally { persistence.dispose(); session.dispose(); }
});

test('native view state is consumed only after document restore and never adds paths to the request', async () => {
  const comparison = { original: { kind: 'document', id: 'a', name: 'A' },
    modified: { kind: 'reference', name: 'B', text: '' }, fileName: 'A', mode: 'side-by-side' };
  const { session } = setup({ restoreOpenTabs: async () => ({ documents: [{ id: 'a', name: 'A', text: 'draft', encoding: 'utf-8' }], comparison }) });
  await session.restoreOpenTabs();
  assert.equal(session.pendingComparison, comparison);
  const recovered = recoverComparison(session, session.pendingComparison);
  session.comparisonRecovery = captureComparisonRecovery(session, recovered.comparison, recovered.mode); session.comparisonVersion = 1;
  const request = captureOpenTabs(session);
  assert.deepEqual(request.comparison.value, comparison);
  assert.equal('path' in request.comparison.value.original, false);
  session.dispose();
});
