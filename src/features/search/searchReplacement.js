import { SearchParams } from "monaco-editor/esm/vs/editor/common/model/textModelSearch.js";
import { PositionOffsetTransformer } from "monaco-editor/esm/vs/editor/common/core/text/positionToOffset.js";

// 在原文上取得捕获组。只在命中子串上再次执行正则会丢失前后断言、单词边界等上下文。
export function replacementTemplate(config) {
  const template = config.replaceText;
  if (!config.isRegex || !config.usesRegexReplacement || !template.includes("$")) return null;
  return match => template.replace(/\$(\$|&|[0-9]{1,2}|<[^>]*>|['\x60])/g, (literal, key) => {
    if (key === "$") return "$";
    if (key === "&") return match[0];
    if (key === "'" || key === "\x60") return ""; // 保持只替换命中区域的原有语义。
    if (key[0] === "<") return match.groups ? match.groups[key.slice(1, -1)] ?? "" : literal;
    const n = Number(key);
    if (n > 0 && n < match.length) return match[n] ?? "";
    if (key.length === 2 && key[0] !== "0" && Number(key[0]) < match.length) {
      return (match[key[0]] ?? "") + key[1];
    }
    return literal;
  });
}

export function documentReplacement(model, config, emitError) {
  const expand = replacementTemplate(config);
  if (!expand) return () => config.replaceText;
  // 高频批量替换直接复用扫描时的匹配。单条和小批量只在指定位置匹配，跨行时统一用 LF。
  const { regex } = new SearchParams(config.query, true, config.matchCase, null).parseSearchRequest();
  const anchored = new RegExp(regex.source, regex.flags.replace("g", "") + "y");
  let text, positions;
  return (range, match) => {
    if (match) return expand(match);
    if (regex.multiline) {
      text ??= model.getValue(1);
      positions ??= new PositionOffsetTransformer(text);
      anchored.lastIndex = positions.getOffset({ lineNumber: range.startLineNumber, column: range.startColumn });
    } else {
      text = model.getLineContent(range.startLineNumber);
      anchored.lastIndex = range.startColumn - 1;
    }
    const result = anchored.exec(text);
    if (result && result[0] === model.getValueInRange(range, 1)) return expand(result);
    emitError({ localizationKey: "app.search.results_changed" });
    return null;
  };
}
