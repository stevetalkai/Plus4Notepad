import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, deferred, settle } from './markdownPreviewTestSupport.js';
import { applyPreviewTheme } from '../preview/previewTheme.js';

const definition = background => ({ colors: { 'editor.background': background, 'editor.foreground': '#FFFFFF' }, rules: [] });
const root = () => ({ dataset: {}, style: { setProperty() {}, removeProperty() {} } });

test('theme repaint keeps rendered Markdown nodes and scroll position', async t => {
  const calls = [], f = fixture(t, { renderer: { renderMermaidDiagrams: async (node, options) => calls.push({ node, options }) } });
  f.controller.themeRoot = root();
  applyPreviewTheme(f.controller.themeRoot, definition('#183b29'), 'dark');
  await f.controller.refresh();
  const rendered = f.preview.children[0]; f.preview.scrollTop = 340;
  applyPreviewTheme(f.controller.themeRoot, definition('#382919'), 'dark');
  await f.controller.repaintDiagrams();
  assert.equal(f.preview.children[0], rendered);
  assert.equal(f.preview.scrollTop, 340);
  assert.equal(calls.at(-1).node, f.preview);
  assert.equal(calls.at(-1).options.palette.background, '#382919');
  assert.equal(calls.at(-1).options.repaint, true);
  const before = calls.length;
  f.controller.dispose(); await f.controller.repaintDiagrams();
  assert.equal(calls.length, before);
});

test('theme changed during initial diagram rendering is repainted before stage commit', async t => {
  const wait = deferred(), calls = [];
  const f = fixture(t, { renderer: { renderMermaidDiagrams: async (stage, options) => {
    calls.push(options.palette.background);
    if (calls.length === 1) await wait.promise;
    stage.diagramColor = options.palette.background;
  } } });
  f.controller.themeRoot = root();
  applyPreviewTheme(f.controller.themeRoot, definition('#183b29'), 'dark');
  const rendering = f.controller.refresh(); await settle();
  assert.equal(f.preview.children[0].className, 'markdown-preview-rendered markdown-preview-staging');
  applyPreviewTheme(f.controller.themeRoot, definition('#382919'), 'dark');
  wait.resolve(); await rendering;
  assert.deepEqual(calls, ['#183b29', '#382919']);
  assert.equal(f.preview.children[0].diagramColor, '#382919');
  assert.equal(f.preview.dataset.previewCurrent, 'true');
});
