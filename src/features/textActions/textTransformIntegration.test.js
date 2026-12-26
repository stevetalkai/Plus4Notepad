import test from 'node:test';
import assert from 'node:assert/strict';
import { annotationModel } from '../annotations/annotationTestSupport.js';
import { Selection } from 'monaco-editor/esm/vs/editor/common/core/selection.js';
import { MenuId, MenuRegistry } from 'monaco-editor/esm/vs/platform/actions/common/actions.js';
import { runTextTransformCommand } from './textTransformCommands.js';
import { installEditorTextTransformMenu } from './editorTextTransformMenu.js';
import { TEXT_TRANSFORMS } from './applyTextTransform.js';
import { TEXT_TRANSFORM_GROUPS } from './textTransformCatalog.js';
import { getLocalePreference, setLocale } from '../../i18n/localeStore.js';
import { LOCALE_RESOURCES } from '../../i18n/resources.js';

let sequence = 0;
function fixture(text = 'user_name') {
  const model = annotationModel(text), notices = [], writes = [], actions = new Map();
  let current = model, selections = [new Selection(1, 1, 1, text.length + 1)];
  const editorId = `text-transform-test-${++sequence}`;
  const editor = {
    getId: () => editorId, getModel: () => current,
    getRawOptions: () => ({ readOnly: false }), getSelections: () => selections,
    setModel: value => { current = value; },
    pushUndoStop: () => model.pushStackElement(),
    executeEdits: (_source, edits, compute) => {
      model.pushEditOperations(selections, edits, inverse => {
        selections = compute(inverse).map(value => Selection.liftSelection(value)); return selections;
      });
      return true;
    },
    addAction: descriptor => {
      actions.set(descriptor.id, descriptor);
      return { dispose: () => actions.delete(descriptor.id) };
    },
  };
  const entry = { buffer: model, metadata: {} };
  const session = { entries: new Map([['document', entry]]), platform: {
    async writeClipboardText(payload) { writes.push(payload); },
  }, promoted: [], startEditing(id) { this.promoted.push(id); } };
  return { model, editor, session, entry, actions, notices, writes,
    run: transform => runTextTransformCommand({ id: `text-transform:${transform}`, session, documentId: 'document', editor,
      notify: (...args) => notices.push(args) }),
    dispose: () => model.dispose() };
}

test('conversion edits the captured pane model and is undone/redone as one operation', async () => {
  const left = fixture('left'), right = fixture();
  try {
    await right.run('camelCase');
    assert.equal(right.model.getValue(), 'userName'); assert.equal(left.model.getValue(), 'left');
    assert.deepEqual(right.session.promoted, ['document']);
    await right.model.undo(); assert.equal(right.model.getValue(), 'user_name');
    await right.model.redo(); assert.equal(right.model.getValue(), 'userName');
    await right.run('snakeCase'); assert.equal(right.model.getValue(), 'user_name', 'converted text remains selected');
  } finally { left.dispose(); right.dispose(); }
});

test('native clipboard acknowledgement precedes copied notice and failures preserve document text', async () => {
  const f = fixture('abc');
  try {
    await f.run('copySHA256');
    assert.deepEqual(f.writes, [{ text: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }]);
    assert.equal(f.notices[0][0], 'app.copied_to_clipboard'); assert.equal(f.model.getValue(), 'abc');
    f.notices.length = 0; f.session.platform.writeClipboardText = async () => { throw { code: 'clipboardWrite' }; };
    await assert.rejects(f.run('copyMD5'), error => error.code === 'clipboardWrite');
    assert.equal(f.notices.length, 0); assert.equal(f.model.getValue(), 'abc');
  } finally { f.dispose(); }
});

test('invalid input, read-only files, busy saves and stale pane bindings never mutate text', async () => {
  const f = fixture('bad!');
  try {
    await f.run('base64Decode'); assert.equal(f.notices.at(-1)[0], 'app.text_transform.failed');
    f.entry.metadata.readOnlyInEditor = true;
    await f.run('upperCase'); assert.equal(f.notices.at(-1)[0], 'app.text_transform.read_only');
    await f.run('copyMD5'); assert.equal(f.writes.length, 1, 'hash is available for read-only text');
    f.entry.metadata.readOnlyInEditor = false; f.entry.metadata.saving = true;
    await assert.rejects(f.run('upperCase'), error => error.code === 'documentBusy');
    f.entry.metadata.saving = false; f.editor.setModel(null);
    await assert.rejects(f.run('upperCase'), error => error.code === 'editorUnavailable');
    assert.equal(f.model.getValue(), 'bad!');
  } finally { f.dispose(); }
});

test('all 28 commands occur once in four pane-scoped submenus; locale refresh and disposal revoke callbacks', async () => {
  const previous = getLocalePreference(); setLocale('en');
  const f = fixture(), calls = [], remove = installEditorTextTransformMenu(f.editor, id => calls.push(id));
  try {
    const ids = TEXT_TRANSFORM_GROUPS.flatMap(group => group.sections.flat());
    assert.deepEqual([...ids].sort(), Object.keys(TEXT_TRANSFORMS).sort());
    assert.equal(f.actions.size, 28);
    const owns = item => item.submenu?.id.startsWith('notepad.text-transform.') && item.when.serialize().includes(f.editor.getId());
    const menus = MenuRegistry.getMenuItems(MenuId.EditorContext).filter(owns);
    assert.equal(menus.length, 4);
    for (const menu of menus) {
      assert.ok(menu.when.serialize().includes(f.editor.getId()));
      for (const item of MenuRegistry.getMenuItems(menu.submenu).filter(item => item.when.serialize().includes(f.editor.getId()))) {
        assert.ok(item.command.id.startsWith(`${f.editor.getId()}:`));
        assert.doesNotMatch(item.command.precondition?.serialize() ?? '', /editorTextFocus/,
          'a submenu stays enabled after it takes keyboard focus from the text');
      }
    }
    const old = f.actions.get('notepad.text-transform.upperCase');
    old.run(); assert.deepEqual(calls, ['text-transform:upperCase']);
    setLocale('zh-Hans'); old.run(); assert.equal(calls.length, 1);
    assert.equal(f.actions.get('notepad.text-transform.upperCase').label, '大写');
    assert.match(f.actions.get('notepad.text-transform.base64Decode').precondition, /editorHasSelection/);
    assert.doesNotMatch(f.actions.get('notepad.text-transform.copyMD5').precondition, /editorReadonly/);
    assert.doesNotMatch(f.actions.get('notepad.text-transform.sortAscending').precondition, /editorHasSelection/);
    const current = f.actions.get('notepad.text-transform.upperCase'); remove(); current.run();
    assert.equal(calls.length, 1); assert.equal(f.actions.size, 0);
    assert.equal(MenuRegistry.getMenuItems(MenuId.EditorContext).filter(owns).length, 0);
  } finally { remove(); f.dispose(); setLocale(previous); }
});

test('all imported command labels and notices have complete translations and named parameters', () => {
  for (const table of Object.values(LOCALE_RESOURCES)) {
    for (const group of TEXT_TRANSFORM_GROUPS) assert.ok(table[`app.text_transform.group.${group.id}`]);
    for (const id of Object.keys(TEXT_TRANSFORMS).filter(id => !['camelCase', 'snakeCase', 'kebabCase', 'constantCase'].includes(id))) {
      assert.ok(table[`app.text_transform.${id}`]);
    }
    for (const kind of ['failed', 'read_only', 'too_large', 'unchanged']) assert.match(table[`app.text_transform.${kind}`], /\{transform\}/);
  }
});
