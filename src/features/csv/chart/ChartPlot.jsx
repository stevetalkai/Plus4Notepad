import { axisLabels } from "./axisLabels.js";
import React, { useState } from "react";

const palette = ["#3882ee", "#0aaa94", "#ea9632", "#9569de", "#de5c7c", "#35accd", "#8aa63d", "#ce7351", "#6976b8", "#8a9aac"];
const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 });
const axis = new Intl.NumberFormat(undefined, { notation: "compact", maximumSignificantDigits: 3 });
const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 2 });

function Pie({ items, total, focus, setFocus, showLabels }) {
  let offset = 0;
  return <svg className="csv-pie" viewBox="0 0 240 240">
    {items.map(({ value, name }, i) => {
      const start = offset;
      const angle = value / total * 2 * Math.PI;
      offset += angle;
      const x = a => 120 + 112 * Math.sin(a);
      const y = a => 120 - 112 * Math.cos(a);
      const slice = "M120 120 L" + x(start) + " " + y(start)
        + " A112 112 0 " + Number(angle > Math.PI) + " 1 " + x(offset) + " " + y(offset) + " Z";
      return <g key={i} fill={palette[i]} stroke="var(--csv-bg)" strokeWidth="1"
        opacity={focus == null || focus === i ? 1 : 0.55} onMouseEnter={() => setFocus(i)}>
        <title>{name} · {number.format(value)} · {percent.format(value / total)}</title>
        {items.length === 1 ? <circle cx="120" cy="120" r="112" /> : <path d={slice} />}
        {showLabels && value / total >= 0.07 && <text x={120 + 74 * Math.sin(start + angle / 2)}
          y={124 - 74 * Math.cos(start + angle / 2)} textAnchor="middle" fontSize="11" fill="white"
          stroke="#223447" strokeWidth="2.5" paintOrder="stroke">{Math.round(100 * value / total)}%</text>}
      </g>;
    })}
  </svg>;
}

function Cartesian({ items, kind, focus, setFocus, showLabels }) {
  const values = items.map(p => p.value);
  const scale = Math.max(...values.map(Math.abs)) || 1;
  const low = Math.min(0, ...values) / scale;
  const high = Math.max(0, ...values) / scale || (low === 0 ? 1 : 0);
  const y = value => 22 + (high - value / scale) / (high - low) * 188;
  const width = Math.max(540, 100 + (showLabels ? 85 : 56) * items.length);
  const step = (width - 100) / items.length;
  const ticks = axisLabels(items, step);
  const x = i => 84 + (i + 0.5) * step;
  const bar = Math.min(54, step * 0.64);
  return <div className="csv-chart-canvas">
    <svg viewBox={"0 0 " + width + " 258"} style={{ minWidth: width * 0.85 }}>
      {[0, 1, 2, 3, 4].map(i => {
        const n = (low + (high - low) * (i / 4)) * scale;
        return <g key={i}>
          <line x1="84" x2={width - 16} y1={y(n)} y2={y(n)} stroke="var(--csv-border)" />
          <text x="76" y={y(n) + 4} textAnchor="end">{axis.format(n)}</text>
        </g>;
      })}
      <line x1="84" x2={width - 16} y1={y(0)} y2={y(0)} stroke="var(--csv-muted)" />
      {kind === "line" && <polyline fill="none" stroke={palette[0]} strokeWidth="3"
        points={values.map((v, i) => x(i) + "," + y(v)).join(" ")} />}
      {items.map(({ name, value }, i) => {
        return <g key={i} onMouseEnter={() => setFocus(i)}>
          <title>{name} · {number.format(value)}</title>
          <rect x={x(i) - step / 2} width={step} height="250" fill="transparent" />
          {kind === "line"
            ? <circle cx={x(i)} cy={y(value)} r={focus === i ? 6 : 4}
                stroke="var(--csv-bg)" strokeWidth="1.5" fill={palette[0]} />
            : <rect x={x(i) - bar / 2} y={Math.min(y(0), y(value))}
                width={bar} height={Math.abs(y(value) - y(0))} rx="3"
                fill={value < 0 ? palette[4] : palette[0]} opacity={focus == null || focus === i ? 1 : 0.6} />}
          {showLabels && <text x={x(i)} y={y(value) + (value < 0 ? 14 : -8)}
            textAnchor="middle" stroke="var(--csv-bg)" strokeWidth="3" paintOrder="stroke">{axis.format(value)}</text>}
          <text x={x(i)} y="241" textAnchor="middle">
            {ticks[i]}
          </text>
        </g>;
      })}
    </svg>
  </div>;
}

export function ChartPlot({ series, kind, labels, showLabels }) {
  const [focus, setFocus] = useState(null);
  const items = series.items.map(p => ({ ...p, name: p.label ?? labels.others }));
  const props = { kind, items, focus, setFocus, showLabels, total: series.total };
  const selected = items[focus];
  return <div className="csv-chart-plot" data-chart-kind={kind} onMouseLeave={() => setFocus(null)}>
    <div className="csv-chart-readout">
      {selected ? selected.name + " · " + number.format(selected.value) + (kind === "pie" ? " · " + percent.format(selected.value / series.total) : "") : series.limited ? labels.limited : null}
    </div>
    <div className={kind === "pie" ? "csv-chart-split" : undefined}>
      {kind === "pie" ? <Pie {...props} /> : <Cartesian {...props} />}
      <ol className="csv-chart-legend" aria-label={labels[kind]}>
        {items.map(({ name, value }, i) => (
          <li key={i} data-value={value} data-highlight={focus === i} onMouseEnter={() => setFocus(i)}>
            <span style={{ background: palette[kind === "pie" ? i : value < 0 && kind === "bar" ? 4 : 0] }} />
            <span title={name}>{name}</span>
            <strong title={String(value)}>{number.format(value)}</strong>
            {kind === "pie" && <span>{percent.format(value / series.total)}</span>}
          </li>
        ))}
      </ol>
    </div>
  </div>;
}
