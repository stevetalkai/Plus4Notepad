import { keyword, readQualifiedName } from "./parser.js";

const reserved = new Set([
  "WHERE",
  "JOIN",
  "LEFT",
  "RIGHT",
  "INNER",
  "OUTER",
  "ON",
  "ORDER",
  "GROUP",
  "SET",
  "LIMIT",
  "UNION",
  "RETURNING",
  "FULL",
  "CROSS",
]);
export function candidates(snapshot, offset) {
  const { groups, tables, text } = snapshot;
  const aliases = new Map();
  const group = groups.find((g) => g[0].start <= offset && offset <= g.at(-1).end + 1) || [];
  for (let i = 0; i < group.length; i++) {
    if (!["FROM", "JOIN", "UPDATE", "INTO"].includes(keyword(group[i]))) continue;
    const ref = readQualifiedName(group, i + 1);
    if (!ref) continue;
    const next = ref.nextIndex;
    const alias = group[next + (keyword(group[next]) === "AS" ? 1 : 0)];
    if (["word", "identifier"].includes(alias?.type) && !reserved.has(keyword(alias))) {
      aliases.set(alias.value.toLowerCase(), ref.lookupName);
    }
  }
  const prefix = text.slice(Math.max(0, offset - 256), offset);
  const owner = /([\w$.]+)\.\w*$/u.exec(prefix)?.[1].toLowerCase();
  const ownerKey = owner && (aliases.get(owner) || JSON.stringify(owner.split(".")));
  const results = new Set(owner ? [] : aliases.keys());
  for (const [key, table] of tables) {
    if (ownerKey && key !== ownerKey) continue;
    if (!owner) results.add(table.name);
    for (const c of table.definition?.columns || []) results.add(c.name);
  }
  return Array.from(results);
}
