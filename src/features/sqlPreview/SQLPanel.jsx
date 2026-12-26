import React, { useEffect, useMemo, useState } from "react";
import { inspectSQL, statementAt } from "./panelModel.js";
import { panelStrings } from "./panelStrings.js";
import { PanelGrid } from "./PanelGrid.jsx";
import { LargePanel } from "./LargePanel.jsx";
import { Checks } from "./Checks.jsx";
import { candidates } from "./candidates.js";
import { contributions } from "../../extensions.js";
import { monaco } from "../editor/runtime.js";
import "./SQLPanel.css";

function useDocument({ editor, documentID, entries }) {
  const [snapshot, setSnapshot] = useState(null);
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    if (!editor) return;
    let timer, current;
    function select() {
      if (!current || current.model !== editor.getModel()) return;
      const offset = current.model.getOffsetAt(editor.getPosition());
      setSelected(statementAt(current.statements, offset));
    }
    function refresh() {
      clearTimeout(timer);
      const model = editor.getModel();
      if (!model || model !== entries.get(documentID)?.buffer || model.isDisposed()) return;
      const version = model.getVersionId();
      if (model.streamed || model.performanceLarge || model.getValueLength() > 524288) {
        setSnapshot({ large: true, model, version });
        return;
      }
      const text = model.getValue();
      current = { ...inspectSQL(text), model, version };
      setSnapshot(current);
      select();
    }
    function reset() {
      current = null;
      setSnapshot(null);
      setSelected(null);
      clearTimeout(timer);
      timer = setTimeout(refresh, 160);
    }
    const completions = monaco.languages.registerCompletionItemProvider("sql", {
      triggerCharacters: ["."],
      provideCompletionItems(model, pos) {
        if (
          model !== editor.getModel() ||
          model !== entries.get(documentID)?.buffer ||
          model.getValueLength() > 524288 ||
          model.streamed || model.performanceLarge
        )
          return;
        const data = current || inspectSQL(model.getValue());
        const word = model.getWordUntilPosition(pos);
        const range = new monaco.Range(pos.lineNumber, word.startColumn, pos.lineNumber, word.endColumn);
        return {
          suggestions: candidates(data, model.getOffsetAt(pos)).map((label) => ({
            label,
            insertText: label,
            range,
            kind: monaco.languages.CompletionItemKind.Field,
          })),
        };
      },
    });
    const subscriptions = [
      editor.onDidChangeModel(reset),
      editor.onDidChangeModelContent(reset),
      editor.onDidChangeCursorPosition(select),
      completions,
    ];
    refresh();
    return () => {
      clearTimeout(timer);
      subscriptions.forEach((s) => s.dispose());
    };
  }, [editor, documentID, entries]);
  return { snapshot, selected };
}

export function SQLPanel(props) {
  const { editorRef, session, locale, notify, busy } = props;
  const { activeId: documentID, entries } = session;
  const [editor, setEditor] = useState(editorRef.current);
  useEffect(() => { setEditor(editorRef.current); }, [editorRef]);
  const tools = contributions('sqlPanelTools')[0];
  const { snapshot, selected } = useDocument({ editor, documentID, entries });
  const t = useMemo(() => panelStrings([locale]), [locale]);
  const [nav, setNav] = useState(false);
  const [view, setView] = useState("inspect");
  const model = snapshot?.model;
  const valid = () =>
    model &&
    !model.isDisposed() &&
    model === editor.getModel() &&
    entries.get(documentID)?.buffer === model &&
    model.getVersionId() === snapshot.version;
  const line = (offset) => model.getPositionAt(offset).lineNumber;
  function jump(offset) {
    if (!valid() || busy) return;
    const pos = model.getPositionAt(offset);
    editor.setPosition(pos);
    editor.revealPositionInCenterIfOutsideViewport(pos);
    editor.focus();
  }
  if (!snapshot || !valid()) return <div className="sql-panel">{t.busy}</div>;
  if (snapshot.large) return <LargePanel editor={editor} model={model} jump={jump} t={t} />;
  const { tables, statements } = snapshot;
  const activeTool = tools?.items.find(item => item.id === view && item.available(selected) && tools.usable());
  const toolOpen = view === "tools";
  return (
    <section className="sql-panel" inert={busy ? "" : undefined}>
      <header className="sql-actions">
        <button aria-expanded={nav} onClick={() => setNav(!nav)}>
          {t.tables} · {tables.size}
        </button>
        <select
          aria-label="SQL"
          value={selected?.statementRange.start ?? ""}
          onChange={(e) => {
            setView("inspect");
            jump(Number(e.target.value));
          }}
        >
          {statements.map((s) => (
            <option key={s.statementRange.start} value={s.statementRange.start}>
              {line(s.statementRange.start)} · {s.kind.toUpperCase()} {s.tableName}
            </option>
          ))}
        </select>
      </header>
      <div className="sql-actions">
        <button
          aria-current={!activeTool && !toolOpen}
          onClick={() => setView("inspect")}
        >
          {t.inspect}
        </button>
        <button data-testid="sql-tools" aria-current={toolOpen} onClick={() => setView("tools")}>
          {t.tools}
        </button>
        {tools?.items.filter(item => item.available(selected)).map(({ id }) => (
          <button key={id} data-testid={"sql-" + id} aria-current={activeTool?.id === id}
            disabled={busy} onClick={() => { if (valid() && tools.guard()) setView(id); }}>
            {tools.badge} {t[id]}
          </button>
        ))}
      </div>
      <div className="sql-body">
        {nav && (
          <aside>
            {Array.from(tables, ([key, table]) => (
              <details key={key} open={key === selected?.lookupName}>
                <summary>{table.name}</summary>
                {table.definition?.columns.map((c) => (
                  <button key={c.offset} title={c.definition} onClick={() => jump(c.offset)}>
                    {c.constraints.includes("PK") ? "◆ " : ""}
                    {c.name} · {c.type}
                  </button>
                ))}
                {table.definition?.clauses.map((c) => (
                  <button key={c.offset} onClick={() => jump(c.offset)}>
                    {c.text}
                  </button>
                ))}
                {table.indexes.map((c) => (
                  <button key={c.offset} onClick={() => jump(c.offset)}>
                    INDEX {c.name}
                  </button>
                ))}
                {table.items.map((s) => (
                  <button
                    key={s.statementRange.start}
                    aria-current={selected === s}
                    onClick={() => {
                      setView("inspect");
                      jump(s.tableRange.start);
                    }}
                  >
                    {line(s.tableRange.start)} · {s.kind.toUpperCase()}
                  </button>
                ))}
              </details>
            ))}
          </aside>
        )}
        <div className="sql-content">
          {toolOpen ? (
            <Checks {...{ snapshot, t, editor, line, jump, valid }} />
          ) : activeTool ? (
            <activeTool.Panel {...{ snapshot, entries, t, line, jump, valid, locale, notify, selected, documentID }} />
          ) : selected ? (
            <PanelGrid key={selected.statementRange.start} item={selected} t={t} jump={jump} />
          ) : (
            <div className="sql-message">{t.empty}</div>
          )}
        </div>
      </div>
      <footer>{t.symbolicNote}</footer>
    </section>
  );
}
