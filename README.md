# notePad++++ — Text editor for macOS, Windows, and Linux

**English** · [简体中文](README.zh-CN.md)

notePad++++ (also known as notePad4plus) is an independent Notepad++ alternative for Mac. This repository contains the **free, open-source edition for Windows and Linux**. It opens text files up to 2 GiB, backs up files before folder-wide replacements, and previews Markdown as you type.

[Downloads](#downloads) · [Open-source features](#features)

![Mac workspace with project files, a column of filenames selected in Markdown, and the rendered table alongside it](docs/screenshots/macos-workspace.webp)

*On macOS, the blue line connects the Markdown table you're editing to its live preview.*

## Downloads

- **macOS** — Free download with optional Pro features. [Mac App Store](https://apps.apple.com/us/app/notepad-code-markdown/id6759166160?pt=118772193&ct=gh_readme_en_direct&mt=12) · [China mainland store](https://apps.apple.com/cn/app/id6759166160?pt=118772193&ct=gh_readme_en_direct&mt=12) · [Mac overview](https://notepad-plus-plus-mac.com/github/readme-en/)
- **Windows x64**: [Download Lite](https://github.com/stevetalkai/notepad4plus/releases/tag/v0.1.0-windows-lite.1).
- **Linux amd64**: [Download the DEB preview](https://github.com/stevetalkai/notepad4plus/releases/tag/v0.1.0-deb.1), tested on Ubuntu 24.04 LTS and Debian 13.
- [Build the Windows or Linux edition from source](#development).

## Switching from Notepad++ on Windows to a Mac

The [Notepad++ for Mac guide](https://notepad-plus-plus-mac.com/github/readme-en/guide/?utm_source=github&utm_medium=referral&utm_campaign=notepad_for_mac&utm_content=readme_en) maps Windows shortcuts to their Mac equivalents and shows how to compare two drafts, edit a column, and search across files in notePad++++.

<details>
<summary>Mac App Store · 4.8 out of 5 from 673 ratings as of December 16, 2026. About 37,400 first-time downloads from January 1 through December 14, 2026.</summary>

![Mac App Store rating distribution for notePad++++, averaging 4.8 out of 5 across 673 ratings](docs/screenshots/macos-rating.png)

</details>

## Feature highlights

### Review two drafts in one window

The old draft on the right says Tuesday. The revision on the left says Thursday. With four editable panes on Mac, you can keep the release checklist and project notes above both drafts.

![Four Mac editor panes with a checklist and notes above two drafts that differ in release day and support hours](docs/screenshots/macos-four-panes.webp)

### Trace an HTML heading back to its source (Pro on Mac)

All three cards share the same markup. Turn on **Preview and code location** and click “Creek Bridge” in the preview. The blue line points to its `<h2>` on line 23.

![A blue line connects Creek Bridge in the HTML preview to its heading on line 23](docs/screenshots/macos-html-locator.webp)

## Try it on a Mac with five sample files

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

## Features

The following features apply to the open-source Windows and Linux edition. Here it is on Ubuntu. Expand `settings` in the JSON tree to check the retry count and timeout beside the source.

![Ubuntu edition showing config.json beside a JSON tree with 5 retries and a 45-second timeout](docs/screenshots/ubuntu-json-preview.webp)

Open up to 100 tabs. When you quit, the editor keeps unsaved new documents and changes to existing files so you can pick up where you left off. If it fails to save the drafts, it shows a warning and keeps the window open.

- **Large files** open in chunks starting at 16 MiB for `.log` files and above 32 MiB for other text files, up to 2 GiB per file. You can edit, save, use Save As, search, and work in split views. Large-file mode limits document previews.
- **Logs and folder search** offer ERROR, WARN, and INFO highlighting. Search a folder from disk or choose a subfolder in the workspace tree.
- **Desktop integration** lets you right-click a folder in Windows File Explorer to open it as a workspace. On Linux, the `.deb` package adds the editor to the list of apps that can open folders.
- **Editing** supports tabs, pinned tabs, side-by-side and stacked splits, and a four-pane grid with saved layouts and pane sizes. Send tabs or files from the tree to groups 1–4, or compare and swap adjacent groups. Choose from common encodings and line endings, including UTF-8, UTF-16, GBK, GB18030, Big5, and Shift-JIS. The editor alerts you to changes on disk and saves a history copy before writing a regular file, so you can compare or restore it.
- **Compare** tabs, saved versions, clipboard text, and files on disk side by side or inline.
- **Workspaces** include a file tree that loads on demand, Quick Open, folder search and replace, bookmarks, and line markers. Folder replacement saves a backup first and records each run.
- **Scripts** include 46 built-in text-processing scripts and support custom JavaScript. Scripts run in a separate process with file and network access blocked. The editor applies the results after you confirm them.
- **Structured documents** support browsing, formatting, and searching JSON, JSONC, and JSON5. You can also browse YAML and check its syntax, validate XML, and preview SQL.
- **Markdown and HTML** offer live previews. Markdown includes a table of contents with source navigation, table and link editing, document checks, and image insertion. You can turn a new plain-text document into Markdown when pasting an image and save it before inserting the image. Previews follow the editor theme. Mermaid diagrams render in order, with separate settings for previews and exports. HTML includes a document structure panel.
- **Text and build files** have four groups of text transformations in the context menu. Makefile and CMake support includes syntax highlighting, folding, indentation, symbol navigation, and default filenames.
- **Export** to HTML, PDF, or a long image, and print documents. PDF and long image exports carry a watermark.
- **AI tools** can translate, summarize, correct grammar, polish text, explain code, and assist with writing. These features send the selection or current document to the service you configure. That service's pricing applies.
- **Interface** options include 11 languages, light and dark themes, focus mode, snippets, and a command palette. Hide individual toolbar buttons or switch to a compact toolbar and restore it later. The app remembers these choices. The status bar lets you view, copy, or clear the last 100 messages.
- **Recovery** reloads the interface after a renderer error and restores unsaved text, editor groups, and comparison views from the app's in-memory copy. It can reload up to three times in 60 seconds. Updates for typical documents are grouped about every 500 milliseconds. Larger drafts are saved locally in chunks after about three seconds of inactivity. A normal quit saves the latest draft. An unexpected shutdown can lose recent unsaved input.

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

Run `npm run tauri build` on Windows or Linux to create installers. The build bundles licenses and source links for third-party dependencies in `third-party-licenses/Notices.txt`. Distribute the corresponding source code alongside any free-edition installer you publish. [Third-party licenses](THIRD_PARTY.md)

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
| `src/features/documents/RendererCheckpoint.js`, `useRendererViewRecovery.js` | Send changed documents only and restore group layouts, views, and comparisons after reload |
| `src/features/layout/workspaceExtensions.js` | Fields supported by main-window extensions |
| `src/platform/` | Desktop commands, menus, and window events |
| `src/i18n/` | Interface strings in 11 languages under `locales/*.json`, with keys prefixed by `app.` |
| `src-tauri/src/lib.rs` | Native entry point for registering commands, plugins, and menus |
| `src-tauri/src/files/` | File access, encoding, version checks, and safe writes |
| `src-tauri/src/workspace/` | File tree, index, folder search and replace, backups, and run history |
| `src-tauri/src/scripts/` | Script library and restricted execution process |
| `src-tauri/src/renderer_recovery/` | Detect renderer errors, limit reloads, and retain an in-memory copy for recovery |
| `src-tauri/src/api/` | Public interfaces for applications that wrap the shared library |
| `src-tauri/capabilities/` | Commands the main window can call |

## Contributing

Issues and pull requests are welcome. Please read the contributing guide first. Contributions require agreement to the Contributor License Agreement (CLA). [Contributing guide](CONTRIBUTING.md) · [CLA](CLA.md)

## License

The free edition's source code is licensed under the GNU General Public License version 3 or later (GPL-3.0-or-later). Third-party components retain their own licenses and copyright notices. [Project license](LICENSE) · [Third-party license details](THIRD_PARTY.md)
