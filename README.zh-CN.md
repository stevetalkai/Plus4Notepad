# Plus4Notepad

[English](README.md) · **简体中文** · [从源码构建](#开发)

**Plus4Notepad**（也叫 **notePad++++**）是一款适用于 macOS、Windows 和 Linux 的文本编辑器。你可以在 1 GB 的日志里找一条记录，一次改完一整列文字，或把两版草稿并排比较。这里提供 **Windows 和 Linux 免费版的源代码**。

## 下载

[**Windows 微软商店**](https://apps.microsoft.com/detail/9N846KDHB6X3)　·　[**Linux amd64 预览版（DEB）**](https://github.com/stevetalkai/Plus4Notepad/releases/tag/v0.1.0-deb.1)　·　[**Mac App Store**](https://apps.apple.com/cn/app/id6759166160?pt=118772193&ct=gh_readme_zh_direct&mt=12)

## 功能

<a href="https://notepad-plus-plus-mac.com/en/#mac-features">
  <picture>
    <source media="(max-width: 720px)" srcset="docs/tour/zh-compact.webp">
    <img src="docs/tour/zh.webp" width="960" alt="Mac 版十项功能，包括标签页、按列编辑、搜索 1 GB 日志、Markdown 与 HTML 预览、四格分屏、文件比较、CSV 编辑、JSON 浏览和批量脚本（Pro）">
  </picture>
</a>

[到英文官网逐张放大这 10 张卡片](https://notepad-plus-plus-mac.com/en/#mac-features)。Mac 版对整个文件夹运行脚本需要 Pro 或有效试用资格。

<details>
<summary>查看这 10 项 Mac 功能的操作示例</summary>

| Mac 版功能 | 试一试 |
| --- | --- |
| 工作区与标签页 | 打开项目文件夹，在同一个窗口里切换 JSON 文件和 SQL 脚本。 |
| 按列编辑 | 框选多行对齐的 `PENDING`，只输入一次 `CHECKED` 就能全部替换。 |
| 搜索日志 | 在示例中的 1 GB 日志里搜索 `END-1GB-OK`，跳到第 1000 万行。 |
| Markdown 同步预览 | 沿着蓝线，从源码中的标题找到预览里的同一处。 |
| HTML 实时预览 | 在左边改标题，右边的网页随即更新。 |
| 四格分屏 | 上面放清单和笔记，下面同时编辑两版草稿。 |
| 比较文件 | 查看配置里的间隔值从 `60` 改成了 `15`。 |
| 编辑 CSV 单元格 | 双击表格里的温度，改完按回车，原文随之更新。 |
| 浏览 JSON | 复制字段的值 `North Bay`，或复制它的路径 `$.station.name`。 |
| 批量运行脚本（Pro） | 先预览脚本会改动哪些文件，确认后再写入。 |

</details>

### Windows 和 Linux 免费版

<picture>
  <source media="(max-width: 720px)" srcset="docs/tour/javascript-zh-compact.webp">
  <img src="docs/tour/javascript-zh.webp" width="960" alt="JavaScript 脚本。可使用 46 个内置脚本，也能编写自己的脚本。预览 PENDING 改成 CHECKED 的结果，确认后再应用。">
</picture>

<details>
<summary>试一段 JavaScript 脚本，把 PENDING 改成 CHECKED</summary>

免费版内置 46 个脚本，可以去掉重复行、提取网址或格式化 JSON。想调整现有脚本，选中它后点「复制为我的脚本」。

新建文档，输入 `PAC-103 PENDING`。打开「脚本」，把下面的代码放进空白脚本草稿并运行。

```js
function run(ctx) {
  const text = ctx.text.replace(/\bPENDING\b/g, "CHECKED")
  return { mode: "transform", transform: { text } }
}
```

在「脚本变更预览」里核对结果。`PAC-103 PENDING` 会变成 `PAC-103 CHECKED`，编号保持不变。确认后再应用到文档。

</details>

- **跨文件查找和替换**。先核对整个文件夹里的匹配结果，编辑器会在替换前自动备份要改的文件。
- **并排比较文件**。将草稿与历史版本或剪贴板内容逐行对照。选「四格（2 × 2）」可同时编辑四份文档。
- **搜索和编辑大文件**。在最大 2 GiB 的日志或文本文件中查找目标行，修改后另存一份。
- **编辑 CSV 和 TSV**。双击编辑单元格，文件不超过 32 MiB 时免费，超过后需要 Pro。浏览表格、编辑原文和绘制基础图表仍然免费。
- **按列绘图**。点「图表」，按城市比较订单数、销售总额或平均订单金额。柱状图、折线图和饼图都能排序、显示数据标签或放大查看。
- **边写边预览**。把 Markdown 或 HTML 源码与预览并排显示，随时核对标题、表格和图表。
- **悬浮提词器**。选取一段文字、从光标处开始或使用全文提词，可设置倒计时和滚动速度。

<details>
<summary>查看 Ubuntu 截图、大文件限制和更多免费功能</summary>

在右侧的 JSON 树里展开 `settings`，就能对照左边的原文，核对重试次数和超时时间。

![Ubuntu 版左侧为 config.json 源码，右侧展开 settings，显示重试 5 次、超时 45 秒](docs/screenshots/ubuntu-json-preview.webp)

DEB 预览版已在 Ubuntu 24.04 LTS 和 Debian 13 上测试。在 Windows 资源管理器里，右键点击文件夹即可打开工作区。在 Linux 上，可从文件夹的“打开方式”里选择编辑器。

- **大文件**。`.log` 文件达到 16 MiB、其他文本文件超过 32 MiB 时分块读取。仍可搜索、编辑、另存为和分屏，部分预览受限。
- **标签与草稿恢复**。最多打开 100 个标签，可固定常用文件。普通文件保存前会保留历史副本。正常退出时会保存草稿，程序意外退出时可能丢失最近的修改。
- **编码**。可选择 UTF-8、UTF-16、GBK、GB18030、Big5、Shift-JIS 等编码，转换换行符，或在保存前核对其他程序写入的改动。
- **工作区**。文件树按需加载，可快速打开文件、为某一行添加书签、搜索子文件夹或查看批量替换记录。日志会用不同颜色标出 `ERROR`、`WARN` 和 `INFO`。
- **脚本**。使用内置文本处理工具，或编写 JavaScript。脚本在独立进程中运行，无法访问文件和网络。确认结果后再写入文档。
- **结构化数据**。浏览 JSON 树，格式化和搜索 JSON、JSONC、JSON5，检查 YAML 语法，校验 XML，查看 SQL 语句。
- **Markdown 和 HTML**。从目录跳到标题，编辑表格和链接，插入图片或预览 Mermaid 图表。用结构面板定位 HTML 内容。
- **提词模式**。可切换桌面歌词、口播或连续滚动。Windows 可选用全局播放快捷键，仅在提词窗口打开时生效。
- **代码**。编辑 Makefile 和 CMake 文件时，可以使用语法高亮、折叠、缩进和符号导航。右键菜单还提供四组文本转换工具。
- **导出**。支持打印、导出 HTML、PDF 或长图。免费版导出的 PDF 和长图带有水印。
- **可选的 AI 工具**。翻译、摘要、写作建议和代码解释会把选区或当前文档发送给你配置的服务商，费用由服务商决定。
- **界面**。提供 11 种语言、深浅主题、专注模式、代码片段和命令面板。可以自定义工具栏，也可切换到精简模式。

</details>

### Mac 版

[了解 Mac 版](https://notepad-plus-plus-mac.com/github/readme-zh-cn/) · [Notepad++ 快捷键对照与操作示例（英文）](https://notepad-plus-plus-mac.com/github/readme-zh-cn/guide/?utm_source=github&utm_medium=referral&utm_campaign=notepad_for_mac&utm_content=readme_zh_cn) · [下载五个示例文件](https://notepad-plus-plus-mac.com/samples/notepad-mac-feature-demo.zip)

Mac 版独立开发，可作为 Notepad++ 的替代品。应用可免费下载，部分功能需要选购 Pro。

<details>
<summary>查看 Mac 工作区、四格分屏和 HTML 源码定位截图</summary>

![Mac 版工作区，左侧为项目文件，中间按列选中 Markdown 表格里的文件名，右侧同步预览表格](docs/screenshots/macos-workspace.webp)

*Mac 版中，蓝线把正在编辑的 Markdown 表格和右侧预览连在一起。*

### 在同一个窗口核对两版草稿

发布日期从周二改到了周四。把两版草稿并排放在下方，上方留给发布清单和项目笔记。在 Mac 版的四格视图里，每一格都能直接编辑。

![Mac 版四格分屏，上面是清单和笔记，下面是发布日期和支持时间不同的两版草稿](docs/screenshots/macos-four-panes.webp)

### 从网页预览找到对应的 HTML 代码（Mac 版 Pro 功能）

三张卡片的 HTML 结构相同。开启 **Preview and code location** 后，点右边的「Creek Bridge」，蓝线就会指向左侧第 23 行的 `<h2>` 标题。

![预览中选中的 Creek Bridge 通过蓝线连接到第 23 行的 HTML 标题](docs/screenshots/macos-html-locator.webp)

</details>

<details>
<summary>用五个文件练习按列编辑和正则替换</summary>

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

</details>

<details>
<summary>查看历史评分和下载量</summary>

Mac App Store · 截至 2026 年 12 月 16 日，673 个评分，平均 4.8 分（满分 5 分）。2026 年 1 月 1 日至 12 月 14 日，首次下载约 3.74 万次。

![notePad++++ 在 Mac App Store 的评分分布，673 个评分，平均 4.8 分](docs/screenshots/macos-rating.png)

</details>

## 开发

项目使用 Rust 和 React，基于 [Tauri 2](https://v2.tauri.app/) 和 [Monaco Editor](https://microsoft.github.io/monaco-editor/) 构建。

- Node.js 20.19 或更新版本
- Rust 1.90（`src-tauri/rust-toolchain.toml` 会自动选择，不改变全局默认版本）
- CMake（XML 校验引擎从 `src-tauri` 内的固定源码静态构建）
- Windows 需要 Microsoft C++ 构建工具、WebView2，以及 Windows 10 1903 或更新的 SDK（目录正则使用系统 ICU）
- Linux 需要 WebKitGTK 4.1、pkg-config 和 ICU 开发包（例如 Ubuntu 的 `libicu-dev`）

各系统的具体依赖见 [Tauri 官方说明](https://v2.tauri.app/start/prerequisites/)。

```sh
npm ci
npm run tauri dev       # 启动桌面开发版
npm run dev             # 只在浏览器里查看界面（不能读写真实文件）
```

在 Ubuntu 或 Debian 上运行 `npm run build:deb` 生成 deb 安装包。该命令会根据构建机的 ICU 版本声明所需的文本处理库，例如 Ubuntu 24.04 上的 `libicu74`。请在目标发行版上构建和测试。Windows 安装包和 Linux AppImage 仍使用 `npm run tauri build`。

构建会把许可证和第三方依赖的源码链接放入安装包的 `third-party-licenses/Notices.txt` 资源文件。发布免费版安装包时，请和对应版本的源码一并提供。[第三方许可](THIRD_PARTY.md)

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
| `src/extensions.js` | 启动前注册菜单、侧栏和主题等扩展 |
| `src/components/`、`src/styles/` | 工具栏、标签、状态栏、对话框等通用界面 |
| `src/features/<功能>/` | 按功能分目录存放界面、状态和测试 |
| `src/features/split/` | 四组视图、布局和比例、组目标与文档模型共享 |
| `src/features/toolbar/`、`statusHistory/` | 工具栏可见性设置与状态消息记录 |
| `src/features/buildLanguages/`、`textActions/` | Makefile/CMake 语言支持与右键文本转换 |
| `src/features/preview/`、`markdownPreview/core/mermaidRenderer.js` | 预览配色与按顺序执行的 Mermaid 渲染 |
| `src/features/documents/SessionPersistence.js`、`useRendererViewRecovery.js` | 保存草稿，重载后恢复组布局、视图和对比状态 |
| `src/features/layout/workspaceExtensions.js` | 主窗口扩展接口的字段说明 |
| `src/platform/` | 桌面命令调用、菜单与窗口事件 |
| `src/i18n/` | 11 种语言的界面文案（`locales/*.json`），键名统一用 `app.` 前缀 |
| `src-tauri/src/lib.rs` | 注册命令、插件与菜单的原生入口 |
| `src-tauri/src/files/` | 文件授权、编码、磁盘版本检查和安全写入 |
| `src-tauri/src/workspace/` | 文件树、索引、文件夹搜索替换、备份与运行记录 |
| `src-tauri/src/scripts/` | 脚本库与受限执行进程 |
| `src-tauri/src/webview_recovery.rs` | 渲染进程异常监听、重载次数限制 |
| `src-tauri/src/api/` | 对外公开的精简接口，供包装这个库的其他应用使用 |
| `src-tauri/capabilities/` | 主窗口可调用的命令清单 |

## 贡献

欢迎提交 Issue 和 Pull Request，提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。所有贡献需要同意[贡献者许可协议（CLA）](CLA.md)。

## 许可证

免费版的项目代码按 [GNU 通用公共许可证第 3 版或更新版本（GPL-3.0-or-later）](LICENSE) 发布。第三方组件保留各自的许可证和版权声明。来源及构建产物中的许可文件见 [第三方许可](THIRD_PARTY.md)。
