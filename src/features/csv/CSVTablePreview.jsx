import {
  useMemo,
  useState,
} from "react";

import { CSVCellInput } from "./CSVCellInput.jsx";
import { resolveCSVPreviewLocalization } from "./localization.js";
import { buildCSVTableView, CSVDelimiterMode } from "./parser.js";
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

  function openCell(event) {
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
      className="csv-preview"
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
          <table className="csv-preview-table" onDoubleClick={openCell}>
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
            <tbody>
              {view.rows.length === 0 ? (
                <tr className="csv-preview-no-data-row">
                  <td colSpan={view.shownColumns + 1}>{localization.noDataRows}</td>
                </tr>
              ) : (
                view.rows.map(row => (
                  <tr
                    key={row.rowNumber}
                    data-record-index={row.recordIndex}
                    data-editable={row.editable}
                    title={row.editable ? tableLabels.hint : undefined}
                    data-source-line={row.sourceLine}
                    className={(activeCell ? activeCell.row === row.recordIndex : selectedLine === row.sourceLine) ? "is-selected" : undefined}
                    onClick={() => selectRow?.(row)}
                  >
                    <th scope="row" className="csv-preview-rownum">
                      {row.rowNumber}
                    </th>
                    {row.cells.map((cell, colIndex) => (
                      <td
                        key={colIndex}
                        data-col-index={colIndex}
                        className={cell === "" ? "is-empty" : undefined}
                      >
                        {cellContent(row.recordIndex, colIndex, cell)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
