import { createIndexBuilder } from "./indexBuilder.js";
import { readChunk } from "./modelRanges.js";

export function startIndex(source, delimiter, accept) {
  return startScan(source, delimiter, accept);
}

function previewWorker() {
  return new Worker(new URL("./indexPreview.worker.js", import.meta.url), { type: "module" });
}

// Send at most two ranges at a time. Enqueuing an entire document would let
// the worker's inbound queue grow with the size of the file.
export function startScan(source, delimiter, accept, chart, progress, createWorker = previewWorker) {
  let worker;
  let timer;
  let offset = 0;
  let nextBlock = 0;
  let sentFinal = false;
  let stopped = false;
  function cancel() {
    stopped = true;
    worker?.terminate();
    clearTimeout(timer);
  }
  function take(recycled) {
    if (stopped || source.current?.() === false) {
      cancel();
      return null;
    }
    // Custom workers still accept text only. Never transfer the model's own bytes.
    if (worker && createWorker === previewWorker && source.readBlock) {
      if (sentFinal) return null;
      const part = source.readBlock(nextBlock++, recycled);
      sentFinal = part.final;
      return { ...part, delimiter };
    }
    if (offset >= source.length) return null;
    const text = readChunk(source, offset);
    offset += text.length;
    return { text, delimiter, final: offset === source.length };
  }
  function done(result) {
    if (stopped) return;
    cancel();
    accept(result);
  }
  function fallback() {
    if (stopped || timer != null) return;
    // Avoid scanning large charts on the UI thread if a worker cannot start.
    if (chart) return done({ error: "failed" });
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = null;
    }
    offset = 0;
    const append = createIndexBuilder(delimiter);
    const step = () => {
      const part = take();
      if (!part) return;
      const index = append(part.text, part.final);
      if (index) done(index);
      else timer = setTimeout(step, 0);
    };
    timer = setTimeout(step, 0);
  }
  function send(recycled) {
    if (!worker || stopped) return;
    try {
      const part = take(recycled);
      if (!part) return;
      if (chart) part.chart = chart;
      if (part.bytes) worker.postMessage(part, [part.bytes.buffer]);
      else worker.postMessage(part);
    } catch {
      fallback();
    }
  }
  try {
    worker = createWorker();
  } catch {
    fallback();
    return cancel;
  }
  worker.onmessage = ({ data }) => {
    if (!worker || stopped) return;
    if (source.current?.() === false) return cancel();
    if (chart && data?.result) done(data.result);
    else if (chart && data?.processed != null) {
      progress?.(data.processed);
      send(data.recycled);
    }
    else if (data?.anchors) done(data);
    else send(data?.recycled);
  };
  worker.onerror = event => {
    event.preventDefault();
    fallback();
  };
  worker.onmessageerror = fallback;
  send();
  send();
  return cancel;
}
