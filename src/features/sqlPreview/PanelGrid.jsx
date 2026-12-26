import React, { useEffect, useMemo, useState } from "react";
import { desktop, desktopAvailable } from '../../platform/desktop.js';
import { copyGrid, filteredRows, tableGrid } from "./panelModel.js";

export function PanelGrid({ item, t, jump, base = 0 }) {
  const [query, setQuery] = useState("");
  const [start, setStart] = useState(0);
  const [col, setCol] = useState(0);
  const [feedback, setFeedback] = useState("");
  const grid = useMemo(() => tableGrid(item, t), [item, t]);
  const indexes = useMemo(() => filteredRows(grid.rows, query), [grid, query]);
  const pageSize = Math.max(1, Math.min(100, Math.floor(2500 / Math.max(1, grid.headers.length))));
  const headers = grid.headers.slice(col, col + 50);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 1800);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    try {
      const text = copyGrid(grid, indexes);
      if (desktopAvailable) await desktop.writeClipboardText({ text, columnBlockLineCount: null });
      else await navigator.clipboard.writeText(text);
      setFeedback(t.copied);
    } catch {
      setFeedback(t.copyFailed);
    }
  }

  return (
    <>
      {item.condition && <div className="sql-message">WHERE {item.condition}</div>}
      {item.dangerous && <div className="sql-message warning">{t.allRows}</div>}
      {item.unsupported && <div className="sql-message warning">{t.unsupported}</div>}
      {!!item.issueRows?.length && (
        <div className="sql-message warning">{t.rowIssues(item.issueRows.slice(0, 8).join(", "))}</div>
      )}
      {!grid.headers.length ? (
        <div className="sql-message">{t.noSchema}</div>
      ) : (
        <>
          <div className="sql-actions">
            <input
              type="search"
              placeholder={t.search}
              aria-label={t.search}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setStart(0);
                setCol(0);
              }}
            />
            <span>
              {indexes.length} × {grid.headers.length}
            </span>
            <button onClick={copy} disabled={!indexes.length}>
              {feedback || t.copy}
            </button>
          </div>
          {(indexes.length > pageSize || grid.headers.length > 50) && (
            <div className="sql-actions">
              {indexes.length > pageSize && (
                <>
                  <button disabled={!start} onClick={() => setStart(start - pageSize)}>
                    ↑
                  </button>
                  {start + 1}–{Math.min(start + pageSize, indexes.length)}
                  <button
                    disabled={start + pageSize >= indexes.length}
                    onClick={() => setStart(start + pageSize)}
                  >
                    ↓
                  </button>
                </>
              )}
              {grid.headers.length > 50 && (
                <>
                  <button disabled={!col} onClick={() => setCol(col - 50)}>
                    ←
                  </button>
                  {col + 1}–{col + headers.length}
                  <button
                    disabled={col + headers.length >= grid.headers.length}
                    onClick={() => setCol(col + 50)}
                  >
                    →
                  </button>
                </>
              )}
            </div>
          )}
          <div className="sql-grid" key={start + "-" + col}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {headers.map((name, i) => (
                    <th key={i}>{name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {indexes.slice(start, start + pageSize).map((i) => (
                  <tr key={i}>
                    <th>{i + 1}</th>
                    {headers.map((_, j) => {
                      const v = grid.rows[i][col + j];
                      return (
                        <td key={j}>
                          <button onClick={() => jump(base + grid.offset(i, col + j))} title={v || t.missing}>
                            {v || <em>{t.missing}</em>}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
