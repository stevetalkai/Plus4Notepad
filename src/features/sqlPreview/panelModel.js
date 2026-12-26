import { keyword, parseSQLTablePreviews, readQualifiedName, splitStatements, tokenizeSQL } from "./parser.js";

export function inspectSQL(text) {
  const statements = parseSQLTablePreviews(text, { inspect: true });
  const tables = new Map();
  for (const item of statements) {
    if (!tables.has(item.lookupName)) {
      tables.set(item.lookupName, { name: item.tableName, items: [], indexes: [] });
    }
    const table = tables.get(item.lookupName);
    table.items.push(item);
    if (item.kind === "create") table.definition = item;
  }
  const tokens = tokenizeSQL(text);
  const groups = splitStatements(tokens);
  for (const group of groups) {
    if (["DROP", "ALTER", "RENAME"].includes(keyword(group[0])) && keyword(group[1]) === "TABLE") {
      let at = 2;
      while (["IF", "EXISTS", "ONLY"].includes(keyword(group[at]))) at++;
      const ref = readQualifiedName(group, at);
      const table = tables.get(ref?.lookupName);
      if (table?.definition && table.definition.statementRange.start < group[0].start) {
        delete table.definition;
        table.indexes = [];
      }
    }
    if (keyword(group[0]) !== "CREATE") continue;
    const index = keyword(group[1]) === "UNIQUE" ? 2 : 1;
    if (keyword(group[index]) !== "INDEX") continue;
    const on = group.findIndex((token) => keyword(token) === "ON");
    if (on < 0) continue;
    const table = readQualifiedName(group, on + 1);
    const name = group[on - 1];
    const owner = tables.get(table?.lookupName);
    if (owner?.definition && owner.definition.statementRange.start < name.start) {
      owner.indexes.push({ name: name.raw, offset: name.start });
    }
  }
  return { statements, tables, groups, text };
}

export function statementAt(statements, offset) {
  let low = 0,
    high = statements.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (statements[mid].statementRange.start <= offset) low = mid + 1;
    else high = mid;
  }
  return statements[Math.max(0, low - 1)];
}

export function tableGrid(item, t) {
  switch (item.kind) {
    case "create":
      return {
        headers: [t.field, t.type, t.constraints],
        rows: item.columns.map((c) => [c.name, c.type, c.constraints.join(" · ") || "—"]),
        offset: (row) => item.columns[row].offset,
      };
    case "insert":
      return {
        headers: item.columns.map((c) => c.name),
        rows: item.rows,
        offset: (row, col) => item.cellOffsets[row][col] ?? item.cellOffsets[row][0],
      };
    case "update":
      return {
        headers: [t.field, t.updated],
        rows: item.assignments.map((a) => [a.column, a.value]),
        offset: (row) => item.assignmentOffsets[row],
      };
    case "delete":
      return {
        headers: [t.field, t.type],
        rows: item.columns.map((c) => [c.name, c.type]),
        offset: (row) => item.columns[row].offset ?? item.tableRange.start,
      };
  }
}

export function filteredRows(rows, query) {
  const pattern = query.trim().toLowerCase();
  const indexes = [];
  rows.forEach((row, index) => {
    if (!pattern || row.some((v) => v.toLowerCase().includes(pattern))) indexes.push(index);
  });
  return indexes;
}

export function copyGrid(grid, indexes) {
  const encode = (value) => (/[\t\n\r"]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value);
  return [grid.headers, ...indexes.map((i) => grid.rows[i])]
    .map((row) => row.map(encode).join("\t"))
    .join("\n");
}
