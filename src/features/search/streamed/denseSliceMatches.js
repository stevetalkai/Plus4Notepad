import { SearchParams, Searcher } from "monaco-editor/esm/vs/editor/common/model/textModelSearch.js";
import { PositionOffsetTransformer } from "monaco-editor/esm/vs/editor/common/core/text/positionToOffset.js";

// 一个片段里可能有几十万处命中。沿用 Monaco 的搜索规则，逐条交给计数器，
// 避免在等待下一片之前就把所有命中存成数组。跨行正则仍只读取当前片及重叠区。
export function* denseSliceMatches(model, range, params) {
  const { query, isRegex, matchCase, wordSeparators } = params;
  const data = new SearchParams(query, isRegex, matchCase, wordSeparators).parseSearchRequest();
  const searcher = new Searcher(data.wordSeparators, data.regex);
  if (data.regex.multiline) {
    const text = model.getValueInRange(range, 1 /* LF */);
    const positions = new PositionOffsetTransformer(text);
    let match;
    while ((match = searcher.next(text))) {
      const start = positions.getPosition(match.index);
      const end = positions.getPosition(match.index + match[0].length);
      yield {
        ...(params.expand && { replacement: params.expand(match) }),
        startLineNumber: start.lineNumber + range.startLineNumber - 1,
        startColumn: start.column + (start.lineNumber === 1 ? range.startColumn - 1 : 0),
        endLineNumber: end.lineNumber + range.startLineNumber - 1,
        endColumn: end.column + (end.lineNumber === 1 ? range.startColumn - 1 : 0),
      };
    }
    return;
  }
  for (let line = range.startLineNumber; line <= range.endLineNumber; line++) {
    const value = model.getLineContent(line);
    const base = line === range.startLineNumber ? range.startColumn - 1 : 0;
    const text = value.slice(base, line === range.endLineNumber ? range.endColumn - 1 : value.length);
    searcher.reset(0);
    let match;
    while ((match = searcher.next(text))) {
      const startColumn = base + match.index + 1;
      const hit = { startLineNumber: line, startColumn, endLineNumber: line, endColumn: startColumn + match[0].length };
      if (params.expand) hit.replacement = params.expand(match);
      yield hit;
    }
  }
}
