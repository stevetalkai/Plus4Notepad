import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../documents/documentTestSupport.js';
import { MAX_TABS } from '../documents/tabCapacity.js';
import { SplitEditors } from './SplitEditors.js';

function full(t) {
  const f = setup();
  while (f.session.entries.size < MAX_TABS) f.session.newDocument();
  f.ids = [...f.session.entries.keys()];
  f.split = new SplitEditors(f.session); f.split.connect();
  t.after(() => { f.split.dispose(); f.session.dispose(); });
  return f;
}

test('a full tab bar makes room without closing any visible secondary group or an explicitly protected main tab', async t => {
  const f = full(t);
  for (let group = 2; group <= 4; group++) f.split.open(f.ids[group - 2], group);
  f.session.activate(f.ids[3]);
  const created = await f.session.createDocument({ id: 'incoming', name: 'incoming.txt', text: '' },
    { protectedIds: [f.ids[3]] });
  assert.equal(created, 'incoming'); assert.equal(f.session.entries.size, MAX_TABS);
  assert.deepEqual(f.released, [f.ids[4]]);
  for (const id of f.ids.slice(0, 4)) assert.ok(f.session.entries.has(id));
  assert.deepEqual([f.split.secondaryId, f.split.tertiaryId, f.split.quaternaryId], f.ids.slice(0, 3));
});

test('a protection added during annotation persistence is checked again before native eviction', async t => {
  const f = full(t);
  const protectedIds = new Set();
  f.session.subscribeAutomaticCloseGuard(id => !protectedIds.has(id));
  let flushes = 0;
  f.session.flushBeforeAutomaticClose = async () => {
    if (++flushes === 1) protectedIds.add(f.ids[0]);
  };
  await f.session.newDocumentWithCapacity();
  assert.equal(f.session.entries.has(f.ids[0]), true);
  assert.deepEqual(f.released, [f.ids[1]]);
});

test('a group cannot adopt a handle while its automatic native release is already in progress', async t => {
  const f = full(t);
  const release = f.session.platform.releaseDocument;
  let rejected = false;
  f.session.platform.releaseDocument = async id => {
    rejected = f.split.open(id, 4) === false;
    return release(id);
  };
  await f.session.newDocumentWithCapacity();
  assert.equal(rejected, true); assert.equal(f.split.quaternaryId, null);
  assert.equal(f.session.entries.has(f.ids[0]), false);
  assert.equal(f.session.automaticTabCloseDocumentId, null);
});

test('all other tabs pinned means the incoming file is rejected without releasing a visible document', async t => {
  const f = full(t);
  for (let group = 2; group <= 4; group++) f.split.open(f.ids[group - 2], group);
  for (const id of f.ids.slice(4)) f.session.togglePin(id);
  f.session.activate(f.ids[3]);
  const errors = await f.session.acceptFiles([{ id: 'incoming', name: 'incoming.txt', path: '/incoming.txt', text: '' }], [],
    { protectedIds: [f.ids[3]] });
  assert.deepEqual(errors, [{ code: 'tabLimit', detail: 'incoming.txt' }]);
  assert.deepEqual(f.released, ['incoming']); assert.deepEqual([...f.session.entries.keys()], f.ids);
  assert.equal(f.session.activeId, f.ids[3]);
});

test('hiding or disconnecting groups releases only their automatic-close protection', async t => {
  const f = full(t);
  f.split.open(f.ids[0], 4);
  assert.equal(f.session.automaticCloseGuards.size, 1);
  f.split.disconnect(); assert.equal(f.session.automaticCloseGuards.size, 0);
  f.split.connect(); assert.equal(f.session.automaticCloseGuards.size, 1);
  f.split.setLayout('single'); await f.session.newDocumentWithCapacity();
  assert.deepEqual(f.released, [f.ids[0]]);
});

test('a clean welcome tab shown in another group is not replaced when a native file is accepted', async t => {
  const f = full(t);
  f.session.entries.get(f.ids[0]).metadata.welcome = true;
  f.split.open(f.ids[0], 4);
  assert.deepEqual(await f.session.acceptFiles([{ id: 'file', name: 'file.txt', path: '/file.txt', text: '' }]), []);
  assert.equal(f.session.entries.has(f.ids[0]), true);
  assert.equal(f.split.quaternaryId, f.ids[0]);
  assert.deepEqual(f.released, [f.ids[1]]); assert.equal(f.session.entries.size, MAX_TABS);
});
