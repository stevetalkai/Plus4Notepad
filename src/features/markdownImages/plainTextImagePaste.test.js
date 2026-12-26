import test from 'node:test';
import assert from 'node:assert/strict';
import { DocumentSession } from '../documents/DocumentSession.js';
import { SplitEditors } from '../split/SplitEditors.js';
import { EDITOR_ROLES } from '../split/editorGroups.js';
import { annotationModel } from '../annotations/annotationTestSupport.js';
import { MarkdownImageController } from './MarkdownImageController.js';

const view = { kind: 'edit', sessionId: 'image-session' };
const range = { startLineNumber: 1, startColumn: 5, endLineNumber: 1, endColumn: 5 };

function fixture(t, { group = 1, path = null, text = '', answer = 'ok', save = true, language = 'plaintext' } = {}) {
  const saves = [], reads = [], dialogs = [], notices = [], previews = [];
  const platform = {
    releaseDocument: async () => {}, listRecentDocuments: async () => ({ documents: [] }),
    readClipboardText: async () => ({ text }),
    readMarkdownClipboardImage: async request => { reads.push(request); return request.saved ? view : { kind: 'unsaved' }; },
    saveDocument: async request => {
      saves.push(request);
      return save ? { path: '/own/converted.md', name: 'converted.md', encoding: 'utf-8', version: 'saved' } : null;
    },
    saveMarkdownImageEdit: async request => ({ kind: 'inserted', markdown: '![pasted](converted.assets/image.png)',
      count: 1, assetDirectoryName: 'converted.assets', request }),
    cancelMarkdownImageEdit: async () => {},
  };
  const session = new DocumentSession({ createBuffer: file => annotationModel(file.text, file.id), platform });
  session.add({ id: 'main', name: 'main.txt', path: '/own/main.txt', text: 'MAIN' });
  session.add({ id: 'source', name: 'draft.txt', path, text: 'body' });
  session.getBuffer('main').requestedLanguage = 'plaintext'; session.getBuffer('source').requestedLanguage = language;
  session.activate(group === 1 ? 'source' : 'main');
  const split = new SplitEditors(session); split.connect();
  if (group > 1) split.open('source', group);
  const role = EDITOR_ROLES[group - 1];
  const editor = { model: session.getBuffer('source'), getModel() { return this.model; }, setModel(model) { this.model = model; },
    getSelection: () => range, getSelections: () => [range], pushUndoStop() { this.model.pushStackElement(); },
    executeEdits(_source, edits) { this.model.pushEditOperations([], edits, () => null); return true; }, focus() {} };
  split.onReady(role, editor); split.onFocus(role);
  const controller = new MarkdownImageController({ session, split, platform, translate: key => key,
    show: async request => { dialogs.push(request); return answer; },
    setMarkdownLanguage: target => { target.model.preferredLanguage = 'markdown'; target.model.requestedLanguage = 'markdown'; },
    onConverted: target => { if (split.layout === 'single') previews.push(target.documentId); },
    notify: key => notices.push(key) });
  t.after(() => { controller.dispose(); split.dispose(); session.dispose(); });
  return { controller, session, split, editor, saves, reads, dialogs, notices, previews, platform, model: session.getBuffer('source') };
}

for (const group of [1, 2, 3, 4]) {
  test(`group ${group} converts, saves and inserts into the same source while preserving the primary document`, async t => {
    const f = fixture(t, { group });
    assert.equal(await f.controller.pasteImage({ editor: f.editor }), true);
    assert.equal(f.dialogs[0].title, 'app.paste_image_convert_markdown_title');
    assert.deepEqual(f.saves.map(({ id, text, name, saveAs }) => ({ id, text, name, saveAs })),
      [{ id: 'source', text: 'body', name: 'draft.md', saveAs: true }]);
    assert.deepEqual(f.reads, [{ documentId: 'source', saved: false }, { documentId: 'source', saved: true }]);
    assert.equal(f.model.requestedLanguage, 'markdown');
    assert.equal(f.controller.getSnapshot().edit.target.documentId, 'source');
    assert.deepEqual(f.previews, group === 1 ? ['source'] : []);
    await f.controller.save({ quarterTurns: 0, crop: null });
    assert.equal(f.model.getValue(), 'body![pasted](converted.assets/image.png)');
    await f.model.undo(); assert.equal(f.model.getValue(), 'body');
    assert.equal(f.session.getBuffer('main').getValue(), 'MAIN');
    assert.equal(f.session.activeId, group === 1 ? 'source' : 'main');
  });
}

for (const scenario of ['decline', 'cancel-save', 'saved-txt', 'mixed-text']) {
  test(`${scenario} keeps the plain document and does not open the image editor`, async t => {
    const f = fixture(t, { group: 4, answer: scenario === 'decline' ? 'cancel' : 'ok',
      save: scenario !== 'cancel-save', path: scenario === 'saved-txt' ? '/own/source.txt' : null,
      text: scenario === 'mixed-text' ? 'copied from Excel' : '' });
    assert.equal(await f.controller.pasteImage({ editor: f.editor }), scenario !== 'mixed-text');
    assert.equal(f.model.requestedLanguage, 'plaintext'); assert.equal(f.model.getValue(), 'body');
    assert.equal(f.controller.getSnapshot().edit, null); assert.deepEqual(f.previews, []);
    assert.equal(f.saves.length, scenario === 'cancel-save' ? 1 : 0);
    assert.equal(f.dialogs.length, ['saved-txt', 'mixed-text'].includes(scenario) ? 0 : 1);
    assert.equal(f.session.entries.get('source').metadata.path, scenario === 'saved-txt' ? '/own/source.txt' : null);
  });
}

test('a focused saved Markdown group opens its own image session without touching or saving the primary', async t => {
  const f = fixture(t, { group: 4, path: '/own/notes.md', language: 'markdown' });
  await f.controller.pasteImage({ editor: f.editor });
  assert.deepEqual(f.reads, [{ documentId: 'source', saved: true }]);
  assert.equal(f.controller.getSnapshot().edit.target.role, 'quaternary');
  assert.equal(f.saves.length, 0); assert.equal(f.dialogs.length, 0);
});

test('moving focus during the conversion prompt keeps the captured source, and editing it cancels conversion', async t => {
  const f = fixture(t, { group: 4 });
  f.controller.show = async () => { f.split.focusedRole = 'primary'; return 'ok'; };
  await f.controller.pasteImage({ editor: f.editor });
  assert.equal(f.saves[0].id, 'source');
  assert.equal(f.controller.getSnapshot().edit.target.documentId, 'source');
  f.controller.cancelEdit();
  const changed = fixture(t, { group: 4 });
  changed.controller.show = async () => { changed.model.setValue('typed meanwhile'); return 'ok'; };
  await changed.controller.pasteImage({ editor: changed.editor });
  assert.equal(changed.saves.length, 0); assert.equal(changed.model.getValue(), 'typed meanwhile');
  assert.equal(changed.model.requestedLanguage, 'plaintext');
});

test('a detached or disposed image controller never starts conversion or save', async t => {
  const f = fixture(t, { group: 4 });
  f.editor.setModel(null);
  assert.equal(await f.controller.pasteImage({ editor: f.editor }), false);
  assert.equal(f.reads.length, 0);
  f.editor.setModel(f.model);
  f.controller.show = async () => { f.controller.dispose(); return 'ok'; };
  assert.equal(await f.controller.pasteImage({ editor: f.editor }), true);
  assert.equal(f.saves.length, 0);
});
