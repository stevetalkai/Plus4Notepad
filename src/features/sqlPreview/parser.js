const SQL_LANGUAGE_ID = "sql";
const COLUMN_CONSTRAINT_KEYWORDS = new Set([
  "PRIMARY",
  "NOT",
  "NULL",
  "DEFAULT",
  "UNIQUE",
  "REFERENCES",
  "CHECK",
  "COLLATE",
  "GENERATED",
  "CONSTRAINT",
  "AUTO_INCREMENT",
  "AUTOINCREMENT",
]);
const TABLE_CONSTRAINT_KEYWORDS = new Set([
  "PRIMARY",
  "FOREIGN",
  "UNIQUE",
  "CHECK",
  "CONSTRAINT",
  "EXCLUDE",
]);

export function isSQLModel(model) {
  return model?.getLanguageId?.() === SQL_LANGUAGE_ID;
}

export function parseSQLTablePreviews(source, { inspect = false } = {}) {
  if (typeof source !== "string" || !source.trim()) {
    return [];
  }

  const schemas = new Map();
  const previews = [];
  for (const tokens of splitStatements(tokenizeSQL(source))) {
    const first = keyword(tokens[0]);
    if (first === "DROP" || first === "ALTER" || first === "RENAME") {
      invalidateTables(tokens, schemas);
      continue;
    }
    let preview;
    if (first === "CREATE") preview = parseCreateTable(source, tokens);
    if (first === "INSERT") preview = parseInsert(source, tokens, inspect);
    if (first === "DELETE") preview = parseDelete(source, tokens);
    if (first === "UPDATE") preview = parseUpdate(source, tokens);
    if (!preview) continue;
    if (preview.kind === "create") {
      const byName = new Map(preview.columns.map(column => [normalizeIdentifier(column.name), column]));
      schemas.set(preview.lookupName, { columns: preview.columns, byName, start: preview.tableRange.start });
    }
    previews.push(enrichWithSchema(preview, schemas));
  }
  return previews;
}

// An unknown schema is safer than showing stale names after a structural change.
function invalidateTables(tokens, schemas) {
  let index = keyword(tokens[1]) === "TEMPORARY" ? 2 : 1;
  if (keyword(tokens[index]) !== "TABLE") return;
  index += 1;
  while (["IF", "EXISTS", "ONLY"].includes(keyword(tokens[index]))) index += 1;
  while (index < tokens.length) {
    const table = readQualifiedName(tokens, index);
    if (!table) return;
    // Keep a new boundary even if there was no CREATE TABLE in this file.
    schemas.set(table.lookupName, { start: table.start, columns: [], byName: new Map() });
    if (tokens[table.nextIndex]?.raw !== ",") return;
    index = table.nextIndex + 1;
  }
}

export function tokenizeSQL(source, comments = false) {
  const tokens = [];
  let index = 0;

  while (index < source.length) {
    const character = source[index];
    const next = source[index + 1] || "";

    if (/\s/u.test(character)) {
      index += 1;
      continue;
    }
    if ((character === "-" && next === "-") || character === "#") {
      const start = index;
      index = skipLineComment(source, index + (character === "#" ? 1 : 2));
      if (comments) tokens.push(makeToken("comment", source, start, index));
      continue;
    }
    if (character === "/" && next === "*") {
      const start = index;
      index = skipBlockComment(source, index + 2);
      if (comments) tokens.push(makeToken("comment", source, start, index));
      continue;
    }
    if (character === "$") {
      // PostgreSQL dollar-quoted text can contain keywords, quotes and semicolons.
      const tag = /^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/u.exec(source.slice(index))?.[0];
      if (tag) {
        const close = source.indexOf(tag, index + tag.length);
        const end = close < 0 ? source.length : close + tag.length;
        tokens.push(makeToken("string", source, index, end));
        index = end;
        continue;
      }
    }
    if (character === "'") {
      const end = scanQuoted(source, index, "'", "'");
      tokens.push(makeToken("string", source, index, end));
      index = end;
      continue;
    }
    if (character === '"' || character === "`") {
      const end = scanQuoted(source, index, character, character);
      tokens.push(makeToken("identifier", source, index, end, unquoteIdentifier));
      index = end;
      continue;
    }
    if (character === "[") {
      const end = scanQuoted(source, index, "]", "]");
      tokens.push(makeToken("identifier", source, index, end, unquoteIdentifier));
      index = end;
      continue;
    }
    if (isWordStartCharacter(character)) {
      const start = index;
      index += 1;
      while (index < source.length && isWordCharacter(source[index])) {
        index += 1;
      }
      tokens.push(makeToken("word", source, start, index));
      continue;
    }
    if (/[0-9]/u.test(character)) {
      const start = index;
      index += 1;
      while (index < source.length && /[0-9a-fA-FxX._]/u.test(source[index])) {
        index += 1;
      }
      tokens.push(makeToken("number", source, start, index));
      continue;
    }

    tokens.push(makeToken("symbol", source, index, index + 1));
    index += 1;
  }

  return tokens;
}

function makeToken(type, source, start, end, valueTransform = value => value) {
  const raw = source.slice(start, end);
  return { type, raw, value: valueTransform(raw), start, end };
}

function skipLineComment(source, index) {
  while (index < source.length && source[index] !== "\n" && source[index] !== "\r") {
    index += 1;
  }
  return index;
}

function skipBlockComment(source, index) {
  let depth = 1;
  while (index < source.length && depth > 0) {
    if (source[index] === "/" && source[index + 1] === "*") {
      depth += 1;
      index += 2;
    } else if (source[index] === "*" && source[index + 1] === "/") {
      depth -= 1;
      index += 2;
    } else {
      index += 1;
    }
  }
  return index;
}

function scanQuoted(source, start, closingQuote, escapedQuote) {
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === closingQuote) {
      if (source[index + 1] === escapedQuote) {
        index += 2;
        continue;
      }
      return index + 1;
    }
    if (source[index] === "\\" && closingQuote !== "]" && index + 1 < source.length) {
      index += 2;
    } else {
      index += 1;
    }
  }
  return source.length;
}

function unquoteIdentifier(raw) {
  if (raw.startsWith("[") && raw.endsWith("]")) {
    return raw.slice(1, -1).replaceAll("]]", "]");
  }
  if (raw.length >= 2) {
    const quote = raw[0];
    return raw.slice(1, -1).replaceAll(quote + quote, quote);
  }
  return raw;
}

function isWordStartCharacter(character) {
  if (!character) return false;
  const code = character.charCodeAt(0);
  return /[A-Za-z_$@]/u.test(character) || code > 127;
}

function isWordCharacter(character) {
  if (!character) return false;
  return isWordStartCharacter(character) || /[0-9]/u.test(character);
}

export function splitStatements(tokens) {
  const statements = [];
  let start = 0;
  tokens.forEach((token, index) => {
    if (token.raw !== ";") return;
    if (index > start) statements.push(tokens.slice(start, index));
    start = index + 1;
  });
  if (start < tokens.length) statements.push(tokens.slice(start));
  return statements.filter(statement => statement.length > 0);
}

function parseCreateTable(source, tokens) {
  const tableKeywordIndex = tokens.findIndex((token, index) => index > 0 && keyword(token) === "TABLE");
  if (tableKeywordIndex < 0) return null;

  let nameIndex = tableKeywordIndex + 1;
  while (["IF", "NOT", "EXISTS"].includes(keyword(tokens[nameIndex]))) nameIndex += 1;
  const table = readQualifiedName(tokens, nameIndex);
  if (!table) return null;

  const openIndex = tokens.findIndex((token, index) => index >= table.nextIndex && token.raw === "(");
  const closeIndex = openIndex >= 0 ? matchingParenthesis(tokens, openIndex) : -1;
  if (openIndex < 0 || closeIndex < 0) return null;

  const definitions = splitTopLevel(tokens.slice(openIndex + 1, closeIndex), ",");
  const columns = definitions
    .map(group => parseColumn(source, group))
    .filter(Boolean);

  const clauses = definitions.filter(group => TABLE_CONSTRAINT_KEYWORDS.has(keyword(group[0])))
    .map(group => ({ text: sourceSlice(source, group), offset: group[0].start }));
  return basePreview("create", table, tokens, { columns, clauses });
}

function parseColumn(source, tokens) {
  if (!tokens.length || TABLE_CONSTRAINT_KEYWORDS.has(keyword(tokens[0]))) return null;
  const nameToken = tokens[0];
  if (!isNameToken(nameToken)) return null;

  let constraintIndex = tokens.length;
  for (let index = 1; index < tokens.length; index += 1) {
    if (COLUMN_CONSTRAINT_KEYWORDS.has(keyword(tokens[index]))) {
      constraintIndex = index;
      break;
    }
  }
  const typeTokens = tokens.slice(1, constraintIndex);
  const constraintTokens = tokens.slice(constraintIndex);
  const constraints = [];
  const constraintText = constraintTokens.map(token => keyword(token) || token.raw).join(" ");
  if (/\bPRIMARY\s+KEY\b/u.test(constraintText)) constraints.push("PK");
  if (/\bNOT\s+NULL\b/u.test(constraintText)) constraints.push("NOT NULL");
  if (/\bUNIQUE\b/u.test(constraintText)) constraints.push("UNIQUE");
  const defaultIndex = constraintTokens.findIndex(token => keyword(token) === "DEFAULT");
  if (defaultIndex >= 0 && constraintTokens[defaultIndex + 1]) {
    constraints.push(`DEFAULT ${constraintTokens[defaultIndex + 1].raw}`);
  }

  return {
    name: nameToken.value,
    offset: nameToken.start,
    definition: sourceSlice(source, tokens),
    type: sourceSlice(source, typeTokens) || "—",
    constraints,
  };
}

function parseInsert(source, tokens, inspect) {
  const intoIndex = tokens.findIndex(token => keyword(token) === "INTO");
  if (intoIndex < 0) return null;
  const table = readQualifiedName(tokens, intoIndex + 1);
  if (!table) return null;

  let cursor = table.nextIndex;
  let explicitColumns = [];
  const unsupported = () => inspect
    ? basePreview("insert", table, tokens, { explicitColumns, rows: [], cellOffsets: [], unsupported: true })
    : null;
  if (tokens[cursor]?.raw === "(") {
    const close = matchingParenthesis(tokens, cursor);
    if (close < 0) return unsupported();
    const parts = splitTopLevel(tokens.slice(cursor + 1, close), ",", true);
    if (parts.some(group => group.length !== 1 || !isNameToken(group[0]))) return unsupported();
    explicitColumns = parts.map(group => sourceSlice(source, group));
    cursor = close + 1;
  }

  const valuesIndex = keyword(tokens[cursor]) === "VALUES" ? cursor : -1;
  if (valuesIndex < 0) return unsupported();
  const rows = [];
  const cellOffsets = [];
  cursor = valuesIndex + 1;
  while (tokens[cursor]?.raw === "(") {
    const close = matchingParenthesis(tokens, cursor);
    if (close < 0) return unsupported();
    const cells = splitTopLevel(tokens.slice(cursor + 1, close), ",", true);
    if (inspect) cellOffsets.push(cells.map(group => group[0]?.start ?? tokens[cursor].start));
    rows.push(cells.map(group => sourceSlice(source, group)));
    if (tokens[close + 1]?.raw !== ",") break;
    cursor = close + 2;
  }
  if (!rows.length) return unsupported();

  return basePreview("insert", table, tokens, { explicitColumns, rows, cellOffsets,
    unsupported: matchingParenthesis(tokens, cursor) !== tokens.length - 1 });
}

function topLevelKeyword(tokens, start, word) {
  let depth = 0;
  for (let index = start; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.raw === "(") depth += 1;
    else if (token.raw === ")") depth -= 1;
    else if (depth === 0 && keyword(token) === word) return index;
  }
  return -1;
}

function parseDelete(source, tokens) {
  const fromIndex = topLevelKeyword(tokens, 1, "FROM");
  if (fromIndex < 0) return null;
  const table = readQualifiedName(tokens, fromIndex + 1);
  if (!table) return null;
  const whereIndex = topLevelKeyword(tokens, table.nextIndex, "WHERE");
  const condition = whereIndex >= 0 ? sourceSlice(source, tokens.slice(whereIndex + 1)) : "";
  return basePreview("delete", table, tokens, { condition, dangerous: !condition });
}

function parseUpdate(source, tokens) {
  let tableIndex = 1;
  while (["OR", "ROLLBACK", "ABORT", "REPLACE", "FAIL", "IGNORE", "LOW_PRIORITY"].includes(keyword(tokens[tableIndex]))) {
    tableIndex += 1;
  }
  const table = readQualifiedName(tokens, tableIndex);
  if (!table) return null;
  const setIndex = topLevelKeyword(tokens, table.nextIndex, "SET");
  if (setIndex < 0) return null;
  const whereIndex = topLevelKeyword(tokens, setIndex + 1, "WHERE");
  const assignmentEnd = whereIndex >= 0 ? whereIndex : tokens.length;
  const groups = splitTopLevel(tokens.slice(setIndex + 1, assignmentEnd), ",");
  const assignments = [];
  const assignmentOffsets = [];
  for (const group of groups) {
    const assignment = parseAssignment(source, group);
    if (assignment) {
      assignments.push(assignment);
      assignmentOffsets.push(group[0].start);
    }
  }
  if (!assignments.length) return null;
  const condition = whereIndex >= 0 ? sourceSlice(source, tokens.slice(whereIndex + 1)) : "";
  return basePreview("update", table, tokens, {
    assignments,
    assignmentOffsets,
    condition,
    dangerous: !condition,
  });
}

function parseAssignment(source, tokens) {
  let depth = 0;
  const equalsIndex = tokens.findIndex(token => {
    if (token.raw === "(") depth += 1;
    if (token.raw === ")") depth -= 1;
    return depth === 0 && token.raw === "=";
  });
  if (equalsIndex <= 0 || equalsIndex >= tokens.length - 1) return null;
  return {
    column: sourceSlice(source, tokens.slice(0, equalsIndex)),
    value: sourceSlice(source, tokens.slice(equalsIndex + 1)),
  };
}

function basePreview(kind, table, tokens, details) {
  return {
    kind,
    tableName: table.displayName,
    lookupName: table.lookupName,
    tableRange: { start: table.start, end: table.end },
    statementRange: { start: tokens[0].start, end: tokens.at(-1).end },
    ...details,
  };
}

function enrichWithSchema(preview, schemas) {
  if (preview.kind === "create") return preview;
  const definition = schemas.get(preview.lookupName);
  const schema = definition?.columns || [];

  if (preview.kind === "insert") {
    preview.generation = definition?.start;
    const names = preview.explicitColumns;
    const expected = names.length || schema.length || preview.rows[0]?.length || 0;
    let width = expected;
    const issueRows = [];
    preview.rows.forEach((row, index) => {
      width = Math.max(width, row.length);
      if (row.length !== expected || row.includes("")) issueRows.push(index + 1);
    });
    if (!names.length && width === schema.length) {
      return { ...preview, columns: schema, issueRows };
    }
    const columns = Array.from({ length: width }, (_, index) => {
      if (!names.length && schema[index]) return schema[index];
      const name = names[index];
      return (name && definition?.byName.get(normalizeIdentifier(name)))
        || { name: name || `#${index + 1}`, type: "", constraints: [] };
    });
    return { ...preview, columns, issueRows };
  }

  if (preview.kind === "update") {
    const assignmentNames = preview.assignments.map(item => item.column);
    const columns = schema.length
      ? schema
      : assignmentNames.map(name => ({ name, type: "", constraints: [] }));
    return { ...preview, columns };
  }

  return { ...preview, columns: schema };
}

export function readQualifiedName(tokens, startIndex) {
  const first = tokens[startIndex];
  if (!isNameToken(first)) return null;
  const parts = [first];
  let index = startIndex + 1;
  while (tokens[index]?.raw === "." && isNameToken(tokens[index + 1])) {
    parts.push(tokens[index], tokens[index + 1]);
    index += 2;
  }
  return {
    displayName: parts.map(token => token.raw).join(""),
    // Preserve part boundaries so "sales.users" cannot match sales.users.
    lookupName: JSON.stringify(parts.filter(token => token.raw !== ".").map(token => token.value.toLowerCase())),
    start: first.start,
    end: parts.at(-1).end,
    nextIndex: index,
  };
}

function isNameToken(token) {
  return token?.type === "word" || token?.type === "identifier";
}

function matchingParenthesis(tokens, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < tokens.length; index += 1) {
    if (tokens[index].raw === "(") depth += 1;
    if (tokens[index].raw === ")") depth -= 1;
    if (depth === 0) return index;
  }
  return -1;
}

function splitTopLevel(tokens, separator, keepEmpty = false) {
  const groups = [];
  let depth = 0;
  let start = 0;
  tokens.forEach((token, index) => {
    if (token.raw === "(") depth += 1;
    if (token.raw === ")") depth -= 1;
    if (depth === 0 && token.raw === separator) {
      if (keepEmpty || index > start) groups.push(tokens.slice(start, index));
      start = index + 1;
    }
  });
  if (keepEmpty || start < tokens.length) groups.push(tokens.slice(start));
  return groups;
}

function sourceSlice(source, tokens) {
  if (!tokens.length) return "";
  return source.slice(tokens[0].start, tokens.at(-1).end).trim();
}

export function keyword(token) {
  return token?.type === "word" ? token.value.toUpperCase() : "";
}

function normalizeIdentifier(name) {
  return String(name || "")
    .replace(/^[`"\[]|[`"\]]$/gu, "")
    .toLocaleLowerCase();
}
