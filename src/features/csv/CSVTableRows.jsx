import { memo, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { csvWindow, CSV_ROW_HEIGHT, needsRowRefresh, visibleItems } from "./virtualRows.js";
import { CSVReadOnlyCells } from "./CSVReadOnlyCells.jsx";
import "./CSVVirtualRows.css";

export function CSVTableRows({ view, streamed, activeCell, selectedLine, selectRow, cellContent, hint, emptyLabel }) {
  const body = useRef(null);
  const [viewport, setViewport] = useState({ top: 0, height: 600 });
  const virtual = view.shownRows > 120;

  useLayoutEffect(() => {
    if (!virtual) return;
    const table = body.current.closest("table");
    const wrap = table.parentElement;
    let renderedTop;
    const measure = () => {
      const top = Math.round(wrap.scrollTop);
      const height = Math.max(1, wrap.clientHeight - table.tHead.offsetHeight);
      renderedTop = top;
      setViewport(old => old.top === top && old.height === height ? old : { top, height });
    };
    const scroll = () => {
      // Finish replacing rows before WebKit paints the new scroll position.
      if (needsRowRefresh(view.shownRows, Math.round(wrap.scrollTop), renderedTop)) flushSync(measure);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    observer.observe(table.tHead);
    wrap.addEventListener("scroll", scroll, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      wrap.removeEventListener("scroll", scroll);
    };
  }, [virtual, view.shownRows]);

  const reuse = virtual && streamed && !activeCell;
  const renderRow = (index, slot) => (
    <CSVRow key={reuse ? slot : index + Number(view.hasHeaderRow)} reuse={reuse}
      view={view} index={index} virtual={virtual} activeCell={activeCell}
      selectedLine={selectedLine} selectRow={selectRow} cellContent={cellContent} hint={hint} />
  );

  let rows;
  if (!view.shownRows) {
    rows = <tr className="csv-preview-no-data-row"><td colSpan={view.shownColumns + 1}>{emptyLabel}</td></tr>;
  } else if (virtual) {
    const pinned = activeCell ? activeCell.row - Number(view.hasHeaderRow) : -1;
    const range = csvWindow(view.shownRows, viewport.top, viewport.height);
    rows = visibleItems(range, pinned, reuse).map(item => item.height
      ? <tr key={item.key} aria-hidden="true" className="csv-window-space">
          <td colSpan={view.shownColumns + 1} style={{ height: item.height }} />
        </tr>
      : renderRow(item.index, item.key));
  } else {
    rows = Array.from({ length: view.shownRows }, (_, n) => renderRow(n));
  }
  return <tbody ref={body} style={{ "--csv-row-height": CSV_ROW_HEIGHT + "px" }}>{rows}</tbody>;
}

const CSVRow = memo(function CSVRow({ view, index, virtual, reuse, activeCell, selectedLine, selectRow, cellContent, hint }) {
  const row = view.rowAt(index);
  if (!row) return (
    <tr aria-hidden="true" className="csv-window-space">
      <td colSpan={view.shownColumns + 1} style={{ height: CSV_ROW_HEIGHT }} />
    </tr>
  );
  const selected = activeCell ? activeCell.row === row.recordIndex : selectedLine === row.sourceLine;
  return (
    <tr
      aria-rowindex={row.rowNumber + 1}
      data-record-index={row.recordIndex}
      data-editable={Boolean(hint && row.editable)}
      title={row.editable ? hint : undefined}
      data-source-line={row.sourceLine}
      className={selected ? "is-selected" : undefined}
      onClick={() => selectRow?.(row)}
    >
      <th scope="row" className="csv-preview-rownum">{row.rowNumber}</th>
      {reuse ? <CSVReadOnlyCells cells={row.cells} /> : row.cells.map((cell, colIndex) => (
        <td key={colIndex} data-col-index={colIndex} className={cell === "" ? "is-empty" : undefined}>
          {cellContent(row.recordIndex, colIndex, virtual
            ? <span className="csv-window-value" title={cell}>{cell}</span>
            : cell)}
        </td>
      ))}
    </tr>
  );
});
