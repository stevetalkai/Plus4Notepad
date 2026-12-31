import { StreamedBlockCodec } from "./streamedBlockCodec.js";

const codec = new StreamedBlockCodec();
// 如果某条消息无法读取，仍须按顺序回复，主线程会保留对应的原文。
self.onmessageerror = () => self.postMessage(null);
self.onmessage = ({ data }) => {
  const packed = codec.pack(data);
  if (packed === data) self.postMessage(null);
  else {
    data.buffer.transfer?.(0);
    self.postMessage(packed, [packed.buffer]);
  }
};
