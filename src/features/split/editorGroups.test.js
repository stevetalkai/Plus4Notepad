import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../documents/documentTestSupport.js';
import { SplitEditors } from './SplitEditors.js';
import { EDITOR_ROLES } from './editorGroups.js';
import { editorGroupGridStyles, groupCountForLayout, editorGroupPairs, layoutShowingGroup,
  primaryEditorRatioFromHandleClientY, readStoredPrimaryEditorWidthRatio, writeStoredPrimaryEditorWidthRatio,
  PRIMARY_EDITOR_HEIGHT_RATIO_STORAGE_KEY } from './splitLayout.js';

function fixture() {
  const { session, id } = setup();
  const ids = [id, session.newDocument(), session.newDocument(), session.newDocument()];
  session.activate(id);
  const split = new SplitEditors(session); split.connect();
  const editors = EDITOR_ROLES.map((role, index) => {
    let model = session.getBuffer(ids[index]);
    const editor = { getModel: () => model, setModel: next => { model = next; }, focus() {} };
    split.onReady(role, editor); return editor;
  });
  return { session, split, ids, editors, dispose() { split.dispose(); session.dispose(); } };
}

test('four groups target their own document and returning to one group detaches views without closing or editing tabs', t => {
  const f = fixture(); t.after(() => f.dispose());
  for (let index = 1; index < 4; index++) assert.equal(f.split.open(f.ids[index], index + 1), true);
  assert.equal(f.split.layout, 'grid');
  EDITOR_ROLES.forEach((role, index) => {
    // Opening a pane detaches its previous view until React attaches the chosen model.
    f.editors[index].setModel(f.session.getBuffer(f.ids[index]));
    assert.equal(f.split.onFocus(role), true);
    assert.equal(f.split.resolveTarget().documentId, f.ids[index]);
    assert.equal(f.split.resolveTarget().editor, f.editors[index]);
  });
  const buffers = f.ids.map(id => f.session.getBuffer(id));
  assert.equal(f.split.setLayout('rows'), true); assert.equal(f.split.tertiaryId, null);
  assert.equal(f.split.focusedRole, 'primary');
  f.split.setLayout('single');
  assert.equal(f.session.entries.size, 4); assert.deepEqual(f.ids.map(id => f.session.getBuffer(id)), buffers);
  assert.ok(f.editors.slice(1).every(editor => editor.getModel() === null));
  assert.equal(f.split.resolveTarget(f.ids[3]).editor, null);
});

test('closing a document clears every group that shows it and never leaves a disposed command target', t => {
  const f = fixture(); t.after(() => f.dispose());
  for (let number = 2; number <= 4; number++) f.split.open(f.ids[1], number);
  f.editors.slice(1).forEach(editor => editor.setModel(f.session.getBuffer(f.ids[1])));
  f.split.onFocus('quaternary'); f.session.remove(f.ids[1]);
  assert.equal(f.split.layout, 'single'); assert.equal(f.split.focusedRole, 'primary');
  assert.equal(f.split.resolveTarget(f.ids[1]).model, null);
  assert.ok(f.editors.slice(1).every(editor => editor.getModel() === null));
});

test('empty layouts, next-group navigation and ratio persistence respect one-based group numbers and each axis', t => {
  const f = fixture(); t.after(() => f.dispose());
  f.split.setLayout('grid'); assert.equal(f.split.secondaryId, null);
  assert.equal(f.split.open('missing', 4), false); assert.equal(f.split.open(f.ids[0], 5), false);
  f.split.setLayout('single'); assert.equal(f.split.openNext(), true);
  assert.equal(f.split.layout, 'columns'); assert.equal(f.split.secondaryId, f.ids[0]);
  const data = new Map(), storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  writeStoredPrimaryEditorWidthRatio(storage, .31);
  writeStoredPrimaryEditorWidthRatio(storage, .68, PRIMARY_EDITOR_HEIGHT_RATIO_STORAGE_KEY);
  assert.equal(readStoredPrimaryEditorWidthRatio(storage), .31);
  assert.equal(readStoredPrimaryEditorWidthRatio(storage, PRIMARY_EDITOR_HEIGHT_RATIO_STORAGE_KEY), .68);
  assert.equal(primaryEditorRatioFromHandleClientY(150, { top: 50, height: 200 }), .5);
  assert.equal(primaryEditorRatioFromHandleClientY(999, { top: 50, height: 200 }), .75);
  assert.equal(groupCountForLayout('bogus'), 1); assert.equal(layoutShowingGroup('rows', 2), 'rows');
  assert.equal(layoutShowingGroup('rows', 4), 'grid');
  const grid = editorGroupGridStyles('grid', .31, .68);
  assert.deepEqual([grid.primary, ...grid.groups].map(s => [s.gridRow, s.gridColumn]), [['1','1'],['1','3'],['3','1'],['3','3']]);
  assert.deepEqual(editorGroupPairs('grid').map(p => [p.first,p.second]), [[1,2],[3,4],[1,3],[2,4]]);
});

test('only neighboring visible groups can swap; secondary pairs preserve the main tab and focused slot', t => {
  const f = fixture(); t.after(() => f.dispose());
  for (let number = 2; number <= 4; number++) f.split.open(f.ids[number - 1], number);
  f.editors.forEach((editor, index) => editor.setModel(f.session.getBuffer(f.ids[index])));
  f.split.onFocus('quaternary');
  const original = f.ids.map(id => f.session.getBuffer(id));
  assert.equal(f.split.swapPair(1, 4), false);
  assert.equal(f.split.swapPair(3, 4), true);
  assert.equal(f.session.activeId, f.ids[0]);
  assert.equal(f.split.tertiaryId, f.ids[3]); assert.equal(f.split.quaternaryId, f.ids[2]);
  assert.equal(f.split.focusedRole, 'quaternary');
  assert.equal(f.split.resolveTarget().editor, null); // Old view cannot edit the newly assigned document.
  f.editors[3].setModel(original[2]); assert.equal(f.split.flushFocus(), true);
  assert.equal(f.split.resolveTarget().documentId, f.ids[2]);
  assert.equal(f.split.swapPair(1, 3), true);
  assert.equal(f.session.activeId, f.ids[3]); assert.equal(f.split.tertiaryId, f.ids[0]);
  assert.equal(f.split.focusedRole, 'primary');
  assert.deepEqual(f.ids.map(id => f.session.getBuffer(id)), original);
  f.split.setLayout('columns'); assert.equal(f.split.pair(3, 4), null);
});
