import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/zh-Hans.js';
import { contributions } from '../../extensions.js';
import { CSVTablePreview } from './CSVTablePreview.jsx';
import { createCSVCellEdits } from './cellEdits.js';
import { buildCSVTableView } from './parser.js';
import { createCSVPreviewScheduler } from './previewData.js';
import { createCSVPreviewLoader } from './previewLoader.js';

const preferences = new WeakMap();

export function CSVPreview({ entry, editorRef, locale, busy, notify }) {
  const { buffer: model, metadata } = entry;
  const [source, setSource] = useState(null);
  const [selectedLine, setSelectedLine] = useState(null);
  const [options, setOptions] = useState(() => preferences.get(entry) ?? { delimiterMode: 'auto', hasHeaderRow: true });
  const latest = useRef(null);
  const loader = useMemo(() => createCSVPreviewLoader(next => {
    latest.current = next;
    setSource(next);
  }), []);
  const refresh = useMemo(() => cell => loader.load(model, metadata.id, metadata.name, options, cell),
    [loader, model, metadata.id, metadata.name, options]);
  const scheduler = useMemo(() => createCSVPreviewScheduler({ onRun: () => refresh() }), [refresh]);
  const largeEdits = contributions("csvRangeEditing")[0];
  const cellEdits = useMemo(() => createCSVCellEdits({
    largeEdits, currentPreview: () => latest.current, currentEditor: () => editorRef.current, refresh,
  }), [editorRef, refresh, largeEdits]);
  useLayoutEffect(() => {
    scheduler.setEnabled(true);
    scheduler.runNow();
    const listener = model.onDidChangeContent(() => scheduler.schedule());
    entry.finishEditing = cellEdits.finishPending;
    return () => {
      delete entry.finishEditing;
      listener.dispose();
      scheduler.dispose();
      loader.clear();
    };
  }, [entry, scheduler, model, cellEdits, loader]);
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

  const hint = t('app.csv_table.edit_cell');
  const editHint = source.parsed.streamed ? largeEdits?.label(hint) : hint;
  const preview = {
    ...options, view, editSource: source, cellEdits, status: 'ready', selectedLine,
    tableLabels: { hint: editHint, conflict: t('app.csv_table.edit_unconfirmed') },
    setDelimiterMode: delimiterMode => configure({ delimiterMode }),
    setHasHeaderRow: hasHeaderRow => configure({ hasHeaderRow }),
    revealIssue, selectRow: revealIssue,
  };
  const render = tools => <CSVTablePreview preview={preview} interfaceLanguages={languages} tools={tools} />;
  const Tools = contributions('csvTools')[0];
  return Tools ? <Tools preview={preview} locale={locale} name={metadata.name} busy={busy} notify={notify}>{render}</Tools> : render();
}
