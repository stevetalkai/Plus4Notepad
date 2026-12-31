import { createCSVScanner } from "../recordScanner.js";

const MAX_GROUPS = 10000;
const MAX_CHARS = 512;
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

// Stream the same normalized CSV as the table. Only the two chosen fields
// and running totals survive a record boundary, even on multi-GB documents.
export function createChartBuilder(delimiter, { group, value, header }) {
  const groups = new Map();
  let label = "", raw = "", used = 0, skipped = 0, error;
  const scan = createCSVScanner({
    delimiter, fieldLimit: MAX_CHARS,
    projection: {
      columns: new Set([group, value]),
      cell(column, text) {
        if (column === group) label = text;
        if (column === value) raw = text;
      },
    },
    onBoundary(index) {
      const key = label;
      const field = raw;
      label = raw = "";
      if ((index === 0 && header) || error) return;
      // The scanner keeps one extra unit to flag truncation, even if it is whitespace.
      if (key.length > MAX_CHARS || field.length > MAX_CHARS) {
        error = "too_long";
        return;
      }
      const cell = field.trim();
      const number = value < 0 ? 1 : Number(cell);
      if (!key.trim() || !Number.isFinite(number) || (value >= 0 && !numeric.test(cell))) {
        skipped++;
        return;
      }
      let item = groups.get(key);
      if (!item) {
        if (groups.size >= MAX_GROUPS) {
          error = "too_many";
          return;
        }
        item = { label: key, sum: 0, count: 0 };
        groups.set(key, item);
      }
      item.sum += number;
      if (!Number.isFinite(item.sum)) error = "overflow";
      item.count++;
      used++;
    },
  });
  return (chunk, final) => {
    const summary = scan(chunk, final);
    if (error) return { error };
    if (!final) return null;
    if (summary.totalIssues) return { error: "invalid" };
    return { groups: [...groups.values()], used, skipped };
  };
}

// Keep the SVG small. Combine remaining categories for a pie only when
// values are additive. Never add averages or hide negative slices.
export function chartSeries(groups, kind, average, sort = "auto") {
  const items = groups.map(({ label, sum, count }) => ({ label, value: average ? sum / count : sum }));
  if (!items.length) return { error: "empty" };
  if (kind === "pie") {
    const total = items.reduce((n, p) => n + p.value, 0);
    if (total <= 0 || items.some(p => p.value < 0)) return { error: "positive" };
    if (!Number.isFinite(total)) return { error: "overflow" };
    const slices = items.filter(p => p.value > 0).sort((a, b) => b.value - a.value);
    if (slices.length > 10) {
      if (average) return { error: "pie_average" };
      const rest = slices.splice(9);
      slices.push({ label: null, value: rest.reduce((n, p) => n + p.value, 0) });
    }
    if (sort === "asc") slices.sort((a, b) => a.value - b.value);
    return { items: slices, total };
  }
  if (sort === "asc") items.sort((a, b) => a.value - b.value);
  else if (sort === "desc" || kind === "bar") items.sort((a, b) => b.value - a.value);
  else if (items.every(p => numeric.test(p.label))) items.sort((a, b) => Number(a.label) - Number(b.label));
  return { items: items.slice(0, 20), limited: items.length > 20 };
}
