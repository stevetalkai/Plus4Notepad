import { useLayoutEffect, useMemo, useRef } from "react";

// A read-only row never hosts an input. React owns its structure; only the
// plain text inside each span is updated when the slot shows another record.
export function CSVReadOnlyCells({ cells }) {
  const first = useRef(null);
  const columns = useMemo(() => Array.from({ length: cells.length }, (_, index) => (
    <td key={index} ref={index === 0 ? first : null} data-col-index={index}>
      <span className="csv-window-value" />
    </td>
  )), [cells.length]);

  useLayoutEffect(() => {
    let td = first.current;
    for (const value of cells) {
      const span = td.firstChild;
      let text = span.firstChild;
      if (!text) text = span.appendChild(document.createTextNode(""));
      if (text.data !== value || !span.hasAttribute("title")) {
        text.data = value;
        span.title = value;
        td.classList.toggle("is-empty", value === "");
      }
      td = td.nextElementSibling;
    }
  }, [cells]);
  return columns;
}
