import { StreamedBlockCodec } from "./streamedBlockCodec.js";

// Monaco 只会向编辑缓冲区追加内容。原始块保留行索引，正文独立压缩，
// 这样关闭时可以主动释放字节，不必等待浏览器回收整份文件的字符串。
const encoder = new TextEncoder();
// 文件开头的 BOM 已由加载器处理，块内的 U+FEFF 必须原样保留。
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const CACHE_SIZE = 4;
const MAX_PENDING_BLOCKS = 8;

export function createCompressionWorker(byteSize) {
  // 较小的文件直接在本地压缩，避免启动线程和复制数据的开销。
  if (byteSize < 64 * 1024 * 1024 || typeof Worker !== "function") return null;
  try {
    return new Worker(new URL("./streamedCompression.worker.js", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
}

class StoredBlock {
  constructor(store, chunk) {
    this.store = store;
    this.lineStarts = chunk.lineStarts;
    this.textLength = chunk.buffer.length;
    this.bytes = store.encode(chunk.buffer);
    this.rawLength = this.bytes.length;
    store.compress(this);
  }

  get buffer() {
    return this.store.read(this);
  }

  release() {
    this.bytes.buffer.transfer?.(0);
    this.bytes = null;
    this.lineStarts = null;
  }
}

export class StreamedBlockStore {
  constructor(builder, worker = null) {
    this.builder = builder;
    this.cache = new Map();
    this.codec = new StreamedBlockCodec();
    this.snapshots = 0;
    this.pending = [];
    this.inputs = [];
    this.worker = worker;
    if (worker) {
      // 单个线程依次处理，每个块都会收到一次回复（无需压缩时为 null）。
      worker.onmessage = ({ data }) => {
        const block = this.pending.shift();
        if (!block || !data) return;
        this.replaceBytes(block, data);
      };
      worker.onerror = worker.onmessageerror = () => this.stopWorker();
    }
  }

  // An ASCII piece needs exactly one byte per character. Only reuse storage
  // donated by a successfully compressed block, never an outstanding input.
  encode(text) {
    const bytes = this.inputs[this.inputs.length - 1];
    if (bytes?.length === text.length && encoder.encodeInto?.(text, bytes).read === text.length) {
      return this.inputs.pop();
    }
    return encoder.encode(text);
  }

  replaceBytes(block, packed) {
    const raw = block.bytes;
    if (packed === raw) return;
    if (raw.length === block.textLength && this.inputs.length < MAX_PENDING_BLOCKS) {
      this.inputs.push(raw);
    } else {
      raw.buffer.transfer?.(0);
    }
    block.bytes = packed;
  }

  compress(block) {
    if (this.worker && this.pending.length < MAX_PENDING_BLOCKS) {
      try {
        // 保留原始字节，线程失败时不用重新读文件。队列满时直接同步处理。
        this.worker.postMessage(block.bytes);
        this.pending.push(block);
        return;
      } catch {
        this.stopWorker();
      }
    }
    this.replaceBytes(block, this.codec.pack(block.bytes));
  }

  stopWorker() {
    if (!this.worker) return;
    this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null;
    this.worker.terminate();
    this.worker = null;
    if (!this.closed) {
      for (const block of this.pending) this.replaceBytes(block, this.codec.pack(block.bytes));
    }
    this.pending.length = 0;
  }

  read(block) {
    if (this.cache.has(block)) return this.cache.get(block);
    if (!block.bytes) throw new Error("Streamed block released");
    const text = decoder.decode(this.codec.unpack(block.bytes, block.rawLength));
    if (this.cache.size >= CACHE_SIZE) this.cache.delete(this.cache.keys().next().value);
    this.cache.set(block, text);
    return text;
  }

  // Only transfer scratch buffers. The editor and outstanding save snapshots
  // must retain ownership of the original compressed bytes.
  blockReader(length) {
    const { chunks } = this.builder;
    if (this.closed || !chunks.length
      || chunks.reduce((sum, block) => sum + block.textLength, 0) !== length) return null;
    return (index, scratch) => {
      const { bytes, rawLength } = chunks[index];
      const capacity = scratch?.byteLength >= bytes.length
        ? scratch : new ArrayBuffer(bytes.length);
      const copy = new Uint8Array(capacity, 0, bytes.length);
      copy.set(bytes);
      return { bytes: copy, rawLength, final: index + 1 === chunks.length };
    };
  }

  accept(text) {
    const { chunks } = this.builder;
    const last = chunks.length - 1;
    this.builder.acceptChunk(text);
    // finish() 还可能把末尾的 CR 追加到最后一个块。
    if (last >= 0 && chunks.length > last + 1) {
      chunks[last] = new StoredBlock(this, chunks[last]);
    }
  }

  finish() {
    // 统一换行前完成剩余压缩，模型交给编辑器后不再替换原始块。
    this.stopWorker();
    const { chunks } = this.builder;
    // Monaco 统一混合换行符时会逐块替换原文，及时释放旧块。
    this.builder.chunks = new Proxy(chunks, {
      set: (target, index, chunk) => {
        const old = target[index];
        if (old instanceof StoredBlock) {
          target[index] = new StoredBlock(this, chunk);
          this.cache.delete(old);
          old.release();
        } else {
          target[index] = chunk;
        }
        return true;
      },
    });
    const factory = this.builder.finish();
    const last = chunks.length - 1;
    chunks[last] = new StoredBlock(this, chunks[last]);
    return {
      blockStore: this,
      create: defaultEOL => {
        const { textBuffer, disposable } = factory.create(defaultEOL);
        this.releaseInputs();
        this.codec.hashTable = null;
        return {
          textBuffer,
          disposable: {
            dispose: () => {
              try { disposable.dispose(); } finally { this.dispose(); }
            },
          },
        };
      },
    };
  }

  // 保存过程中即使关闭标签，下一次写入回执到达后仍要能读快照。
  retainSnapshot() {
    this.snapshots++;
    return () => {
      this.snapshots--;
      if (this.closed) this.dispose();
    };
  }

  releaseInputs() {
    for (const raw of this.inputs) raw.buffer.transfer?.(0);
    this.inputs.length = 0;
  }

  dispose() {
    this.closed = true;
    this.stopWorker();
    if (this.snapshots) return;
    this.releaseInputs();
    this.cache.clear();
    for (const block of this.builder.chunks) {
      if (block instanceof StoredBlock) block.release();
    }
    this.builder.chunks.length = 0;
    this.codec.dispose();
  }
}
