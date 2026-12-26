import { keyword, readQualifiedName, tokenizeSQL, parseSQLTablePreviews } from "./parser.js";

export function readRange(model, start, end) {
  const a = model.getPositionAt(start);
  const b = model.getPositionAt(Math.min(end, model.getValueLength()));
  return model.getValueInRange({
    startLineNumber: a.lineNumber,
    startColumn: a.column,
    endLineNumber: b.lineNumber,
    endColumn: b.column,
  });
}

// Yield after each bounded read. Retain offsets, never the entire dump.
export function* scanDump(model, block = 65536) {
  const length = model.getValueLength();
  let start = -1,
    quote = "",
    comment = 0,
    skip = 0,
    line = false;
  for (let from = 0; from < length;) {
    const text = readRange(model, from, from + block + 130);
    const limit = Math.min(block, text.length);
    if (!limit) break;
    const ranges = [];
    let i = skip;
    for (; i < limit; i++) {
      const ch = text[i],
        next = text[i + 1];
      if (line) {
        if (ch === "\n" || ch === "\r") line = false;
        continue;
      }
      if (comment) {
        if (ch === "/" && next === "*") {
          comment++;
          i++;
        } else if (ch === "*" && next === "/") {
          comment--;
          i++;
        }
        continue;
      }
      if (quote) {
        if (ch === "\\" && quote !== "]" && quote.length === 1) i++;
        else if (text.startsWith(quote, i)) {
          if (quote.length === 1 && next === quote) i++;
          else {
            i += quote.length - 1;
            quote = "";
          }
        }
        continue;
      }
      if (ch === "#" || (ch === "-" && next === "-")) {
        line = true;
        continue;
      }
      if (ch === "/" && next === "*") {
        comment = 1;
        i++;
        continue;
      }
      if (ch === ";") {
        if (start >= 0) ranges.push({ start, end: from + i });
        start = -1;
        continue;
      }
      if (start < 0 && !/\s/.test(ch)) start = from + i;
      if (ch === "[" || ch === "'" || ch === '"' || ch === "`") quote = ch === "[" ? "]" : ch;
      if (ch === "$") {
        const tag = /^\$(?:[a-z_]\w{0,124})?\$/i.exec(text.slice(i, i + 128))?.[0];
        if (tag) {
          quote = tag;
          i += tag.length - 1;
        }
      }
    }
    skip = i - limit;
    from += limit;
    if (from >= length && start >= 0) ranges.push({ start, end: length });
    yield { ranges, from, start };
  }
}

export function describeRange(model, range) {
  const tokens = tokenizeSQL(readRange(model, range.start, Math.min(range.end, range.start + 180)));
  const kind = keyword(tokens[0]);
  const prefix = { CREATE: "TABLE", INSERT: "INTO", UPDATE: "UPDATE", DELETE: "FROM" }[kind];
  if (!prefix) return null;
  let i = tokens.findIndex((t) => keyword(t) === prefix);
  if (i < 0) return null;
  i++;
  while (["IF", "NOT", "EXISTS", "IGNORE", "ONLY"].includes(keyword(tokens[i]))) i++;
  const table = readQualifiedName(tokens, i);
  if (!table) return null;
  return { ...range, name: table.displayName, kind };
}

export function readStatement(model, range) {
  const truncated = range.partial === true || range.end - range.start > 131072;
  const text = readRange(model, range.start, Math.min(range.end, range.start + 131072));
  if (truncated && range.kind !== "INSERT") return { truncated };
  let source = text;
  if (truncated) {
    let depth = 0,
      end = 0,
      values = false,
      count = 0;
    for (const token of tokenizeSQL(text)) {
      if (!depth && keyword(token) === "VALUES") values = true;
      if (token.raw === "(") depth++;
      if (token.raw === ")" && --depth === 0 && values) {
        end = token.end;
        if (++count === 100) break;
      }
    }
    source = text.slice(0, end);
  }
  const [item] = parseSQLTablePreviews(source, { inspect: true });
  return { truncated, item };
}
