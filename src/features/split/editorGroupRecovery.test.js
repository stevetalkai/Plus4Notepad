import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../documents/documentTestSupport.js';
import { SessionPersistence } from '../documents/SessionPersistence.js';
import { SplitEditors } from './SplitEditors.js';
import { captureEditorGroups, normalizeRecoveredGroups } from './editorGroupRecovery.js';

const groups = { layout: 'grid', documentIds: ['b', 'c', 'b'], focusedGroup: 4 };
const documents = ['a', 'b', 'c'].map(id => ({ id, name: `${id}.txt`, text: `body ${id}` }));

test('renderer recovery restores layout, shared document references and focus after installing all models', async () => {
  const { session } = setup({ restoreOpenTabs: async () => ({ documents, activeId: 'a', epoch: 'new', editorGroups: groups }) });
  session.restoring = true;
  const split = new SplitEditors(session); split.connect();
  try {
    await session.restoreOpenTabs();
    assert.equal(session.entries.size, 3); assert.equal(session.activeId, 'a');
    assert.deepEqual(captureEditorGroups(split), groups);
    assert.equal(split.pendingFocus, 'quaternary'); assert.deepEqual(split.visibleRoles(), ['primary', 'secondary', 'tertiary', 'quaternary']);
    assert.equal(split.documentId('secondary'), split.documentId('quaternary'));
    let focused = false;
    split.onReady('quaternary', { getModel: () => session.getBuffer('b'), setModel() {}, focus: () => { focused = true; } });
    assert.equal(split.flushFocus(), true); assert.equal(focused, true);
    assert.equal(session.getBuffer('b').getValue(), 'body b');
  } finally { split.dispose(); session.dispose(); }
});

test('recovery removes missing, hidden, welcome and preview-only targets and falls back from an empty group', () => {
  const { session } = setup();
  try {
    session.add({ id: 'b', name: 'b.txt', text: '' });
    session.add({ id: 'c', name: 'c.png', text: '', readOnlyInEditor: true });
    session.add({ id: 'welcome', name: 'welcome', text: '', welcome: true });
    assert.deepEqual(normalizeRecoveredGroups({ ...groups, documentIds: ['b', 'c', 'missing'] }, session),
      { layout: 'grid', documentIds: ['b', null, null], focusedGroup: 1 });
    assert.deepEqual(normalizeRecoveredGroups({ layout: 'rows', documentIds: ['welcome', 'b', 'b'], focusedGroup: 4 }, session),
      { layout: 'rows', documentIds: [null, null, null], focusedGroup: 1 });
    assert.equal(normalizeRecoveredGroups({ ...groups, layout: 'unknown' }, session), null);
    assert.equal(normalizeRecoveredGroups({ ...groups, documentIds: ['b'] }, session), null);
  } finally { session.dispose(); }
});

test('a layout-only change schedules persistence with the latest group targets and the renderer epoch', async () => {
  let arrived;
  const written = new Promise(resolve => { arrived = resolve; });
  const { session, id } = setup({ saveOpenTabs: async request => arrived(request) });
  session.add({ id: 'b', name: 'b.txt', text: 'B' }); session.activate(id);
  session.recoveryReady = true; session.recoveryEpoch = 'current';
  const split = new SplitEditors(session); split.connect();
  const persistence = new SessionPersistence(session, 5); persistence.start();
  try {
    split.open('b', 4);
    const request = await written;
    assert.deepEqual(request.editorGroups, { layout: 'grid', documentIds: [null, null, 'b'], focusedGroup: 4 });
    assert.equal(request.activeId, id); assert.equal(request.epoch, 'current');
    assert.deepEqual(request.items.map(item => item.id), [id, 'b']);
  } finally { persistence.dispose(); split.dispose(); session.dispose(); }
});

test('a late restoration cannot install an old group layout over a new user document', async () => {
  let respond;
  const { session } = setup({ restoreOpenTabs: () => new Promise(resolve => { respond = resolve; }) });
  const split = new SplitEditors(session); split.connect();
  try {
    const restoring = session.restoreOpenTabs();
    session.newDocument();
    respond({ documents, activeId: 'a', editorGroups: groups });
    await restoring;
    assert.equal(session.recoveryReady, false); assert.equal(split.layout, 'single');
    assert.equal(session.pendingEditorGroups, undefined);
  } finally { split.dispose(); session.dispose(); }
});
