import { createChartBuilder } from "./chart/aggregate.js";
import { createIndexBuilder } from "./indexBuilder.js";
import { StreamedBlockCodec } from "../editor/streamed/streamedBlockCodec.js";

let append;
let processed = 0;
let codec;
let decoder;
self.onmessage = ({ data: { text, bytes, rawLength, delimiter, final, chart } }) => {
  append ??= chart ? createChartBuilder(delimiter, chart) : createIndexBuilder(delimiter);
  if (bytes) {
    codec ??= new StreamedBlockCodec();
    decoder ??= new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    text = decoder.decode(codec.unpack(bytes, rawLength));
  }
  const index = append(text, final);
  if (chart) {
    processed += text.length;
    if (index) self.postMessage({ result: index });
    else self.postMessage({ processed, recycled: bytes?.buffer }, bytes ? [bytes.buffer] : []);
    return;
  }
  if (index) self.postMessage(index, [index.anchors.buffer]);
  else if (bytes) self.postMessage({ recycled: bytes.buffer }, [bytes.buffer]);
  else self.postMessage(null);
};
