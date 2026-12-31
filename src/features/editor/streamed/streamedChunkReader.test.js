import test from "node:test";
import assert from "node:assert/strict";
import { readStreamedText } from "./streamedChunkReader.js";

// 模拟本地服务器：可设定单次最多返回的字节数（模拟 32MiB 截短）。
function makeFetchRange(bytes, { maxResponseBytes = Infinity, calls = [] } = {}) {
  return async (start, endInclusive) => {
    calls.push([start, endInclusive]);
    const end = Math.min(endInclusive, start + maxResponseBytes - 1, bytes.length - 1);
    return { bytes: bytes.subarray(start, end + 1), total: bytes.length };
  };
}

async function readAll(bytes, options = {}) {
  const pieces = [];
  const progress = [];
  const result = await readStreamedText({
    fetchRange: makeFetchRange(bytes, options),
    totalBytes: bytes.length,
    chunkBytes: options.chunkBytes ?? 4,
    encodingLabel: options.encodingLabel ?? "utf-8",
    onText: text => pieces.push(text),
    onProgress: (loaded, total) => progress.push([loaded, total]),
    minTextChunkChars: options.minTextChunkChars ?? 1,
    maxTextChunkChars: options.maxTextChunkChars ?? 1024,
    signal: options.signal,
  });
  return { text: pieces.join(""), pieces, progress, result };
}

test("UTF-8 多字节字符跨段时完整解码", async () => {
  const source = "中文😀abc\n日志行";
  const bytes = new TextEncoder().encode(source);
  // 每段 1–5 字节，必然把 3 字节汉字和 4 字节 emoji 切开。
  for (const chunkBytes of [1, 2, 3, 5]) {
    const { text } = await readAll(bytes, { chunkBytes });
    assert.equal(text, source, `chunkBytes=${chunkBytes}`);
  }
});

test("GBK 编码按标签解码", async () => {
  // “中文”的 GBK 编码
  const bytes = new Uint8Array([0xd6, 0xd0, 0xce, 0xc4, 0x0a, 0x41]);
  const { text } = await readAll(bytes, { encodingLabel: "gbk", chunkBytes: 1 });
  assert.equal(text, "中文\nA");
});

test("Latin-1 的每个字节保留原码值，Windows-1252 的 0x80 仍是欧元符号", async () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);
  const { text } = await readAll(bytes, { encodingLabel: "iso-8859-1", chunkBytes: 31 });
  assert.deepEqual(Array.from(text, char => char.charCodeAt(0)), Array.from(bytes));
  const windows = await readAll(Uint8Array.of(0x80), { encodingLabel: "windows-1252" });
  assert.equal(windows.text, "€");
});

test("后续区间的无效字节或文件末尾的半个字符必须使整次加载失败", async () => {
  const ascii = new Uint8Array(4 * 1024 * 1024).fill(0x41);
  const bytes = new Uint8Array(ascii.length + 4);
  bytes.set(ascii);
  bytes.set([0xd6, 0xd0, 0xce, 0xc4], ascii.length);
  await assert.rejects(readAll(bytes, { chunkBytes: ascii.length }), /invalidTextEncoding/);
  await assert.rejects(readAll(Uint8Array.of(0xe4, 0xb8)), /invalidTextEncoding/);
  const { text } = await readAll(new TextEncoder().encode("正文�"));
  assert.equal(text, "正文�");
});

test("UTF-8 BOM 被去掉", async () => {
  const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("hello")]);
  const { text } = await readAll(bytes, { chunkBytes: 2 });
  assert.equal(text, "hello");
});

test("UTF-16LE 带 BOM 跨段解码", async () => {
  const bytes = new Uint8Array([0xff, 0xfe, 0x2d, 0x4e, 0x41, 0x00]); // BOM + “中” + “A”
  const { text } = await readAll(bytes, { encodingLabel: "utf-16le", chunkBytes: 3 });
  assert.equal(text, "中A");
});

test("服务器截短区间时按实际返回的字节数推进", async () => {
  const source = "0123456789abcdefghij";
  const bytes = new TextEncoder().encode(source);
  const calls = [];
  const { text } = await readAll(bytes, { chunkBytes: 8, maxResponseBytes: 3, calls });
  assert.equal(text, source);
  assert.deepEqual(calls.slice(0, 3), [[0, 7], [3, 10], [6, 13]]);
});

test("返回 0 字节时报错而不是死循环", async () => {
  await assert.rejects(
    readStreamedText({
      fetchRange: async () => ({ bytes: new Uint8Array(0), total: 10 }),
      totalBytes: 10,
      chunkBytes: 4,
      encodingLabel: "utf-8",
      onText: () => {},
    }),
    /returned no data/
  );
});

test("取消后抛出 AbortError 且不再请求", async () => {
  const controller = new AbortController();
  const bytes = new TextEncoder().encode("abcdefghijklmnop");
  const calls = [];
  const fetchRange = async (start, end) => {
    calls.push(start);
    if (calls.length === 2) {
      controller.abort();
    }
    return makeFetchRange(bytes)(start, end);
  };
  await assert.rejects(
    readStreamedText({
      fetchRange,
      totalBytes: bytes.length,
      chunkBytes: 4,
      encodingLabel: "utf-8",
      onText: () => {},
      signal: controller.signal,
    }),
    error => error.name === "AbortError"
  );
  assert.equal(calls.length, 2);
});

test("进度回调从 0 开始、逐段递增并以总长结束", async () => {
  const bytes = new TextEncoder().encode("0123456789");
  const { progress } = await readAll(bytes, { chunkBytes: 4 });
  assert.deepEqual(progress, [[0, 10], [4, 10], [8, 10], [10, 10]]);
});

test("处理当前段前只预读下一段，取消或解码失败时释放两段", async () => {
  for (const invalid of [false, true]) {
    const controller = new AbortController();
    const calls = [];
    const released = [];
    let resolveNext;
    const result = readStreamedText({
      totalBytes: 3,
      chunkBytes: 1,
      minTextChunkChars: 1,
      encodingLabel: "utf-8",
      signal: controller.signal,
      fetchRange: async start => {
        calls.push(start);
        if (start === 1) await new Promise(resolve => { resolveNext = resolve; });
        return { bytes: Uint8Array.of(invalid ? 255 : 65), release: () => released.push(start) };
      },
      onText() {
        assert.deepEqual(calls, [0, 1]);
        controller.abort();
      },
    });
    await assert.rejects(result, invalid ? /invalidTextEncoding/ : { name: "AbortError" });
    assert.deepEqual(calls, [0, 1]);
    assert.deepEqual(released, [0]);
    resolveNext();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(released, [0, 1]);
  }
});

test("预读失败仍先交付当前段，并把下一段的错误报告给加载器", async () => {
  const output = [];
  await assert.rejects(readStreamedText({
    totalBytes: 2,
    chunkBytes: 1,
    minTextChunkChars: 1,
    encodingLabel: "utf-8",
    fetchRange: async start => {
      if (start) throw new Error("read failed");
      return { bytes: Uint8Array.of(65) };
    },
    onText: text => output.push(text),
  }), /read failed/);
  assert.deepEqual(output, ["A"]);
});

test("空文件不发请求、不产出文本", async () => {
  const calls = [];
  const { pieces, progress, result } = await readAll(new Uint8Array(0), { calls });
  assert.equal(calls.length, 0);
  assert.deepEqual(pieces, []);
  assert.deepEqual(progress, [[0, 0]]);
  assert.equal(result.characterCount, 0);
});

test("文本按上下限合并与切分，且不拆开代理对", async () => {
  const source = "a😀".repeat(50);
  const bytes = new TextEncoder().encode(source);
  const { text, pieces } = await readAll(bytes, {
    chunkBytes: 64,
    minTextChunkChars: 20,
    maxTextChunkChars: 7,
  });
  assert.equal(text, source);
  for (const piece of pieces) {
    assert.ok(piece.length <= 7);
    const last = piece.charCodeAt(piece.length - 1);
    assert.ok(!(last >= 0xd800 && last <= 0xdbff), "块末尾不应是高位代理");
  }
});

test("文件在加载中被截短时以服务器报告的总长为准", async () => {
  const bytes = new TextEncoder().encode("abcdef");
  const pieces = [];
  const result = await readStreamedText({
    fetchRange: async (start, end) => ({ bytes: bytes.subarray(start, Math.min(end, 5) + 1), total: 6 }),
    totalBytes: 10,
    chunkBytes: 4,
    encodingLabel: "utf-8",
    onText: text => pieces.push(text),
    minTextChunkChars: 1,
  });
  assert.equal(pieces.join(""), "abcdef");
  assert.equal(result.bytesRead, 6);
});

test("只在 UTF-8 解码器没有未完成字符时比对，异常和取消也释放区间", async () => {
  const run = async (ranges, label = "utf-8", abort = false) => {
    const controller = new AbortController();
    const output = [];
    let matched = 0;
    let released = 0;
    try {
      await readStreamedText({
        totalBytes: ranges.reduce((size, range) => size + range.length, 0),
        chunkBytes: 8,
        encodingLabel: label,
        matchUTF8: () => { matched++; return ["ok"]; },
        fetchRange: async () => {
          if (abort) controller.abort();
          return { bytes: ranges.shift(), release: () => released++ };
        },
        signal: controller.signal,
        onText: text => output.push(text),
      });
      return { output: output.join(""), matched, released };
    } catch (error) {
      assert.equal(released, 1);
      throw error;
    }
  };
  const ascii = Uint8Array.of(65);
  const word = new TextEncoder().encode("中文\n");
  assert.deepEqual(await run([word.slice(0, 2), word.slice(2), ascii]), {
    output: "中文\nok", matched: 1, released: 3,
  });
  assert.deepEqual(await run([ascii, ascii], "gbk"), { output: "AA", matched: 0, released: 2 });
  await assert.rejects(run([Uint8Array.of(255)]), /invalidTextEncoding/);
  await assert.rejects(run([ascii], "utf-8", true), { name: "AbortError" });
});

test("同一原生响应按小段解码，跨解码边界的表情和换行不增加读取次数", async () => {
  const limit = 60 * 1024;
  const source = "x".repeat(limit - 1) + "😀\r\n" + "桃".repeat(60000) + "尾";
  const bytes = new TextEncoder().encode(source);
  const calls = [];
  const result = await readAll(bytes, {
    chunkBytes: 2 * 1024 * 1024, minTextChunkChars: limit, maxTextChunkChars: limit, calls,
  });
  assert.equal(calls.length, 1);
  assert.equal(result.text, source);
  assert.ok(result.pieces.every(piece => piece.length <= limit));
  assert.equal(result.result.characterCount, source.length);
});
