// 只有尚未被运行时回收的原始文本块才能复用。弱引用不延长文件或模型的寿命。
let previousBlocks = [];

function sameBytes(left, right) {
  const count = Math.floor(left.length / 4);
  if (left.byteOffset % 4 === 0) {
    const a = new Uint32Array(left.buffer, left.byteOffset, count);
    const b = new Uint32Array(right.buffer, 0, count);
    for (let i = 0; i < count; i++) if (a[i] !== b[i]) return false;
  }
  const start = left.byteOffset % 4 === 0 ? count * 4 : 0;
  for (let i = start; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

// 按原始字节比较，绝不按文件名、大小、时间戳决定内容是否相同。
// 重用一个区间大小的临时数组，避免在重开时同时保留两份解码后的全文。
export function createUTF8Reuse(builder, byteSize, encodingLabel) {
  if (byteSize < 256 * 1024 * 1024 || encodingLabel !== "utf-8" ||
      typeof WeakRef !== "function" || !Array.isArray(builder.chunks) ||
      typeof TextEncoder.prototype.encodeInto !== "function") return null;

  const previous = previousBlocks;
  const encoder = new TextEncoder();
  let scratch = new Uint8Array(0);
  return {
    match(bytes) {
      let index = builder.chunks.length;
      if (index >= previous.length) return null;
      if (scratch.length < bytes.length) scratch = new Uint8Array(bytes.length);
      const parts = [];
      let offset = 0;
      while (offset < bytes.length) {
        const block = previous[index++]?.deref();
        if (!block || block.bytes === null) return null;
        const text = block.buffer;
        if (!text) return null;
        const { read, written } = encoder.encodeInto(text, scratch.subarray(offset, bytes.length));
        if (read !== text.length) return null;
        parts.push(text);
        offset += written;
      }
      return sameBytes(bytes, scratch) ? parts : null;
    },
    remember() {
      previousBlocks = builder.chunks.map(chunk => new WeakRef(chunk));
    },
  };
}
