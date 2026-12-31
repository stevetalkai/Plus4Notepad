// The source, tooltip and legend always use the original value. Avoid
// identical prefixes on a narrow axis, especially for monthly time series.
export function axisLabels(items, spacing) {
  const names = items.map(item => item.name);
  const year = names[0]?.slice(0, 4);
  const sameYear = names.every(name => /^\d{4}-\d{2}-\d{2}$/.test(name) && name.startsWith(year));
  return names.map(name => {
    const text = sameYear && spacing < 92 ? name.slice(5) : name;
    const chars = Array.from(text);
    const limit = Math.max(3, Math.floor((spacing - 4) / (/^[\d:./ -]+$/.test(text) ? 7.4 : 13)));
    if (chars.length <= limit) return text;
    const prefix = Math.floor(limit / 2);
    return chars.slice(0, prefix).join('') + '…' + chars.slice(prefix + 1 - limit).join('');
  });
}
