import { Range } from "monaco-editor/esm/vs/editor/common/core/range.js";
import { SearchParams, Searcher } from "monaco-editor/esm/vs/editor/common/model/textModelSearch.js";
import { PositionOffsetTransformer } from "monaco-editor/esm/vs/editor/common/core/text/positionToOffset.js";

const INDEX_THRESHOLD = 2_000;
const STRIDE = 256;
const indexes = new WeakMap();

// 输入关键词时先取少量位置。高频词每 256 处记录一个起点，避免为每个字符
// 分配一个 Range。大文件模型有自己的分段扫描，不能在这里取全文。
export function findDocumentMatches(model, config) {
  const { query, isRegex, matchCase } = config;
  const version = model.getVersionId?.();
  const cached = indexes.get(model);
  if (cached && cached.version === version && cached.query === query &&
      cached.isRegex === isRegex && cached.matchCase === matchCase) return cached.index;
  indexes.delete(model);
  const firstMatches = limit => model.findMatches(query, false, isRegex, matchCase, null, false, limit);
  const page = firstMatches(INDEX_THRESHOLD + 1);
  if (page.length <= INDEX_THRESHOLD) return page;
  const index = new DocumentMatchIndex(model, config, page, firstMatches);
  if (version !== undefined) indexes.set(model, { query, isRegex, matchCase, version, index });
  return index;
}

class DocumentMatchIndex {
  constructor(model, config, page, firstMatches) {
    // 仅在打开结果面板时读取更长的列表，不长期缓存这批位置。
    this.firstMatches = firstMatches;
    this.page = page;
    // Monaco 跨行搜索按 LF 匹配，CRLF 文档要用同一个坐标系定位。
    this.text = model.getValue(1 /* EndOfLinePreference.LF */);
    this.positions = model.getEOL() === "\r\n" ? new PositionOffsetTransformer(this.text) : null;
    this.model = model;
    const data = new SearchParams(config.query, config.isRegex, config.matchCase, null).parseSearchRequest();
    this.regex = data.regex;
    this.byLine = config.isRegex && !data.regex.multiline;
    this.starts = [];
    this.length = 0;
    this.scan(0, (start) => {
      if (this.length % STRIDE === 0) this.starts.push(start);
      this.length++;
    });
  }

  // 正则逐行匹配时保留完整行，确保从页中间继续时 ^、前后文和零宽匹配仍正确。
  scan(from, visit) {
    const searcher = new Searcher(null, this.regex);
    let base = this.byLine && from > 0 ? this.text.lastIndexOf("\n", from - 1) + 1 : 0;
    while (base <= this.text.length) {
      const newline = this.byLine ? this.text.indexOf("\n", base) : -1;
      const subject = this.text.slice(base, newline < 0 ? this.text.length : newline);
      searcher.reset(Math.max(0, from - base));
      let match;
      while ((match = searcher.next(subject))) {
        if (visit(base + match.index, match[0], match) === false) return;
      }
      if (newline < 0) return;
      base = newline + 1;
    }
  }

  position(offset) {
    return this.positions ? this.positions.getPosition(offset) : this.model.getPositionAt(offset);
  }

  offset(lineNumber, column) {
    const position = { lineNumber, column };
    return this.positions ? this.positions.getOffset(position) : this.model.getOffsetAt(position);
  }

  at(index) {
    if (index < this.page.length) return this.page[index];
    let remaining = index % STRIDE;
    let result;
    this.scan(this.starts[Math.floor(index / STRIDE)], (start, text) => {
      if (remaining-- > 0) return;
      result = { range: Range.fromPositions(this.position(start), this.position(start + text.length)) };
      return false;
    });
    return result;
  }

  indexOfSelection(selection) {
    const start = this.offset(selection.startLineNumber, selection.startColumn);
    const end = this.offset(selection.endLineNumber, selection.endColumn);
    let low = 0, high = this.starts.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (this.starts[mid] <= start) low = mid + 1;
      else high = mid;
    }
    if (!low) return -1;
    let index = (low - 1) * STRIDE;
    let result = -1;
    this.scan(this.starts[low - 1], (offset, text) => {
      if (offset === start && end === start + text.length) result = index;
      index++;
      return offset < start;
    });
    return result;
  }
}
