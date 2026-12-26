import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/zh-Hans.js';
import { contributions } from '../../extensions.js';
import { CSVTablePreview } from './CSVTablePreview.jsx';
import { createCSVCellEdits } from './cellEdits.js';
import { parseCSVText, buildCSVTableView } from './parser.js';
import { createCSVPreviewScheduler, extractCSVModelSnapshot } from './previewData.js';

const preferences = new WeakMap();

export function CSVPreview({ entry, editorRef, locale, busy, notify }) {
  const { buffer: model, metadata } = entry;
  const [source, setSource] = useState(null);
  const [selectedLine, setSelectedLine] = useState(null);
  const [options, setOptions] = useState(() => preferences.get(entry) ?? { delimiterMode: 'auto', hasHeaderRow: true });
  const latest = useRef(null);
  const scheduler = useMemo(() => createCSVPreviewScheduler({ onRun() {
    const snapshot = extractCSVModelSnapshot(model);
    if (!snapshot) return;
    const parsed = parseCSVText(snapshot.text, { ...snapshot, ...options, fileName: metadata.name });
    latest.current = { parsed, model, version: model.getVersionId(), documentKey: metadata.id, ...options };
    setSource(latest.current);
  } }), [model, metadata.id, metadata.name, options]);
  const cellEdits = useMemo(() => createCSVCellEdits({
    currentPreview: () => latest.current, currentEditor: () => editorRef.current, refresh: scheduler.runNow,
  }), [editorRef, scheduler]);
  useLayoutEffect(() => {
    scheduler.setEnabled(true);
    scheduler.runNow();
    const listener = model.onDidChangeContent(() => scheduler.schedule());
    entry.finishEditing = cellEdits.finishPending;
    return () => {
      delete entry.finishEditing;
      listener.dispose();
      scheduler.dispose();
    };
  }, [entry, scheduler, model, cellEdits]);
  const view = useMemo(() => source && buildCSVTableView(source.parsed, options), [source, options]);
  const languages = useMemo(() => [locale], [locale]);
  if (!source || !view || model !== source.model) return null;

  function configure(patch) {
    if (!cellEdits.finishPending()) return;
    const next = { ...options, ...patch };
    preferences.set(entry, next);
    setOptions(next);
  }

  function revealIssue(issue) {
    const editor = editorRef.current;
    if (!issue || busy || editor?.getModel() !== model || model.getVersionId() !== source.version) return;
    const line = issue.sourceLine ?? issue.line ?? 1;
    const end = issue.endLine ?? line;
    const from = issue.offset != null ? model.getPositionAt(issue.offset) : { lineNumber: line, column: issue.startColumn ?? issue.column ?? 1 };
    const to = issue.offset != null ? model.getPositionAt(issue.offset + (issue.length || 1))
      : { lineNumber: end, column: issue.endColumn ?? model.getLineMaxColumn(end) };
    setSelectedLine(from.lineNumber);
    editor.setSelection({ startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column });
    editor.revealLineInCenterIfOutsideViewport(from.lineNumber);
    editor.focus();
  }

  const preview = {
    ...options, view, editSource: source, cellEdits, status: 'ready', selectedLine,
    tableLabels: { hint: t('app.csv_table.edit_cell'), conflict: t('app.csv_table.edit_unconfirmed') },
    setDelimiterMode: delimiterMode => configure({ delimiterMode }),
    setHasHeaderRow: hasHeaderRow => configure({ hasHeaderRow }),
    revealIssue, selectRow: revealIssue,
  };
  const render = tools => <CSVTablePreview preview={preview} interfaceLanguages={languages} tools={tools} />;
  const Tools = contributions('csvTools')[0];
  return Tools ? <Tools preview={preview} locale={locale} name={metadata.name} busy={busy} notify={notify}>{render}</Tools> : render();
}
