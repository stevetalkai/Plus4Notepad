import assert from 'node:assert/strict';
import test from 'node:test';
import { DocumentSession } from './DocumentSession.js';
import { annotationModel } from '../annotations/annotationTestSupport.js';
import { captureOpenTabs } from './sessionRecovery.js';
import { canDefer, memoryDescription, requiresConfirmation, withMemoryReservation } from './largeFileMemory.js';

const GB = 1024 ** 3;
const file = { id: 'log', path: '/log', name: 'data.log', version: 'original', streamBytes: GB + 1, text: '' };
test('memory prompts apply above 1 GiB or a quarter of physical RAM, excluding unloaded tabs', async () => {
  assert.equal(requiresConfirmation(GB, 0, GB * 4), false);
  assert.equal(requiresConfirmation(GB, 1, GB * 4), true);
  assert.equal(requiresConfirmation(GB + 1, 0, null), true);
  assert.equal(memoryDescription(file).memory, '3.00 GiB');
  const session = { entries: new Map([['skip', { metadata: { streamed: true, unloaded: true, streamBytes: GB } }]]),
    platform: { physicalMemoryBytes: () => 4 * GB } };
  await withMemoryReservation(session, { streamBytes: GB }, async () => {
    await assert.rejects(withMemoryReservation(session, { streamBytes: 1 }, assert.fail), { code: 'largeFileDeferred' });
  });
  assert.equal(session.reservedBytes, 0);
});

function fixture(t) {
  const released = [];
  const platform = { releaseDocument: async id => released.push(id), physicalMemoryBytes: () => GB * 16 };
  const session = new DocumentSession({ platform, createBuffer: f => annotationModel(f.text, f.id) });
  t.after(() => session.dispose());
  return { session, platform, released };
}

test('declining opens no file, releases the native handle and continues a multi-file request', async t => {
  const { session, released } = fixture(t);
  session.confirmLargeFile = async details => { assert.equal(details.name, file.name); return false; };
  assert.deepEqual(await session.acceptFiles([file, { id: 'small', text: 'abc', name: 'small.txt' }]), []);
  assert.deepEqual(released, ['log']);
  assert.equal(session.activeId, 'small');
  assert.equal(session.entries.has('log'), false);
});

test('restored background files wait for activation; pending edits and drafts never use placeholders', async t => {
  const { session, platform } = fixture(t);
  const background = { ...file, streamBytes: GB / 8 };
  assert.equal(canDefer({ ...file, restoreDirty: true }), false);
  assert.equal(canDefer({ ...file, draft: { token: 'draft' } }), false);
  platform.restoreOpenTabs = async () => ({ activeId: 'small', documents: [background, { id: 'small', text: 'ok', name: 'a.txt' }] });
  await session.restoreOpenTabs();
  const entry = session.entries.get('log');
  assert.equal(entry.metadata.unloaded, true);
  assert.equal(entry.metadata.readOnlyInEditor, true);
  assert.equal(await session.save('log', { saveAs: true }), false);
  assert.equal(session.convertLineEnding('log', 'CRLF'), false);
  assert.deepEqual(captureOpenTabs(session).items[0], { id: 'log', kind: 'file', name: 'data.log', pinned: false });
  session.activate('log');
  platform.readDiskDocument = async () => ({ document: file, ticket: 't' });
  await assert.rejects(session.reloadDiskDocument('log', { automatic: true }), { code: 'largeFileDeferred' });
  assert.equal(entry.metadata.unloaded, true);
  const newFile = { id: 'log', path: '/log', name: file.name, text: 'now small', version: 'new', encoding: 'utf-8' };
  platform.readDiskDocument = async () => ({ document: newFile, ticket: 'ticket' });
  platform.acceptDiskDocument = async () => newFile;
  await session.reloadDiskDocument('log', { automatic: true });
  assert.equal(entry.buffer.getValue(), newFile.text);
  assert.equal(entry.metadata.readOnlyInEditor, false);
  assert.equal(entry.metadata.unloaded, undefined);
  assert.equal(entry.metadata.dirty, false);
});

test('an oversized foreground file restores without allocating or overwriting the file', async t => {
  const { session, platform } = fixture(t);
  platform.restoreOpenTabs = async () => ({ activeId: 'log', documents: [file] });
  await session.restoreOpenTabs();
  assert.equal(session.entries.get('log').metadata.unloaded, true);
  assert.equal(await session.save('log'), false);
});
