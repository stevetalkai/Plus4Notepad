# Plus4Notepad

**English** · [简体中文](README.zh-CN.md) · [Build from source](#development)

**Plus4Notepad** (also known as **notePad++++**) is a text editor for macOS, Windows, and Linux. Search a 1 GB log, edit a column in one pass, or compare two drafts side by side. This repository contains the **free, open-source Windows and Linux edition**.

## Downloads

[**Windows · Microsoft Store**](https://apps.microsoft.com/detail/9N846KDHB6X3)　·　[**Linux amd64 · DEB preview**](https://github.com/stevetalkai/Plus4Notepad/releases/tag/v0.1.0-deb.1)　·　[**Mac App Store**](https://apps.apple.com/us/app/notepad-code-markdown/id6759166160?pt=118772193&ct=gh_readme_en_direct&mt=12)　·　[China mainland store](https://apps.apple.com/cn/app/id6759166160?pt=118772193&ct=gh_readme_en_direct&mt=12)

## Features

<a href="https://notepad-plus-plus-mac.com/github/readme-en/#mac-features">
  <picture>
    <source media="(max-width: 720px)" srcset="docs/tour/en-compact.webp">
    <img src="docs/tour/en.webp" width="960" alt="Ten Mac features including tabs, column editing, 1 GB log search, Markdown and HTML previews, four panes, file comparison, CSV editing, JSON browsing, and batch scripts (Pro)">
  </picture>
</a>

[Open the interactive Mac tour](https://notepad-plus-plus-mac.com/github/readme-en/#mac-features). Running a script across a folder on Mac requires Pro or an active trial.

<details>
<summary>Try the 10 Mac examples</summary>

| In the Mac app | Try it |
| --- | --- |
| Workspace & tabs | Open the project folder and switch from a JSON file to a SQL script without leaving the window. |
| Column editing | Select the aligned `PENDING` entries and type `CHECKED` once. |
| Search a log | In the 1 GB sample, find `END-1GB-OK` on line 10,000,000. |
| Markdown | Follow a heading from its source to the live preview. |
| HTML | Edit the heading on the left and watch the page update on the right. |
| Four panes | Keep a checklist and notes above two editable drafts. |
| Compare files | Spot the interval that changed from `60` to `15`. |
| CSV | Double-click a temperature in the table and press Return to update the source. |
| JSON | Copy the value `North Bay` or its path `$.station.name`. |
| Batch scripts · Pro | Preview which files a script would change before writing anything. |

</details>

### Free edition for Windows and Linux

<picture>
  <source media="(max-width: 720px)" srcset="docs/tour/javascript-en-compact.webp">
  <img src="docs/tour/javascript-en.webp" width="960" alt="JavaScript automation. Choose from 46 built-in scripts or write your own. Preview PENDING changing to CHECKED before applying it.">
</picture>

<details>
<summary>Try a JavaScript rule that changes PENDING to CHECKED</summary>

The free edition includes 46 scripts for tasks such as removing duplicate lines, extracting URLs, and formatting JSON. To adapt one, select it and choose **Copy as My Script**.

Type `PAC-103 PENDING` in a new document. Open **Scripts**, paste this example into an empty script draft, and run it.

```js
function run(ctx) {
  const text = ctx.text.replace(/\bPENDING\b/g, "CHECKED")
  return { mode: "transform", transform: { text } }
}
```

In **Script Change Preview**, check that `PAC-103 PENDING` becomes `PAC-103 CHECKED`. The ID stays the same. Apply the change when you are ready.

</details>

- **Search and replace** across a folder. Review matches before writing. The editor backs up the files it changes.
- **Compare files side by side.** Check a draft against a saved version or the clipboard. Choose **Grid (2 × 2)** to edit four documents in one window.
- **Search and edit large files.** Find a line in a log or text file up to 2 GiB and save an edited copy.
- **Edit CSV and TSV files.** Double-click to edit cells for free up to 32 MiB. Larger files require Pro for direct cell editing. Browsing tables, editing source text, and making basic charts stay free.
- **Chart your data.** Select **Chart** to compare order counts, total sales, or average order value by city. Sort, label, or expand a bar, line, or pie chart.
- **Preview Markdown and HTML** beside the source. Check headings, tables, and diagrams as you type.
- **Read from a floating teleprompter.** Start at the cursor, use a selection, or read the whole document. Set a countdown and adjust the scrolling speed.

<details>
<summary>Ubuntu screenshot, file limits, and more free features</summary>

Expand `settings` in the JSON tree to check the retry count and timeout beside the source.

![Ubuntu edition showing config.json beside a JSON tree with 5 retries and a 45-second timeout](docs/screenshots/ubuntu-json-preview.webp)

The DEB preview was tested on Ubuntu 24.04 LTS and Debian 13. On Windows, right-click a folder in File Explorer to open a workspace. On Linux, select the editor in the folder’s **Open With** menu.

- **Large files.** Chunked reading starts at 16 MiB for `.log` files and above 32 MiB for other text files. You can still search, edit, save a copy, and split the view. Some previews are limited.
- **Tabs and recovery.** Open up to 100 tabs and pin files. The editor keeps a history copy before saving a regular file and saves drafts on normal exit. You may lose recent edits after a crash.
- **Encodings.** Choose UTF-8, UTF-16, GBK, GB18030, Big5, Shift-JIS, or another supported encoding. You can change line endings and review external changes before saving.
- **Workspaces.** Use the on-demand file tree and Quick Open to find files, bookmark a line, search a subfolder, or check the history of folder replacements. Log highlighting distinguishes `ERROR`, `WARN`, and `INFO`.
- **Scripts.** Use the built-in text tools or write JavaScript. Scripts run in a separate process without file or network access. Confirm the result before applying it to your document.
- **Structured data.** Browse a JSON tree, format and search JSON, JSONC, and JSON5, check YAML syntax, validate XML, or inspect SQL statements.
- **Markdown and HTML.** Jump from the table of contents to a heading, edit tables and links, insert images, or render Mermaid diagrams. Use the structure panel to navigate HTML.
- **Teleprompter.** Choose lyrics, speech, or continuous scrolling. On Windows, optional global playback shortcuts work only while the teleprompter is open.
- **Code.** Makefile and CMake editing includes highlighting, folding, indentation, and symbol navigation. Context menus also provide four groups of text transformations.
- **Export.** Print or export to HTML, PDF, or a long image. The free edition adds a watermark to PDFs and long images.
- **Optional AI tools.** Translation, summaries, writing suggestions, and code explanations send the selection or current document to the provider you configure. Its pricing applies.
- **Interface.** Choose from 11 languages, light and dark themes, and a compact or custom toolbar. Use focus mode, snippets, and the command palette.

</details>

### On a Mac

[Mac overview](https://notepad-plus-plus-mac.com/github/readme-en/) · [Notepad++ shortcuts and examples for Mac](https://notepad-plus-plus-mac.com/github/readme-en/guide/?utm_source=github&utm_medium=referral&utm_campaign=notepad_for_mac&utm_content=readme_en) · [Download the five sample files](https://notepad-plus-plus-mac.com/samples/notepad-mac-feature-demo.zip)

The Mac app is an independent alternative to Notepad++. It is free to download with optional Pro features.

<details>
<summary>See the Mac workspace, four-pane layout, and HTML source navigation</summary>

![Mac workspace with project files, a column of filenames selected in Markdown, and the rendered table alongside it](docs/screenshots/macos-workspace.webp)

*On macOS, the blue line connects the Markdown table you're editing to its live preview.*

### Review two drafts in one window

The old draft on the right says Tuesday. The revision on the left says Thursday. With four editable panes on Mac, you can keep the release checklist and project notes above both drafts.

![Four Mac editor panes with a checklist and notes above two drafts that differ in release day and support hours](docs/screenshots/macos-four-panes.webp)

### Trace an HTML heading back to its source (Pro on Mac)

All three cards share the same markup. Turn on **Preview and code location** and click “Creek Bridge” in the preview. The blue line points to its `<h2>` on line 23.

![A blue line connects Creek Bridge in the HTML preview to its heading on line 23](docs/screenshots/macos-html-locator.webp)

</details>

<details>
<summary>Try column editing and regex replacement with five files</summary>

[Download the sample files (ZIP)](https://notepad-plus-plus-mac.com/samples/notepad-mac-feature-demo.zip) and unzip them. Open only the `inputs` folder as your workspace to keep the reference files in `expected` out of the search.

### Change five prefixes at once

In `02-column-editing.txt`, hold Option and drag over just the letters `OLD` on lines 5–9. Type `NEW` once. The field names, status values and instructions stay intact.

![A rectangular selection covers only the five OLD prefixes, leaving each field name and status outside the selection](docs/screenshots/macos-column-editing.webp)

### Find 14 matching lines and change just four

Search the workspace for `customer_id` as plain text. You should see **14 matching lines in 5 files**. Open a match in `04-app-log.txt` to see why some hits should stay untouched. They record past events.

Open `03-search-replace.txt`, press ⌘F and enable **Advanced Regex**. Find `customer_id=([0-9]+)` and replace it with `client_id=$1`. The `$1` keeps the original number. Check for **4 matches** in this file before clicking **Replace All**.

![Mac Search and Replace panel with the field pattern, replacement and a counter showing match 1 of 4](docs/screenshots/macos-regex-replace.webp)

Check your result against `expected/03-search-replace.txt`. The online comparison below shows the original and revised files. IDs 1001–1004 stay intact, as do the account and invoice fields.

![Online comparison with customer_id in red on the left and client_id in green on the right, preserving all four numbers](docs/screenshots/customer-id-comparison.webp)

</details>

<details>
<summary>View past Mac App Store ratings and downloads</summary>

Mac App Store · 4.8 out of 5 from 673 ratings as of December 16, 2026. About 37,400 first-time downloads from January 1 through December 14, 2026.

![Mac App Store rating distribution for notePad++++, averaging 4.8 out of 5 across 673 ratings](docs/screenshots/macos-rating.png)

</details>

## Development

The desktop app uses Rust with Tauri 2, React for the interface, and Monaco Editor for editing. [Tauri](https://v2.tauri.app/) · [Monaco Editor](https://microsoft.github.io/monaco-editor/)

- Node.js 20.19 or later
- Rust 1.90, selected automatically by `src-tauri/rust-toolchain.toml` for this project
- CMake to build the statically linked XML validator from the pinned source in `src-tauri`
- On **Windows**, Microsoft C++ Build Tools, WebView2, and the Windows 10 SDK version 1903 or later. Folder search with regular expressions uses the system ICU library.
- On **Linux**, WebKitGTK 4.1, pkg-config, and ICU development packages such as `libicu-dev` on Ubuntu

See the platform-specific setup instructions. [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

```sh
npm ci
npm run tauri dev       # Run the desktop development build
npm run dev             # Preview the interface in a browser with file access disabled
```

On Ubuntu or Debian, run `npm run build:deb` to create a deb package. This command declares the ICU runtime matching the build system, such as `libicu74` on Ubuntu 24.04. Build and test on the target distribution. For the Windows installer or Linux AppImage, use `npm run tauri build`.

The build bundles licenses and source links for third-party dependencies in `third-party-licenses/Notices.txt`. Distribute the corresponding source code alongside any free-edition installer you publish. [Third-party licenses](THIRD_PARTY.md)

## Tests and checks

```sh
npm test
npm run build
node scripts/check-editor-resource-build.js
cd src-tauri
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check
```

## Project structure

| Path | Purpose |
| --- | --- |
| `src/main.jsx`, `src/App.jsx` | Frontend entry point and main window layout |
| `src/extensions.js` | Registry for menu actions, sidebar sections, themes, and other extensions registered before startup |
| `src/components/`, `src/styles/` | Shared controls such as toolbars, tabs, status bars, and dialogs |
| `src/features/<feature>/` | Interface, state, and tests for each feature |
| `src/features/split/` | Four editor groups, split sizes, group targets, and shared document models |
| `src/features/toolbar/`, `statusHistory/` | Toolbar visibility settings and status message history |
| `src/features/buildLanguages/`, `textActions/` | Makefile and CMake language support and context-menu text transformations |
| `src/features/preview/`, `markdownPreview/core/mermaidRenderer.js` | Preview colors and sequential Mermaid rendering |
| `src/features/documents/SessionPersistence.js`, `useRendererViewRecovery.js` | Persist drafts and restore group layouts, views, and comparisons after reload |
| `src/features/layout/workspaceExtensions.js` | Fields supported by main-window extensions |
| `src/platform/` | Desktop commands, menus, and window events |
| `src/i18n/` | Interface strings in 11 languages under `locales/*.json`, with keys prefixed by `app.` |
| `src-tauri/src/lib.rs` | Native entry point for registering commands, plugins, and menus |
| `src-tauri/src/files/` | File access, encoding, version checks, and safe writes |
| `src-tauri/src/workspace/` | File tree, index, folder search and replace, backups, and run history |
| `src-tauri/src/scripts/` | Script library and restricted execution process |
| `src-tauri/src/webview_recovery.rs` | Detect renderer exits and limit automatic reloads |
| `src-tauri/src/api/` | Public interfaces for applications that wrap the shared library |
| `src-tauri/capabilities/` | Commands the main window can call |

## Contributing

Issues and pull requests are welcome. Please read the contributing guide first. Contributions require agreement to the Contributor License Agreement (CLA). [Contributing guide](CONTRIBUTING.md) · [CLA](CLA.md)

## License

The free edition's source code is licensed under the GNU General Public License version 3 or later (GPL-3.0-or-later). Third-party components retain their own licenses and copyright notices. [Project license](LICENSE) · [Third-party license details](THIRD_PARTY.md)
