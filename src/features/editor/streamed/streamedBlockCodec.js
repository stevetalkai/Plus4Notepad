import lz4 from "lz4js";

// 加载线程和后台线程各自复用一份临时空间。压缩无收益时保留原文。
export class StreamedBlockCodec {
  scratch = new Uint8Array(0);
  hashTable = null;

  pack(raw) {
    const bound = lz4.compressBound(raw.length);
    if (this.scratch.length < bound) this.scratch = new Uint8Array(bound);
    this.hashTable ??= new Uint32Array(65536);
    this.hashTable.fill(0);
    const size = lz4.compressBlock(raw, this.scratch, 0, raw.length, this.hashTable);
    if (!size || size >= raw.length) return raw;
    return this.scratch.slice(0, size);
  }

  unpack(bytes, rawLength) {
    if (bytes.length === rawLength) return bytes;
    // 这个块可能在后台压缩过，比主线程处理过的所有块都大。
    if (this.scratch.length < rawLength) this.scratch = new Uint8Array(rawLength);
    const length = lz4.decompressBlock(bytes, this.scratch, 0, bytes.length, 0);
    if (length !== rawLength) throw new Error("Invalid streamed block length");
    return this.scratch.subarray(0, length);
  }

  dispose() {
    this.scratch.buffer.transfer?.(0);
    this.scratch = new Uint8Array(0);
    this.hashTable = null;
  }
}
