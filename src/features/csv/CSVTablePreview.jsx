import {
  useMemo,
  useState,
} from "react";

import { CSVTableRows } from "./CSVTableRows.jsx";
import { CSVCellInput } from "./CSVCellInput.jsx";
import { resolveCSVPreviewLocalization } from "./localization.js";
import { buildCSVTableView, CSVDelimiterMode } from "./parser.js";
import { contributions } from "../../extensions.js";
import { CSVChart } from "./chart/CSVChart.jsx";
import { chartLabels } from "./chart/labels.js";
import "./CSVTablePreview.css";

export function CSVTablePreview({ preview, tools, interfaceLanguages }) {
  const {
    status, view: latestView, editSource, cellEdits, tableLabels, delimiterMode, hasHeaderRow,
    selectedLine, setDelimiterMode, setHasHeaderRow, revealIssue, selectRow,
  } = preview;
  const localization = useMemo(
    () => resolveCSVPreviewLocalization(interfaceLanguages),
    [interfaceLanguages]
  );
  const [chart, setChart] = useState(null);
  const labels = useMemo(() => chartLabels(), [interfaceLanguages]);
  const Chart = contributions("csvChart")[0] ?? CSVChart;
  const showingChart = chart && chart.documentKey === editSource?.documentKey;
  const [activeCell, setActiveCell] = useState(null);
  const sourceChanged = activeCell && (activeCell.source.version !== editSource?.version
    || activeCell.source.model !== editSource?.model);
  // Keep the draft mounted even if another editor removes its entire record.
  const view = useMemo(() => sourceChanged
    ? buildCSVTableView(activeCell.source.parsed, { hasHeaderRow: activeCell.source.hasHeaderRow })
    : latestView, [activeCell, latestView, sourceChanged]);

  if (status !== "ready" || !view) {
    return <div className="csv-preview csv-preview-loading" aria-busy="true" />;
  }

  const detectedShortName = localization.delimiterShortNames[view.detectedDelimiter]
    || view.detectedDelimiter;
  const primaryIssue = view.issues?.[0] || null;

  function openChart(column) {
    if (!latestView?.headers[column] || !cellEdits?.finishPending()) return;
    setChart({ documentKey: editSource.documentKey, column });
  }

  function openCell(event) {
    if (!tableLabels.hint) return;
    if (event.target.closest("button, textarea")) return;
    const target = event.target.closest("[data-col-index]");
    const row = target?.closest("tr[data-editable='true']");
    if (!row || !cellEdits?.finishPending()) return;
    const cell = cellEdits.begin(editSource, Number(row.dataset.recordIndex), Number(target.dataset.colIndex));
    if (cell) setActiveCell(cell);
  }

  function cellContent(row, column, content) {
    if (!activeCell || activeCell.row !== row || activeCell.column !== column) return content;
    const columnName = view.headers[column].text || localization.columnHeader(column + 1);
    const rowNumber = row + (hasHeaderRow ? 0 : 1);
    const name = rowNumber ? localization.rowNumberHeader + " " + rowNumber + ", " + columnName : columnName;
    return (
      <CSVCellInput key={row + "/" + column} cell={activeCell} edits={cellEdits}
        labels={tableLabels} accessibleName={name} sourceChanged={sourceChanged} onMove={setActiveCell} />
    );
  }

  return (
    <section
      className={showingChart ? "csv-preview csv-chart-open" : "csv-preview"}
      aria-label={localization.title}
      data-csv-delimiter={view.delimiter}
      data-csv-header={String(hasHeaderRow)}
    >
      <header className="csv-preview-toolbar">
        <div className="csv-preview-heading">
          <span className="csv-preview-badge">CSV</span>
          {!view.isEmpty && (
            <span className="csv-preview-summary" data-testid="csv-preview-summary">
              {localization.summary({
                rows: view.shownRows,
                columns: view.shownColumns,
              })}
            </span>
          )}
        </div>

        <div className="csv-preview-controls">
          <label className="csv-preview-control">
            <span className="csv-preview-control-label">{localization.delimiterLabel}</span>
            <select
              className="csv-preview-select"
              aria-label={localization.delimiterLabel}
              data-testid="csv-delimiter-select"
              value={delimiterMode}
              onChange={event => setDelimiterMode?.(event.target.value)}
            >
              <option value={CSVDelimiterMode.auto}>
                {localization.delimiterAuto(detectedShortName)}
              </option>
              <option value=",">{localization.delimiterNames[","]}</option>
              <option value=";">{localization.delimiterNames[";"]}</option>
              <option value={"\t"}>{localization.delimiterNames["\t"]}</option>
            </select>
          </label>

          <label className="csv-preview-checkbox">
            <input
              type="checkbox"
              data-testid="csv-header-toggle"
              checked={hasHeaderRow}
              onChange={event => setHasHeaderRow?.(event.target.checked)}
            />
            <span>{localization.headerRowLabel}</span>
          </label>

          {!view.isEmpty && <button type="button" className="csv-chart-button"
            data-testid="csv-open-chart" onClick={() => openChart(0)}>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
              <path d="M1 8h3v7H1zM6 1h3v14H6zM11 5h3v10h-3z" />
            </svg>
            {labels.open}
          </button>}
          {tools?.actions}
        </div>
      </header>

      {primaryIssue && (
        <div
          className="csv-preview-banner is-error"
          role="alert"
          data-testid="csv-format-issue"
        >
          <span className="csv-preview-banner-icon" aria-hidden="true">!</span>
          <div className="csv-preview-banner-body">
            <strong>
              {localization.formatIssueTitle}
              {view.totalIssues > 1 && (
                <span className="csv-preview-issue-more">
                  {localization.moreIssues(view.totalIssues - 1)}
                </span>
              )}
            </strong>
            <span>
              {localization.issueMessage(primaryIssue)} {localization.formatIssueEditableHint}
            </span>
          </div>
          {revealIssue && (
            <button
              type="button"
              className="csv-preview-banner-action"
              onClick={() => revealIssue(primaryIssue)}
            >
              {localization.locateIssue}
            </button>
          )}
        </div>
      )}

      {view.truncation?.isTruncated && (
        <div
          className="csv-preview-banner is-info"
          role="status"
          data-testid="csv-truncation-notice"
        >
          <span className="csv-preview-banner-icon" aria-hidden="true">i</span>
          <div className="csv-preview-banner-body">
            <span>
              {localization.truncationNotice({
                shownRows: view.shownRows,
                totalRows: view.totalRows,
                shownColumns: view.shownColumns,
                totalColumns: view.totalColumns,
                truncatedByChars: view.truncation.truncatedByChars,
                truncatedByColumns: view.truncation.truncatedByColumns,
                maxKilobytes: view.truncation.maxKilobytes,
                totalSourceLines: view.truncation.totalSourceLines,
              })}
            </span>
          </div>
        </div>
      )}

      {tools?.panel}

      {view.isEmpty ? (
        <div className="csv-preview-empty" data-testid="csv-empty-state">
          <div className="csv-preview-empty-icon" aria-hidden="true">CSV</div>
          <strong>{localization.emptyTitle}</strong>
          <p>{localization.emptyBody}</p>
        </div>
      ) : (
        <div
          className="csv-preview-table-wrap"
          data-testid="csv-table-scroll"
        >
          <table onDoubleClick={openCell}
            className={view.shownRows > 120 ? "csv-preview-table csv-windowed" : "csv-preview-table"}
            style={view.shownRows > 120 ? { minWidth: 80 + 160 * view.shownColumns } : undefined}>
            <thead>
              <tr data-record-index={0} data-editable={hasHeaderRow && view.headers[0]?.editable}
                title={hasHeaderRow && view.headers[0]?.editable ? tableLabels.hint : undefined}>
                <th scope="col" className="csv-preview-corner">
                  {localization.rowNumberHeader}
                </th>
                {view.headers.map(header => {
                  const headerLabel = header.isGenerated
                    ? localization.columnHeader(header.index + 1)
                    : header.isEmpty
                      ? localization.emptyHeaderPlaceholder(header.index + 1)
                      : header.text;
                  return (
                    <th
                      key={header.index}
                      scope="col"
                      data-col-index={header.index}
                      className={header.isEmpty ? "is-empty-header" : undefined}
                    >
                      <div className="csv-header-cell-inner">
                        {cellContent(header.isGenerated ? -1 : 0, header.index,
                          <span className="csv-header-cell-label">{headerLabel}</span>)}
                        <button type="button" className="csv-header-chart"
                          title={labels.open + " · " + headerLabel} aria-label={labels.open + " · " + headerLabel}
                          onClick={() => openChart(header.index)}>
                          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M1 8h3v7H1zM6 1h3v14H6zM11 5h3v10h-3z" />
                          </svg>
                        </button>
                        {tools && <button
                          type="button"
                          className="csv-header-check"
                          data-testid={`csv-header-check-${header.index}`}
                          aria-label={`${tools.label}: ${headerLabel}`}
                          title={`${tools.label}: ${headerLabel}`}
                          onClick={() => tools.open(header.index)}
                        >
                          {tools.trigger}
                        </button>}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <CSVTableRows view={view} streamed={editSource.parsed.streamed} activeCell={activeCell} selectedLine={selectedLine} selectRow={selectRow}
              cellContent={cellContent} hint={tableLabels.hint} emptyLabel={localization.noDataRows} />
          </table>
        </div>
      )}
      {showingChart && <Chart key={editSource.documentKey + "/" + view.headers.length} source={editSource}
        column={Math.min(chart.column, view.headers.length - 1)} labels={labels} close={() => setChart(null)}
        names={view.headers.map(header => header.text || localization.columnHeader(header.index + 1))} />}
    </section>
  );
}
