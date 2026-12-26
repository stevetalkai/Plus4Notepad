import React, { useEffect, useMemo, useState } from "react";
import { describeRange, scanDump, readStatement } from "./largeSQL.js";
import { PanelGrid } from "./PanelGrid.jsx";

export function LargePanel({ editor, model, jump, t }) {
  const [entry, setEntry] = useState(null);
  const [list, setList] = useState([]);
  const [percent, setPercent] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const scan = scanDump(model);
    const names = new Map();
    const ranges = [];
    let timer,
      pending = [],
      current,
      last = 0,
      finished = false;
    function locate() {
      if (editor.getModel() !== model) return;
      const pos = model.getOffsetAt(editor.getPosition());
      let a = 0,
        b = ranges.length;
      while (a < b) {
        const mid = (a + b) >>> 1;
        if (ranges[mid].start <= pos) a = mid + 1;
        else b = mid;
      }
      const found = ranges[a - 1];
      if (found && pos <= found.end + 1 && current?.start !== found.start) {
        current = describeRange(model, found);
        setEntry(current);
      }
    }
    function step() {
      if (editor.getModel() !== model || model.isDisposed()) return;
      const until = performance.now() + 7;
      do {
        if (!pending.length) {
          const next = scan.next();
          if (next.done) {
            finished = true;
            break;
          }
          pending = next.value.ranges.reverse();
          last = next.value.from;
          if (!current && next.value.start >= 0 && last - next.value.start >= 131072) {
            const first = describeRange(model, { start: next.value.start, end: last, partial: true });
            if (first?.kind === "INSERT") {
              current = first;
              setEntry(first);
            }
          }
        }
        if (!pending.length) continue;
        const range = pending.pop();
        ranges.push(range);
        const info = describeRange(model, range);
        if (info && !names.has(info.name)) names.set(info.name, info);
        if (!current && info) {
          current = info;
          setEntry(info);
        }
      } while (performance.now() < until);
      locate();
      setList((prev) => (prev.length === names.size ? prev : Array.from(names.values())));
      setPercent(finished ? 100 : Math.min(99, Math.floor((100 * last) / model.getValueLength())));
      if (!finished) timer = setTimeout(step, 12);
    }
    const listen = editor.onDidChangeCursorPosition(locate);
    step();
    return () => {
      clearTimeout(timer);
      listen.dispose();
      scan.return();
    };
  }, [editor, model, paused]);
  const { item, truncated } = useMemo(() => (entry ? readStatement(model, entry) : {}), [entry, model]);
  return (
    <section className="sql-panel">
      <header className="sql-actions">
        <select
          aria-label={t.tables}
          value={entry?.name || ""}
          onChange={(e) => {
            const hit = list.find((s) => s.name === e.target.value);
            if (hit) {
              setEntry(hit);
              jump(hit.start);
            }
          }}
        >
          {list.map((s) => (
            <option key={s.name}>{s.name}</option>
          ))}
        </select>
        <span>{percent}%</span>
        {percent < 100 && (
          <button data-testid={paused ? "sql-restart" : "sql-cancel"} onClick={() => setPaused(!paused)}>
            {paused ? t.restart : t.cancel}
          </button>
        )}
      </header>
      <div className="sql-message">
        {t.large} · {entry?.kind} {entry?.name}
      </div>
      {truncated && <div className="sql-message warning">{t.truncated}</div>}
      {item ? (
        <PanelGrid key={entry.start} item={item} t={t} jump={jump} base={entry.start} />
      ) : (
        <div className="sql-message">{percent < 100 && !paused ? t.busy : t.empty}</div>
      )}
      <footer>{t.symbolicNote}</footer>
    </section>
  );
}
