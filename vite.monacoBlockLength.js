import { readFile } from "node:fs/promises";

const pieceTreePath = /[\\/]monaco-editor[\\/]esm[\\/]vs[\\/]editor[\\/]common[\\/]model[\\/]pieceTreeTextBuffer[\\/]pieceTreeBase\.js$/;

// 大块文本不含 CR 时可直接定位 LF。保留 Monaco 对制表符、控制字符和非英文字符的判断，
// 也沿用其行号数组类型选择。含 CR 的块（包括 Windows 换行）交给原函数处理。
const lineStartSignature = "export function createLineStarts(r, str) {";
const indexLargeLFBlock = String.raw`
    if (str.length >= 256 * 1024 && !str.includes("\r")) {
        const basic = !/[^\t\n\x20-\x7e]/.test(str);
        r.length = 0;
        r[0] = 0;
        let count = 1;
        for (let i = str.indexOf("\n"); i !== -1; i = str.indexOf("\n", i + 1)) {
            r[count++] = i + 1;
        }
        const starts = createUintArray(r);
        r.length = 0;
        return new LineStarts(starts, 0, count - 1, 0, basic);
    }`;

function patchPieceTree(source) {
  return source
    // 建立索引时只需长度。访问流式块的 buffer 会同步解码整个块。
    .replaceAll("chunks[i].buffer.length", "(chunks[i].textLength ?? chunks[i].buffer.length)")
    .replace(lineStartSignature, lineStartSignature + indexLargeLFBlock);
}

export function monacoBlockLengthPlugin() {
  const name = "monaco-block-length";
  const prebundle = {
    name,
    setup(build) {
      build.onLoad({ filter: pieceTreePath }, async ({ path }) => ({
        contents: patchPieceTree(await readFile(path, "utf8")),
        loader: "js",
      }));
    },
  };
  return {
    name,
    enforce: "pre",
    config() {
      return { optimizeDeps: { esbuildOptions: { plugins: [prebundle] } } };
    },
    transform(source, id) {
      return pieceTreePath.test(id) ? patchPieceTree(source) : null;
    },
  };
}
