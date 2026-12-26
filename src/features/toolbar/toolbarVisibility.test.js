import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { transform } from 'esbuild';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import * as visibility from './toolbarVisibility.js';
import { TOOLBAR_GROUPS } from './toolbarItems.js';
import { normalizeAppearance, patchAppearance, readAppearance, writeAppearance } from '../layout/appearancePreferences.js';
import { t } from '../../i18n/zh-Hans.js';

const { TOOLBAR_ITEMS, ESSENTIALS_HIDDEN, normalizeToolbarHidden, toolbarItemVisible, toolbarIsCompact, toggleCompactToolbar } = visibility;
const none = () => null;
const CompareMenu = none, ScriptPinnedToolbar = () => null;
async function load(url, overrides = {}) {
  const module = { exports: {} }, source = await readFile(new URL(url, import.meta.url), 'utf8');
  const code = (await transform(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' })).code;
  vm.runInNewContext(code, { module, exports: module.exports, require(path) {
    if (path === 'react') return React;
    if (path === 'react/jsx-runtime') return jsx;
    if (path.endsWith('zh-Hans.js')) return { t };
    if (path.endsWith('toolbarVisibility.js')) return visibility;
    return overrides[path] ?? new Proxy({}, { get: () => none });
  } });
  return module.exports;
}
const { Toolbar } = await load('../../components/Toolbar.jsx', {
  '../features/toolbar/toolbarItems.js': { TOOLBAR_GROUPS },
  './CompareMenu.jsx': { CompareMenu }, '../features/scripts/ScriptPinnedToolbar.jsx': { ScriptPinnedToolbar },
});
const { ToolbarVisibilitySettings } = await load('./ToolbarVisibilitySettings.jsx');
const collect = root => {
  const result = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    result.push(node); React.Children.toArray(node.props?.children).forEach(visit);
  }
  visit(root); return result;
};

test('old settings and future buttons are visible; invalid hidden IDs cannot hide fixed settings/about', () => {
  const old = normalizeAppearance({ theme: 'dark', fontSize: 20 });
  assert.deepEqual(old.toolbarHiddenItems, []);
  for (const { action } of TOOLBAR_ITEMS) assert.equal(toolbarItemVisible(old, action), true);
  assert.deepEqual(normalizeToolbarHidden(['symbols', 'symbols', null, 'unknown', 'settings', 'about']), ['symbols']);
  assert.equal(toolbarItemVisible({ toolbarHiddenItems: ['settings', 'future'] }, 'settings'), true);
  assert.equal(toolbarItemVisible({ toolbarHiddenItems: ['settings', 'future'] }, 'future'), true);
});

test('checkbox changes persist after restart without replacing unrelated editor preferences', () => {
  let saved;
  const storage = { setItem: (_key, value) => { saved = value; }, getItem: () => saved };
  let appearance = normalizeAppearance({ theme: 'dark', fontSize: 19, tabSize: 3 });
  const root = ToolbarVisibilitySettings({ appearance, update: patch => { appearance = patchAppearance(appearance, patch); } });
  const checkbox = collect(root).find(node => node.type === 'label' && React.Children.toArray(node.props.children).includes(t('app.symbols')));
  collect(checkbox).find(node => node.type === 'input').props.onChange({ target: { checked: false } });
  assert.equal(toolbarItemVisible(appearance, 'goto-symbol'), false);
  assert.equal(writeAppearance(storage, appearance), true);
  const restored = readAppearance(storage);
  assert.equal(restored.fontSize, 19); assert.equal(restored.tabSize, 3); assert.equal(restored.theme, 'dark');
  assert.equal(toolbarItemVisible(restored, 'goto-symbol'), false);
});

test('actual toolbar hides configured controls, keeps settings/about and pinned runs, and removes empty groups', () => {
  const root = Toolbar({ appearance: { toolbarHiddenItems: TOOLBAR_ITEMS.map(item => item.id) }, onAction: none,
    scripts: { pinnedPlugins: [{ id: 'pinned' }] } });
  const tree = collect(root), buttons = tree.filter(node => node.type === 'button');
  assert.deepEqual(buttons.map(node => node.props['aria-label']), [t('app.settings'), t('app.about')]);
  assert.ok(tree.some(node => node.type === ScriptPinnedToolbar && node.props.plugins[0]?.id === 'pinned'));
  for (const group of tree.filter(node => node.props?.className === 'toolbar-group')) assert.ok(React.Children.toArray(group.props.children).length);
});

test('hiding diff and script buttons keeps their active close actions reachable', () => {
  const tree = collect(Toolbar({ appearance: { toolbarHiddenItems: ['diff', 'scriptWindow'] }, onAction: none,
    comparison: {}, scripts: { panel: { open: true } } }));
  assert.ok(tree.some(node => node.type === CompareMenu && node.props.comparison));
  assert.ok(tree.some(node => node.type === 'button' && node.props['aria-label'] === t('app.scripts')));
});

test('settings essentials and show-all presets affect only visibility and reflect the source catalog', () => {
  let appearance = normalizeAppearance({ fontSize: 18 });
  const update = patch => { appearance = patchAppearance(appearance, patch); };
  let tree = collect(ToolbarVisibilitySettings({ appearance, update }));
  tree.find(node => node.type === 'button' && node.props.children === t('app.toolbar.essentials')).props.onClick();
  assert.deepEqual(appearance.toolbarHiddenItems, [...ESSENTIALS_HIDDEN]); assert.equal(appearance.fontSize, 18);
  for (const item of TOOLBAR_ITEMS) assert.equal(toolbarItemVisible(appearance, item.action), item.essential);
  tree = collect(ToolbarVisibilitySettings({ appearance, update }));
  tree.find(node => node.type === 'button' && node.props.children === t('app.toolbar.show_all')).props.onClick();
  assert.deepEqual(appearance.toolbarHiddenItems, []); assert.equal(appearance.fontSize, 18);
});

test('compact toggle restores the exact customized toolbar even across restart and marks the tip seen', () => {
  let saved;
  const storage = { setItem: (_key, value) => { saved = value; }, getItem: () => saved };
  const original = normalizeAppearance({ toolbarHiddenItems: ['symbols', 'scriptList'], fontSize: 21 });
  const compact = patchAppearance(original, toggleCompactToolbar(original));
  assert.equal(toolbarIsCompact(compact), true); assert.equal(compact.toolbarCompactTipSeen, true);
  assert.deepEqual(compact.toolbarHiddenBeforeCompact, ['scriptList', 'symbols']);
  writeAppearance(storage, compact);
  const restarted = readAppearance(storage), restored = patchAppearance(restarted, toggleCompactToolbar(restarted));
  assert.deepEqual(restored.toolbarHiddenItems, original.toolbarHiddenItems);
  assert.equal(restored.toolbarHiddenBeforeCompact, null); assert.equal(restored.fontSize, 21);
});

test('manual essentials without a saved snapshot restore all; corrupt snapshots cannot hide fixed or future buttons', () => {
  const compact = normalizeAppearance({ toolbarHiddenItems: ESSENTIALS_HIDDEN, toolbarHiddenBeforeCompact: 'invalid' });
  assert.deepEqual(toggleCompactToolbar(compact).toolbarHiddenItems, []);
  const damaged = normalizeAppearance({ toolbarHiddenBeforeCompact: ['symbols', 'unknown', 'settings'], toolbarCompactTipSeen: 'yes' });
  assert.deepEqual(damaged.toolbarHiddenBeforeCompact, ['symbols']); assert.equal(damaged.toolbarCompactTipSeen, false);
  assert.equal(toolbarIsCompact({ toolbarHiddenItems: [...ESSENTIALS_HIDDEN].reverse() }), true);
  assert.equal(toolbarIsCompact({ toolbarHiddenItems: ESSENTIALS_HIDDEN.slice(1) }), false);
});
