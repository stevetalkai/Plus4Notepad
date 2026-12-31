import React, { useEffect, useMemo, useRef, useState } from "react";
import { startScan } from "../indexTask.js";
import { rangeSource } from "../modelRanges.js";
import { chartSeries } from "./aggregate.js";
import { ChartPlot } from "./ChartPlot.jsx";
import "./chart.css";

export function CSVChart({ source, column, names, labels, actions: Actions, close }) {
  const root = useRef(null);
  const [expanded, expand] = useState(false);
  const [sort, setSort] = useState("auto");
  const [showLabels, toggleLabels] = useState(false);
  const [kind, setKind] = useState("bar");
  const [group, setGroup] = useState(column);
  const [value, setValue] = useState(-1);
  const [average, setAverage] = useState(false);
  const [scan, setScan] = useState({});
  const request = useMemo(() => ({ source, group, value }), [source, group, value]);
  const result = scan.request === request ? scan.result : null;
  const progress = scan.request === request ? scan.progress : 0;
  const series = useMemo(() => result?.groups && chartSeries(result.groups, kind, average, sort),
    [result, kind, average, sort]);

  useEffect(() => {
    const { model, version, parsed, hasHeaderRow } = source;
    if (model.isDisposed() || model.getVersionId() !== version) return;
    const text = rangeSource(model, parsed.totalSourceChars);
    let last = 0;
    const stop = startScan(text, parsed.delimiter, data => {
      if (text.current()) setScan({ request, result: data });
    }, { group, value, header: hasHeaderRow }, n => {
      const progress = Math.min(99, Math.floor(100 * n / text.length));
      if (progress >= last + 2) {
        last = progress;
        setScan({ request, progress });
      }
    });
    const subscription = model.onDidChangeContent(() => {
      stop();
      setScan({});
    });
    return () => { stop(); subscription.dispose(); };
  }, [request]);

  const choices = names.map((name, i) => <option key={i} value={i}>{name}</option>);
  const error = result?.error || series?.error;
  const title = [names[group], value < 0 ? labels.count : names[value], value < 0 ? "" : average ? labels.average : labels.sum,
    series?.limited ? labels.limited : ""].filter(Boolean).join(" · ");
  return <section ref={root} className={"csv-chart" + (expanded ? " is-expanded" : "")} aria-label={labels.open} data-testid="csv-chart"
    onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); expanded ? expand(false) : close(); } }}>
    <header>
      <button type="button" autoFocus onClick={close} data-testid="chart-back">‹ {labels.table}</button>
      <div className="csv-chart-kinds">
        {["bar", "line", "pie"].map(type => (
          <button key={type} type="button" data-testid={"chart-" + type} aria-pressed={kind === type}
            onClick={() => setKind(type)}>{labels[type]}</button>
        ))}
      </div>
      <button type="button" data-testid="chart-expand" aria-pressed={expanded}
        onClick={() => expand(!expanded)}>{expanded ? labels.restore : labels.expand}</button>
    </header>
    <div className="csv-chart-fields">
      <label>{labels.group}
        <select data-testid="chart-group" value={group} onChange={e => setGroup(Number(e.target.value))}>{choices}</select>
      </label>
      <label>{labels.value}
        <select data-testid="chart-value" value={value} onChange={e => {
          setValue(Number(e.target.value));
          setAverage(false);
        }}>
          <option value="-1">{labels.count}</option>
          {choices}
        </select>
      </label>
      {value >= 0 && <select data-testid="chart-metric" aria-label={labels.value}
        value={average ? "average" : "sum"} onChange={e => setAverage(e.target.value === "average")}>
        <option value="sum">{labels.sum}</option>
        <option value="average">{labels.average}</option>
      </select>}
    </div>
    <div className="csv-chart-actions">
      <label>{labels.sort} <select data-testid="chart-sort" value={sort} onChange={e => setSort(e.target.value)}>
        {["auto", "asc", "desc"].map(key => <option value={key} key={key}>{labels[key]}</option>)}
      </select></label>
      <label><input type="checkbox" data-testid="chart-labels" checked={showLabels}
        onChange={e => toggleLabels(e.target.checked)} /> {labels.labels}</label>
      {Actions && <Actions root={root} documentID={source.documentKey} title={title} labels={labels} ready={!!series?.items} />}
    </div>
    {result?.groups && <div className="csv-chart-summary" data-used={result.used} data-skipped={result.skipped}>
      {labels.used} {result.used.toLocaleString()} · {labels.skipped} {result.skipped.toLocaleString()}
    </div>}
    {!result ? <div className="csv-chart-message" role="status">{labels.loading} {progress}%
      <progress max="100" value={progress} />
    </div> : error ? <p className="csv-chart-message" role="alert">{labels[error]}</p>
      : <ChartPlot key={kind + "-" + group + "-" + value} series={series} showLabels={showLabels} kind={kind} labels={labels} />}
  </section>;
}
