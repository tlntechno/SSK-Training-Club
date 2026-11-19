"use client";

import { useEffect, useRef, useState } from "react";

export interface ChartSeries { key: string; label: string; color: string }
export interface ChartPoint { label: string; detail: string; values: Record<string, number> }

const niceMax = (value: number) => {
  if (value <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(value)));
  return Math.ceil(value / step) * step;
};

/**
 * A small daily bar chart (stacked when there are several series). Thin bars with 4px rounded tops on the baseline,
 * a 2px gap between stacked segments, a recessive grid, a hover tooltip per day, a legend for 2+ series, and the
 * same numbers as a table under "Show as table" (dataviz rules).
 */
export function AdminBarChart({ title, subtitle, points, series, height = 180, emptyText }: {
  title: string;
  subtitle?: string;
  points: ChartPoint[];
  series: ChartSeries[];
  height?: number;
  emptyText: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at the real width so text and bars keep their size on wide and narrow screens.
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const element = plotRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const totals = points.map((point) => series.reduce((sum, item) => sum + (point.values[item.key] ?? 0), 0));
  const max = niceMax(Math.max(0, ...totals));
  const left = 32;
  const bottom = 22;
  const plotHeight = height - bottom - 8;
  const slot = (width - left) / Math.max(1, points.length);
  const barWidth = Math.max(4, Math.min(18, slot * 0.6));
  const y = (value: number) => 8 + plotHeight - (value / max) * plotHeight;
  const ticks = [0, max / 2, max];
  const empty = totals.every((total) => total === 0);

  return (
    <figure className="admin-chart">
      <figcaption>
        <div>
          <h3>{title}</h3>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {series.length > 1 ? (
          <ul className="admin-chart__legend" aria-label="Legend">
            {series.map((item) => <li key={item.key}><i style={{ background: item.color }} />{item.label}</li>)}
          </ul>
        ) : null}
      </figcaption>
      <div className="admin-chart__plot" ref={plotRef}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}: ${totals.reduce((a, b) => a + b, 0)} in total`} onMouseLeave={() => setHover(null)}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width} y1={y(tick)} y2={y(tick)} className="admin-chart__grid" />
              <text x={left - 6} y={y(tick) + 4} textAnchor="end" className="admin-chart__axis">{Number.isInteger(tick) ? tick : tick.toFixed(1)}</text>
            </g>
          ))}
          {points.map((point, index) => {
            const x = left + index * slot + (slot - barWidth) / 2;
            let base = 0;
            const segments = series.map((item) => ({ item, value: point.values[item.key] ?? 0 })).filter((segment) => segment.value > 0);
            return (
              <g key={point.label}>
                {segments.map((segment, segmentIndex) => {
                  const top = y(base + segment.value);
                  const bottomY = y(base);
                  base += segment.value;
                  const isTop = segmentIndex === segments.length - 1;
                  const h = Math.max(1, bottomY - top - (segmentIndex > 0 ? 2 : 0));
                  const r = isTop ? Math.min(4, barWidth / 2, h) : 0;
                  const x2 = x + barWidth;
                  const yb = top + h;
                  const path = `M${x},${yb} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x2 - r},${top} Q${x2},${top} ${x2},${top + r} L${x2},${yb} Z`;
                  return <path key={segment.item.key} d={path} fill={segment.item.color} opacity={hover === null || hover === index ? 1 : 0.45} />;
                })}
                {index % Math.ceil(points.length / 6) === 0 || index === points.length - 1 ? (
                  <text x={x + barWidth / 2} y={height - 6} textAnchor="middle" className="admin-chart__axis">{point.label}</text>
                ) : null}
                <rect x={left + index * slot} y={0} width={slot} height={height - bottom} fill="transparent" onMouseEnter={() => setHover(index)} onFocus={() => setHover(index)} tabIndex={-1} />
              </g>
            );
          })}
        </svg>
        {empty ? <p className="admin-chart__empty">{emptyText}</p> : null}
        {hover !== null && !empty ? (
          <div className="admin-chart__tooltip" style={{ left: `${((left + hover * slot + slot / 2) / width) * 100}%` }} role="status">
            <strong>{points[hover].detail}</strong>
            {series.map((item) => (
              <span key={item.key}>{series.length > 1 ? <i style={{ background: item.color }} /> : null}{item.label}<b>{points[hover].values[item.key] ?? 0}</b></span>
            ))}
          </div>
        ) : null}
      </div>
      <details className="admin-chart__table">
        <summary>Show as table</summary>
        <table>
          <thead><tr><th>Day</th>{series.map((item) => <th key={item.key}>{item.label}</th>)}</tr></thead>
          <tbody>{points.map((point) => <tr key={point.label}><td>{point.detail}</td>{series.map((item) => <td key={item.key}>{point.values[item.key] ?? 0}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
