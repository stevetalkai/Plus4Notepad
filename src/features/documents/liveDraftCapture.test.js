import test from 'node:test';
import assert from 'node:assert/strict';
import { DocumentSession } from './DocumentSession.js';
import { SessionPersistence } from './SessionPersistence.js';
import { annotationModel, editModel } from '../annotations/annotationTestSupport.js';
import { attachBufferFormatting } from '../editor/bufferFormatting.js';
import { documentText } from './formatOperations.js';

function fixture() {
  const requests = [], reads = [];
  const platform = { async saveOpenTabs(request) { requests.push(request); },
    async saveDocument(request) { requests.push(request); return { ...request, path: `C:/${request.id}.txt`, version: 'v2' }; } };
  const session = new DocumentSession({ platform, createBuffer: file => {
    const model = attachBufferFormatting(annotationModel(file.text), file), serialize = model.serializeText;
    model.serializeText = eol => { reads.push(file.id); return serialize(eol); }; return model;
  } });
  session.recoveryReady = true; session.recoveryEpoch = 'renderer';
  const persistence = new SessionPersistence(session);
  for (const id of ['left', 'right']) session.add({ id, name: `${id}.txt`, path: `C:/${id}.txt`, text: `${id}\r\n`,
    encoding: 'utf-16le', bom: true, version: 'v1' });
  return { session, persistence, platform, requests, reads,
    edit(id, text) { const model = session.getBuffer(id); editModel(model, model.getFullModelRange(), text); },
    dispose() { persistence.dispose(); session.dispose(); } };
}

test('native recovery sends only changed file bodies and never reads unchanged or clean models', async () => {
  const f = fixture(); try {
    await f.persistence.flush(); assert.equal(f.requests[0].items[0].draft.kind, 'saved'); assert.deepEqual(f.reads, []);
    f.edit('left', 'latest edit\r\n'); await f.persistence.flush();
    assert.equal(f.requests[1].items[0].draft.text, 'latest edit\r\n');
    assert.equal('draft' in f.requests[1].items[1], false); assert.deepEqual(f.reads, ['left']);
    await f.persistence.flush(); assert.equal(f.requests[2].items.every(item => !('draft' in item)), true);
    assert.deepEqual(f.reads, ['left']);
    f.session.togglePin('right'); await f.persistence.flush(); assert.deepEqual(f.reads, ['left']);
    await f.session.getBuffer('left').undo(); await f.persistence.flush();
    assert.equal(f.requests.at(-1).items[0].draft.kind, 'saved'); assert.deepEqual(f.reads, ['left']);
  } finally { f.dispose(); }
});

test('a failed native mirror is retried with its body and only an acknowledgement advances the delta cache', async () => {
  const f = fixture(); try {
    await f.persistence.flush(); f.edit('right', 'retry this');
    f.platform.saveOpenTabs = async request => { f.requests.push(request); throw { code: 'session' }; };
    await f.persistence.flush(); assert.equal(f.session.persistenceWarning, 'session');
    f.platform.saveOpenTabs = async request => f.requests.push(request);
    await f.persistence.flush();
    assert.equal(f.requests.at(-1).items[1].draft.text, 'retry this'); assert.equal(f.session.persistenceWarning, null);
    await f.persistence.flush(); assert.equal('draft' in f.requests.at(-1).items[1], false);
  } finally { f.dispose(); }
});

test('restored disk drafts retain their native baseline, encoding, BOM and undoable newline change', async () => {
  const f = fixture(); try {
    f.session.add({ id: 'recovered', name: 'file.txt', path: 'C:/file.txt', text: 'new\ncontent\n',
      savedText: 'old\r\ncontent\r\n', eol: 'LF', encoding: 'gbk', bom: false, version: 'v1' });
    const entry = f.session.entries.get('recovered');
    assert.equal(entry.metadata.dirty, true); assert.equal(documentText(entry), 'new\ncontent\n');
    assert.equal(entry.metadata.encoding, 'gbk'); assert.equal(entry.metadata.bom, false);
    await entry.buffer.undo(); assert.equal(documentText(entry), 'old\r\ncontent\r\n');
    assert.equal(entry.metadata.dirty, false); assert.equal(entry.metadata.eol, 'CRLF');
    await entry.buffer.redo(); assert.equal(entry.metadata.dirty, true); assert.equal(documentText(entry), 'new\ncontent\n');
  } finally { f.dispose(); }
});

test('manual and automatic saves attach the captured revision so old mirrored text cannot undo the completed save', async () => {
  const f = fixture(); try {
    f.edit('left', 'save this snapshot'); const revision = f.session.entries.get('left').metadata.revision;
    await f.session.save('left');
    assert.deepEqual(f.requests[0].recovery, { epoch: 'renderer', revision });
    await f.persistence.flush(); assert.equal(f.requests.at(-1).items[0].draft.kind, 'saved');
    assert.equal(f.requests.at(-1).items[0].draft.version, 'v2');
    f.edit('right', 'auto save snapshot');
    f.platform.autoSaveDocument = async request => { f.requests.push(request); return { document: { ...request, path: 'C:/right.txt', version: 'v3' } }; };
    await f.session.save('right', { automatic: true });
    assert.equal(f.requests.at(-1).recovery.epoch, 'renderer');
    assert.equal(f.requests.at(-1).recovery.revision, f.session.entries.get('right').metadata.revision);
  } finally { f.dispose(); }
});
