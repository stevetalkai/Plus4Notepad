import { createCSVScanner } from "./recordScanner.js";

export const PAGE = 64;

// Each entry is the first character and physical line of a page. Typed storage
// avoids creating a pair of JS numbers per page and a second copy at the end.
export function createIndexBuilder(delimiter) {
  let anchors = new Uint32Array(256);
  let used = 0;
  const scan = createCSVScanner({
    delimiter,
    onBoundary(n, offset, line) {
      if (n % PAGE) return;
      if (used === anchors.length) {
        const larger = new Uint32Array(2 * used);
        larger.set(anchors);
        anchors = larger;
      }
      anchors[used++] = offset;
      anchors[used++] = line;
    },
  });
  return (chunk, final) => {
    const result = scan(chunk, final);
    if (!result) return null;
    const { totalRecords, maxColumns, issues, totalIssues } = result;
    return { anchors: anchors.subarray(0, used), totalRecords, maxColumns, issues, totalIssues };
  };
}
