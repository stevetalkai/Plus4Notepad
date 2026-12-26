import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildPreviewPalette, contrastRatio } from "./previewPalette.js";
import { applyPreviewTheme, previewPaletteForRoot } from "./previewTheme.js";
import { buildMarkdownExportDocument } from "../markdownPreview/core/exportHtml.js";
import { buildHtmlPreviewSrcDoc } from "../htmlPreview/htmlPreviewDocument.js";

function definition(background, foreground = "#ffffff") {
  return { base: "vs-dark", inherit: true, rules: [], colors: {
    "editor.background": background, "editor.foreground": foreground,
    "editorCursor.foreground": "#8855ff",
  } };
}

function rootFixture() {
  const properties = new Map();
  const events = [];
  return {
    dataset: {}, properties, events,
    ownerDocument: { defaultView: { Event } },
    dispatchEvent: event => events.push(event.type),
    style: {
      setProperty: (key, value) => properties.set(key, value),
      removeProperty: key => properties.delete(key),
    },
  };
}

test("custom background is exact, alpha is composited, and the original theme stays unchanged", () => {
  const source = definition("#183b2980");
  const before = structuredClone(source);
  assert.equal(buildPreviewPalette(definition("#183b29")).background, "#183b29");
  assert.equal(buildPreviewPalette(source, "light").background, "#8b9d94");
  assert.deepEqual(source, before);
});

test("preview text, syntax and link colors stay readable on all preview surfaces", () => {
  for (const background of ["#000000", "#ffffff", "#ff00ff", "#00ff00", "#777777", "#183b29", "#f9e4bb"]) {
    const source = definition(background, background);
    source.rules = ["comment", "string", "number", "keyword", "type"]
      .map(token => ({ token, foreground: background.slice(1) }));
    const palette = buildPreviewPalette(source);
    for (const key of ["foreground", "muted", "accent", "comment", "string", "keyword", "number", "title", "error"]) {
      for (const surface of ["background", "surface", "selected"]) {
        assert.ok(contrastRatio(palette[key], palette[surface]) >= 4.5, `${background}: ${key} on ${surface}`);
      }
    }
  }
});

test("readable custom syntax colors are reused by the preview", () => {
  const source = definition("#101010");
  source.rules = [{ token: "string", foreground: "88ee99" }];
  assert.equal(buildPreviewPalette(source).string, "#88ee99");
});

test("switching custom themes replaces colors and returning to a preset clears every override", () => {
  const root = rootFixture();
  applyPreviewTheme(root, definition("#183b29"), "dark");
  assert.equal(root.properties.get("--np-preview-background"), "#183b29");
  applyPreviewTheme(root, definition("#f9e4bb", "#302010"), "light");
  assert.equal(root.properties.get("--np-preview-background"), "#f9e4bb");
  assert.equal(root.dataset.customPreviewTheme, "true");
  applyPreviewTheme(root, undefined, "dark");
  assert.equal(root.properties.size, 0);
  assert.equal(root.dataset.customPreviewTheme, undefined);
  assert.equal(previewPaletteForRoot(root), undefined);
  assert.equal(root.events.length, 3);
});

test("repeated identical themes do not request unnecessary diagram rendering", () => {
  const root = rootFixture();
  applyPreviewTheme(root, definition("#183b29"), "dark");
  applyPreviewTheme(root, definition("#183b29"), "dark");
  assert.equal(root.events.length, 1);
});

test("changing the app preview palette does not change exported HTML or image references", async () => {
  const request = { text: '# Title\n\n![image](https://example.test/red.png)\n\n```js\nconst value = "same";\n```' };
  const before = await buildMarkdownExportDocument(request);
  const root = rootFixture();
  applyPreviewTheme(root, definition("#183b29"), "dark");
  const after = await buildMarkdownExportDocument(request);
  assert.equal(after, before);
  assert.match(after, /background: #fff/);
  assert.doesNotMatch(after, /np-preview|183b29/);
});

test("HTML preview retains author styles and color scheme declarations", () => {
  const html = '<!doctype html><html><head><style>body { background: pink; color-scheme: light dark; }</style></head><body><img src="red.png"></body></html>';
  const before = buildHtmlPreviewSrcDoc(html, "https://example.test/");
  applyPreviewTheme(rootFixture(), definition("#183b29"), "dark");
  assert.equal(buildHtmlPreviewSrcDoc(html, "https://example.test/"), before);
  assert.match(before, /background: pink; color-scheme: light dark;/);
  assert.doesNotMatch(before, /np-preview|183b29/);
});

test("preview CSS cannot target export documents, image elements or iframe color schemes", () => {
  for (const name of ["previewTheme.css", "previewThemeStructured.css", "previewThemeHTML.css"]) {
    const css = readFileSync(new URL(name, import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]+;/g, "");
    for (const [, selector, declarations] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      assert.match(selector.trim(), /^:root\[data-custom-preview-theme\] \.preview-shell(?:\s|$)/);
      assert.doesNotMatch(selector, /(^|[\s,>])(img|iframe|body|html)(?=[\s,.:#\[]|$)/);
      assert.doesNotMatch(declarations, /(?:^|;)\s*(?:filter|opacity|color-scheme)\s*:/);
    }
  }
});
