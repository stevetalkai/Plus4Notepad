import { keyword, tokenizeSQL } from "./parser.js";

const words = new Set(
  (
    "SELECT FROM WHERE AND OR ORDER BY GROUP HAVING LIMIT OFFSET JOIN LEFT RIGHT INNER OUTER CROSS FULL " +
    "ON AS UNION ALL DISTINCT IN EXISTS LIKE IS NOT NULL ASC DESC INSERT INTO VALUES UPDATE SET DELETE CREATE ALTER DROP " +
    "TABLE INDEX PRIMARY KEY FOREIGN REFERENCES UNIQUE DEFAULT CONSTRAINT CHECK RETURNING CASE WHEN THEN ELSE END WITH " +
    "TRUNCATE CASCADE BEGIN COMMIT ROLLBACK"
  ).split(" "),
);
const breaks = new Set("FROM WHERE ORDER GROUP HAVING LIMIT OFFSET UNION RETURNING VALUES SET".split(" "));

// Change whitespace between tokens only. Never re-serialize literals or merge operators.
export function formatSQL(text, action) {
  const tokens = tokenizeSQL(text, true);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  let output = "",
    end = 0,
    depth = 0,
    multiline = false,
    previous;
  for (const token of tokens) {
    const word = keyword(token);
    let gap = text.slice(end, token.start);
    let raw = token.raw;
    if (action === "upper" || action === "lower") {
      if (words.has(word) && previous?.raw !== ".") raw = action === "upper" ? word : word.toLowerCase();
    } else if (previous) {
      const comment = previous.type === "comment" || token.type === "comment";
      if (comment || (previous.type === "string" && token.type === "string")) {
        // Line endings can be part of the SQL grammar.
      } else if (action === "compact") {
        gap = gap ? " " : "";
      } else {
        if (previous.raw === ";") gap = eol;
        else if (raw === ")" && depth === 1 && multiline) gap = eol;
        else if (depth === 0 && breaks.has(word)) gap = eol;
        else if (previous.raw === "," && (depth === 0 || (depth === 1 && multiline))) gap = eol + "  ";
        else if (previous.raw === "(" && depth === 1 && multiline) gap = eol + "  ";
        else if (gap || previous.raw === ",") gap = " ";
      }
    }
    if (word === "CREATE" && !depth) multiline = true;
    if (raw === ";") multiline = false;
    if (raw === "(") depth++;
    if (raw === ")") depth--;
    output += gap + raw;
    end = token.end;
    previous = token;
  }
  return output + text.slice(end);
}

export function checkSQL({ text, groups, statements }) {
  const issues = [];
  const stack = [];
  for (const token of tokenizeSQL(text, true)) {
    const { raw, start, type } = token;
    if (raw === "(") stack.push(start);
    if (raw === ")" && stack.pop() === undefined) issues.push({ offset: start, key: "paren" });
    if (type === "comment" && raw.startsWith("/*") && !raw.endsWith("*/"))
      issues.push({ offset: start, key: "quote" });
    if (type === "identifier" || type === "string") {
      const end = raw[0] === "[" ? "]" : raw[0] === "$" ? raw.match(/^\$\w*?\$/)?.[0] : raw[0];
      if (!end || raw.length < end.length * 2 || !raw.endsWith(end))
        issues.push({ offset: start, key: "quote" });
    }
  }
  for (const offset of stack) issues.push({ offset, key: "paren" });
  for (const s of statements) {
    for (const row of s.issueRows || []) issues.push({ offset: s.cellOffsets[row - 1][0], key: "shape" });
    if (s.dangerous) issues.push({ offset: s.tableRange.start, key: "allRows" });
    if (s.condition && /^\s*\(*\s*(?:true|1\s*=\s*1|0\s*=\s*0)\s*\)*\s*$/i.test(s.condition)) {
      issues.push({ offset: s.tableRange.start, key: "always" });
    }
  }
  for (const g of groups) {
    const kind = keyword(g[0]);
    if (kind === "TRUNCATE" || (kind === "DROP" && keyword(g[1]) === "TABLE")) {
      issues.push({ offset: g[0].start, key: kind === "DROP" ? "drop" : "truncate" });
    }
  }
  return issues.sort((a, b) => a.offset - b.offset);
}

export function applyFormat(editor, model, action) {
  if (editor.getRawOptions?.().readOnly || editor.getModel() !== model || editor.getSelections().length !== 1) return;
  const selection = editor.getSelection();
  const range = selection.isEmpty() ? model.getFullModelRange() : selection;
  const source = model.getValueInRange(range);
  const text = formatSQL(source, action);
  if (source === text) return;
  editor.pushUndoStop();
  editor.executeEdits("sql-tools", [{ range, text, forceMoveMarkers: true }]);
  editor.pushUndoStop();
  editor.focus();
}
