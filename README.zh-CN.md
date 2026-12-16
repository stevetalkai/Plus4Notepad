# notePad++++ — 适用于 macOS、Windows 和 Linux 的文本编辑器

[English](README.md) · **简体中文**

notePad++++（也叫 notePad4plus）是一款独立开发的文本编辑器，在 Mac 上可作为 Notepad++ 的替代品。本仓库提供 **Windows 和 Linux 免费开源版**。开源版支持编辑最大 2 GiB 的文本文件，批量替换前会自动备份文件，编写 Markdown 时可以实时预览。

[下载各平台版本](#下载) · [查看开源版功能](#功能)

![Mac 版工作区，左侧为项目文件，中间按列选中 Markdown 表格里的文件名，右侧同步预览表格](docs/screenshots/macos-workspace.webp)

*Mac 版中，蓝线把正在编辑的 Markdown 表格和右侧预览连在一起。*

## 下载

- **macOS** — [从 Mac App Store 免费下载](https://apps.apple.com/cn/app/id6759166160?pt=118772193&ct=gh_readme_zh_direct&mt=12)，可在应用内选购 Pro。[了解 Mac 版](https://notepad-plus-plus-mac.com/github/readme-zh-cn/)
- **Windows x64**：[下载 Lite 版](https://github.com/stevetalkai/notepad4plus/releases/tag/v0.1.0-windows-lite.1)。
- **Linux amd64**：[下载 DEB 预览版](https://github.com/stevetalkai/notepad4plus/releases/tag/v0.1.0-deb.1)，已在 Ubuntu 24.04 LTS 和 Debian 13 测试。
- [从源码构建 Windows 或 Linux 版](#开发)。

## 从 Windows 上的 Notepad++ 换到 Mac

[Notepad++ for Mac 图文指南（英文）](https://notepad-plus-plus-mac.com/github/readme-zh-cn/guide/?utm_source=github&utm_medium=referral&utm_campaign=notepad_for_mac&utm_content=readme_zh_cn)列出了 Windows 和 Mac 的常用快捷键对照表，并用实例演示如何在 notePad++++ 中比较两份草稿、按列编辑和跨文件搜索。

<details>
<summary>Mac App Store · 截至 2026 年 12 月 16 日，673 个评分，平均 4.8 分（满分 5 分）。2026 年 1 月 1 日至 12 月 14 日，首次下载约 3.74 万次。</summary>

![notePad++++ 在 Mac App Store 的评分分布，673 个评分，平均 4.8 分](docs/screenshots/macos-rating.png)

</details>

## 功能截图

### 在同一个窗口核对两版草稿

发布日期从周二改到了周四。把两版草稿并排放在下方，上方留给发布清单和项目笔记。在 Mac 版的四格视图里，每一格都能直接编辑。

![Mac 版四格分屏，上面是清单和笔记，下面是发布日期和支持时间不同的两版草稿](docs/screenshots/macos-four-panes.webp)

### 从网页预览找到对应的 HTML 代码（Mac 版 Pro 功能）

三张卡片的 HTML 结构相同。开启 **Preview and code location** 后，点右边的「Creek Bridge」，蓝线就会指向左侧第 23 行的 `<h2>` 标题。

![预览中选中的 Creek Bridge 通过蓝线连接到第 23 行的 HTML 标题](docs/screenshots/macos-html-locator.webp)

## 在 Mac 上用五个文件试一试

[下载示例文件（ZIP）](https://notepad-plus-plus-mac.com/samples/notepad-mac-feature-demo.zip)并解压。只把 `inputs` 文件夹作为工作区打开，避免搜到 `expected` 里的参考答案。

### 一次改掉五行的前缀

打开 `02-column-editing.txt`，按住 Option 拖选第 5 至 9 行开头的 `OLD`，输入一次 `NEW`。右边的字段名和状态会保留，说明文字里的 `OLD` 也不会变。

![矩形选区只覆盖五行开头的 OLD，右侧的字段和状态都在选区外](docs/screenshots/macos-column-editing.webp)

### 找到 14 行，只改其中 4 行

在工作区按普通文本搜索 `customer_id`，会在 **5 个文件中找到 14 行**。点开 `04-app-log.txt` 看看，其中几行是需要保留的历史日志。

打开 `03-search-replace.txt`，按 ⌘F，开启 **Advanced Regex**。查找 `customer_id=([0-9]+)`，替换为 `client_id=$1`。这里的 `$1` 会保留原编号。确认当前文件只有 **4 处匹配**，再点 **Replace All**。

![Mac 版替换面板中已经填好查找和替换内容，右上角显示当前是四处匹配中的第一处](docs/screenshots/macos-regex-replace.webp)

把结果与 `expected/03-search-replace.txt` 对照。下图用网页版对比工具显示修改前后，编号 1001 至 1004 都保留了，下面的账户和发票字段也没变。

![在线对比结果，左侧红色为原来的 customer_id，右侧绿色为新的 client_id，四个编号一一对应](docs/screenshots/customer-id-comparison.webp)

## 功能

以下功能适用于 Windows 和 Linux 免费开源版。下图是 Ubuntu 版，展开右侧 JSON 树里的 `settings`，就能核对左侧配置中的重试次数和超时时间。

![Ubuntu 版左侧为 config.json 源码，右侧展开 settings，显示重试 5 次、超时 45 秒](docs/screenshots/ubuntu-json-preview.webp)

最多可打开 100 个标签。退出时会保留未保存的新文档和现有文件里的修改，下次打开后可继续编辑。暂存失败时，编辑器会提示并保留窗口。

- `.log` 达到 16 MiB、其他文本超过 32 MiB 时分块打开，单个文件上限为 2 GiB。大文件可编辑、保存、另存为、分屏和查找。大文件显示模式会限制文档预览。
- 日志中的 ERROR、WARN、INFO 等级会在编辑器中高亮。文件夹搜索可直接选择磁盘目录，也可在工作区文件树里选择子目录。
- 安装 Windows 版后，可以在资源管理器中右键选中的文件夹，用编辑器打开为工作区。Linux 的 deb 安装包会把编辑器列为文件夹的可选打开方式。
- **文件**：多标签、固定标签；单组、左右、上下与四格编辑，记住布局和比例；标签与文件树可指定第 1–4 组，相邻组可比较或交换。支持常见编码（UTF-8/16、GBK、GB18030、Big5、Shift-JIS 等）与换行方式；外部修改提醒；普通文件保存前自动保留历史副本，可比较和恢复。
- **比较**：两个标签、保存版本、剪贴板、磁盘文件之间的并排或行内比较。
- **工作区**：按需加载的文件树、快速打开、文件夹搜索与替换（替换前自动备份，保留运行记录）、书签与行标记。
- **脚本**：46 个内置文本处理脚本，也可以写自己的 JavaScript 脚本；脚本在独立进程中受限运行，不能访问网络或文件，结果确认后才写入文档。
- **结构化文档**：JSON / JSONC / JSON5 浏览、格式化与搜索；YAML 浏览与语法检查；XML 校验；SQL 预览。
- **Markdown 与 HTML**：实时预览、目录与源码定位、表格与链接编辑、文档检查、图片插入；新建纯文本粘贴图片时可转成 Markdown、另存为后插图。预览支持主题配色，Mermaid 预览和导出按顺序渲染，分别使用各自配置；HTML 预览与结构面板。
- **文本与构建文件**：右键提供四组文本转换菜单；Makefile / CMake 专用高亮、折叠、缩进、符号导航与默认文件名。
- **导出**：HTML、PDF 与长图片（带水印）、打印。
- **AI**：翻译、摘要、语法修正、润色、解释代码与写作助手。运行这些功能时，选中的文字或当前文档的内容会发送给你配置的服务，费用按该服务的规则计算。
- **界面**：11 种语言，深浅色，专注模式，代码片段，命令面板；工具栏逐项隐藏和精简/恢复，记住自定义设置；状态栏可查看、复制和清空最近 100 条消息。
- **异常恢复**：页面渲染进程异常时自动重载，利用原生进程中的内存副本恢复未保存文本、编辑组与对比视图，60 秒内最多重载 3 次。普通文档约每 500 毫秒合并一次更新。较大的草稿在停止输入约 3 秒后分块写入本机，正常退出时会立即保存最新草稿。应用异常结束前尚未保存的输入可能丢失。

## 开发

项目使用 Rust 和 React，基于 [Tauri 2](https://v2.tauri.app/) 和 [Monaco Editor](https://microsoft.github.io/monaco-editor/) 构建。

需要：

- Node.js 20.19 或更新版本
- Rust 1.90（`src-tauri/rust-toolchain.toml` 会自动选择，不改变全局默认版本）
- CMake（XML 校验引擎从 `src-tauri` 内的固定源码静态构建）
- Windows：Microsoft C++ 构建工具、WebView2，以及 Windows 10 1903 或更新的 SDK（目录正则使用系统 ICU）
- Linux：WebKitGTK 4.1、pkg-config 和 ICU 开发包（例如 Ubuntu 的 `libicu-dev`）

各系统的具体依赖见 [Tauri 官方说明](https://v2.tauri.app/start/prerequisites/)。

```sh
npm ci
npm run tauri dev       # 启动桌面开发版
npm run dev             # 只在浏览器里查看界面（不能读写真实文件）
```

在 Windows 或 Linux 上运行 `npm run tauri build` 生成安装包。构建会把许可证和第三方依赖的源码链接放入安装包的 `third-party-licenses/Notices.txt` 资源文件。发布免费版安装包时，请和对应版本的源码一并提供。[第三方许可](THIRD_PARTY.md)

## 测试与检查

```sh
npm test
npm run build
node scripts/check-editor-resource-build.js
cd src-tauri
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check
```

## 代码结构

| 位置 | 职责 |
| --- | --- |
| `src/main.jsx`、`src/App.jsx` | 前端入口与主窗口组合 |
| `src/extensions.js` | 扩展注册表：其他版本可在启动前注册额外功能（菜单动作、侧栏区块、主题包等） |
| `src/components/`、`src/styles/` | 工具栏、标签、状态栏、对话框等通用界面 |
| `src/features/<功能>/` | 每个功能一个目录：界面、状态和测试放在一起 |
| `src/features/split/` | 四组视图、布局和比例、组目标与文档模型共享 |
| `src/features/toolbar/`、`statusHistory/` | 工具栏可见性设置与状态消息记录 |
| `src/features/buildLanguages/`、`textActions/` | Makefile/CMake 语言支持与右键文本转换 |
| `src/features/preview/`、`markdownPreview/core/mermaidRenderer.js` | 预览配色与按顺序执行的 Mermaid 渲染 |
| `src/features/documents/RendererCheckpoint.js`、`useRendererViewRecovery.js` | 只发送变动文档，重载后恢复组布局、视图和对比状态 |
| `src/features/layout/workspaceExtensions.js` | 主窗口扩展接口的字段说明 |
| `src/platform/` | 桌面命令调用、菜单与窗口事件 |
| `src/i18n/` | 11 种语言的界面文案（`locales/*.json`），键名统一用 `app.` 前缀 |
| `src-tauri/src/lib.rs` | 原生入口：注册命令、插件与菜单 |
| `src-tauri/src/files/` | 文件授权、编码、磁盘版本检查和安全写入 |
| `src-tauri/src/workspace/` | 文件树、索引、文件夹搜索替换、备份与运行记录 |
| `src-tauri/src/scripts/` | 脚本库与受限执行进程 |
| `src-tauri/src/renderer_recovery/` | 渲染进程异常监听、重载次数限制与原生内存副本 |
| `src-tauri/src/api/` | 对外公开的精简接口，供包装这个库的其他应用使用 |
| `src-tauri/capabilities/` | 主窗口可调用的命令清单 |

## 贡献

欢迎提交 Issue 和 Pull Request，提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。所有贡献需要同意[贡献者许可协议（CLA）](CLA.md)。

## 许可证

免费版的项目代码按 [GNU 通用公共许可证第 3 版或更新版本（GPL-3.0-or-later）](LICENSE) 发布。第三方组件保留各自的许可证和版权声明。来源及构建产物中的许可文件见 [第三方许可](THIRD_PARTY.md)。
