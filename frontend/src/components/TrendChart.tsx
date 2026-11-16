import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Point } from "../api/types";
import { AVERAGE_COLOR, useColorScheme } from "../lib/colors";
import { fitWords } from "../lib/format";
import { useMediaQuery } from "../lib/media";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
  points: Point[];
}

interface Props {
  series: ChartSeries[];
  average?: Point[] | null;
  averageLabel?: string;
  events?: { year: number; label: string }[];
  format: (value: number) => string;
  tickFormat: (value: number) => string;
  valueLabel: string;
  reloading?: boolean;
}

const AVERAGE_KEY = "__average";

/** Year-by-year line chart: one fixed colour per series, optional average line and event markers. */
export default function TrendChart({ series, average, averageLabel = "UN average", events = [], format,
  tickFormat, valueLabel, reloading }: Props) {
  const scheme = useColorScheme();
  // Chart chrome follows the page theme (see styles.css); series colours come from lib/colors.ts.
  const ink = scheme === "dark" ? { grid: "#2a2c2f", axis: "#9a9ea4", text: "#c6c9cd", surface: "#18191b" }
    : { grid: "#dfe6ed", axis: "#5b6b7a", text: "#3d4c5c", surface: "#ffffff" };

  const { rows, years } = useMemo(() => {
    const byYear = new Map<number, Record<string, number | null>>();
    const add = (key: string, points: Point[]) => {
      for (const p of points) {
        const row = byYear.get(p.year) ?? { year: p.year };
        row[key] = p.value;
        byYear.set(p.year, row);
      }
    };
    series.forEach((s) => add(s.key, s.points));
    if (average) add(AVERAGE_KEY, average);
    const sorted = [...byYear.values()].sort((a, b) => (a.year as number) - (b.year as number));
    return { rows: sorted, years: sorted.map((r) => r.year as number) };
  }, [series, average]);

  // Before the early return: hooks must run on every render, data or not
  const narrow = useMediaQuery("(max-width: 640px)");   // the stylesheet's narrow layout
  const [picked, setPicked] = useState<string | null>(null);
  const hintId = useId();
  if (picked && !series.some((s) => s.key === picked)) setPicked(null);   // its country left the chart
  const hasData = series.some((s) => s.points.some((p) => p.value !== null));
  // The chart's real width, so event names that would overlap can be put on different rows
  const box = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(900);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasData]);

  if (!hasData) return <p className="empty">No data for this selection.</p>;

  const first = years[0];
  const last = years[years.length - 1];
  const shownEvents = events.filter((e) => e.year >= first && e.year <= last).sort((a, b) => a.year - b.year);
  // Year ticks on one round step all the way (1990, 2000, 2010…), not wherever the axis happens to divide
  const yearStep = last - first > 40 ? 10 : last - first > 15 ? 5 : last - first > 6 ? 2 : 1;
  const yearTicks: number[] = [];
  for (let y = Math.ceil(first / yearStep) * yearStep; y <= last; y += yearStep) yearTicks.push(y);
  // On a phone the event names would collide above the chart: the lines stay, the names go in a list below
  const eventLabels = shownEvents.length > 0 && !narrow;
  const showDots = last - first <= 25;
  // A legend entry picks out one line: the others fade but keep their colours, and it is drawn on top
  const focus = picked;
  const faded = (key: string) => focus !== null && key !== focus;
  // On a phone the end labels would take a third of the plot and repeat the legend above it; labels that would sit on
  // top of each other are dropped in endLabelPositions, so up to six lines keep theirs
  const labelEnds = !narrow && series.length <= 6;
  const labelled = (key: string) => !narrow && ((labelEnds && !faded(key)) || key === focus);
  const endPoints = endLabelPositions(series.filter((s) => labelled(s.key)));   // spread only the labels shown
  const rightMargin = !narrow && (labelEnds || focus) ? 108 : 16;
  const eventRow = eventRows(shownEvents, first, last, Math.max(200, boxWidth - 44 - rightMargin));

  return (
    <figure style={{ margin: 0 }}>
      <ul className="chart-legend" aria-label="Legend">
        {series.map((s) => {
          const entry = (
            <>
              <span className={`line-key${s.dashed ? " dashed" : ""}`} style={{ borderColor: s.color }} />
              {s.label}
            </>
          );
          return (
            <li key={s.key} className={faded(s.key) ? "faded" : undefined}>
              {series.length > 1 ? (
                <button type="button" className="legend-pick" aria-pressed={focus === s.key} aria-describedby={hintId}
                  onClick={() => setPicked(focus === s.key ? null : s.key)}>
                  {entry}
                </button>
              ) : entry}
            </li>
          );
        })}
        {average && (
          <li>
            <span className="line-key dashed" style={{ borderColor: AVERAGE_COLOR[scheme] }} />
            {averageLabel}
          </li>
        )}
      </ul>
      {series.length > 1 && (
        <span id={hintId} className="visually-hidden">Shows this line on its own; select it again to show all.</span>
      )}
      <div className={`chart-box${reloading ? " reloading" : ""}`} role="img" ref={box}
        aria-label={`Line chart of ${valueLabel} by year, ${first}–${last}. The same values are in the table below.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart accessibilityLayer={false} data={rows} margin={{ top: eventLabels ? 60 : 12, right: rightMargin, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} stroke={ink.grid} />
            <XAxis dataKey="year" type="number" domain={[first, last]} allowDecimals={false} ticks={yearTicks}
              tick={{ fill: ink.axis, fontSize: 12 }} tickLine={false} axisLine={{ stroke: ink.grid }} />
            <YAxis tickFormatter={tickFormat} tick={{ fill: ink.axis, fontSize: 12 }} tickLine={false}
              axisLine={false} width={narrow ? 36 : 44} domain={["auto", "auto"]} />
            {shownEvents.map((e, i) => (
              <ReferenceLine key={e.year} x={e.year} stroke={ink.grid} strokeWidth={1}
                label={eventLabels ? { value: e.label, position: "top", fill: ink.axis, fontSize: 12, offset: 14 + 15 * eventRow[i] }
                  : undefined} />
            ))}
            {average && (
              <Line dataKey={AVERAGE_KEY} name={averageLabel} stroke={AVERAGE_COLOR[scheme]} strokeWidth={1.5}
                strokeDasharray="5 4" dot={false} activeDot={false} connectNulls isAnimationActive={false} />
            )}
            {series.map((s) => (
              <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2}
                strokeOpacity={faded(s.key) ? 0.2 : 1} zIndex={s.key === focus ? 401 : undefined}
                strokeDasharray={s.dashed ? "6 4" : undefined} strokeLinecap="round" strokeLinejoin="round"
                connectNulls isAnimationActive={false}
                dot={showDots && !faded(s.key) ? { r: 3.5, fill: s.color, stroke: ink.surface, strokeWidth: 2 } : false}
                activeDot={faded(s.key) ? false : { r: 5, fill: s.color, stroke: ink.surface, strokeWidth: 2 }}
                label={labelled(s.key) ? (props: LabelProps) => <EndLabel {...props} series={s} end={endPoints[s.key]}
                  color={ink.text} years={years} /> : undefined} />
            ))}
            <Tooltip content={(props) => <ChartTooltip {...props}
              series={focus ? series.filter((s) => s.key === focus) : series} averageColor={AVERAGE_COLOR[scheme]}
              averageLabel={average ? averageLabel : null} format={format} />}
              cursor={{ stroke: ink.axis, strokeWidth: 1 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {narrow && shownEvents.length > 0 && (
        <p className="small muted chart-events">
          Lines mark {shownEvents.map((e) => `${e.label} (${e.year})`).join(", ")}.
        </p>
      )}
      <details className="table-view">
        <summary>Show the numbers as a table</summary>
        <div className="table-wrap tall" tabIndex={0} role="region" aria-label={`${valueLabel} by year`}>
          <table>
            <thead>
              <tr>
                <th>Year</th>
                {series.map((s) => <th key={s.key} className="num">{s.label}</th>)}
                {average && <th className="num">{averageLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.year as number}>
                  <td>{r.year}</td>
                  {series.map((s) => <td key={s.key} className="num">{fmt(r[s.key], format)}</td>)}
                  {average && <td className="num">{fmt(r[AVERAGE_KEY], format)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function fmt(value: number | null | undefined, format: (v: number) => string) {
  return value === null || value === undefined ? "–" : format(value);
}

/**
 * The last point of each series, for its end label. Labels whose values sit too close to an already
 * labelled line are dropped instead of being nudged away from their line (the legend still names it).
 */
function endLabelPositions(series: ChartSeries[]) {
  const values = series.flatMap((s) => s.points.map((p) => p.value).filter((v): v is number => v !== null));
  const minGap = (Math.max(...values) - Math.min(...values) || 1) * 0.07;
  const ends: Record<string, { year: number; value: number } | undefined> = {};
  const candidates = series
    .map((s) => ({ key: s.key, last: [...s.points].reverse().find((p) => p.value !== null) }))
    .filter((c) => c.last)
    .sort((a, b) => (b.last!.value as number) - (a.last!.value as number));
  const kept: { year: number; value: number }[] = [];
  for (const c of candidates) {
    const end = { year: c.last!.year, value: c.last!.value as number };
    if (kept.some((k) => Math.abs(k.year - end.year) <= 2 && Math.abs(k.value - end.value) < minGap)) continue;
    kept.push(end);
    ends[c.key] = end;
  }
  return ends;
}

/**
 * A row (0, 1 or 2) for each event name above the chart: the lowest row where it clears the names already placed,
 * judged at the plot's real width (12px text, about 6.6px a character). With every row taken it goes where the last
 * name ends furthest to the left.
 */
export function eventRows(events: { year: number; label: string }[], first: number, last: number, plotWidth: number) {
  const pxPerYear = plotWidth / Math.max(1, last - first);
  const ends: number[] = [];                  // right edge of the last name in each row
  return events.map((e) => {
    const x = (e.year - first) * pxPerYear;
    const half = e.label.length * 3.3 + 6;
    let row = ends.findIndex((end) => x - half > end);
    if (row === -1) row = ends.length < 3 ? ends.length : ends.indexOf(Math.min(...ends));
    ends[row] = x + half;
    return row;
  });
}

interface LabelProps {
  x?: number | string;
  y?: number | string;
  index?: number;
  value?: unknown;
}

function EndLabel({ x, y, index, series, end, color, years }: LabelProps & {
  series: ChartSeries; end?: { year: number; value: number }; color: string; years: number[];
}) {
  if (!end || index === undefined || years[index] !== end.year || typeof x !== "number" || typeof y !== "number") {
    return null;
  }
  return (
    <g>
      <line x1={x + 6} x2={x + 12} y1={y} y2={y} stroke={series.color} strokeWidth={2} />
      <text x={x + 16} y={y} dy="0.32em" fill={color} fontSize={12}>
        {fitWords(series.label, 16)}
        {series.label.length > 16 && <title>{series.label}</title>}
      </text>
    </g>
  );
}

interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
  label?: string | number;
}

function ChartTooltip({ active, payload, label, series, format, averageColor, averageLabel }: TooltipProps & {
  series: ChartSeries[]; format: (v: number) => string; averageColor: string; averageLabel: string | null;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as Record<string, number | null>;
  const entries = series
    .map((s) => ({ key: s.key, label: s.label, color: s.color, dashed: s.dashed, value: row[s.key] }))
    .filter((e) => e.value !== null && e.value !== undefined)
    .sort((a, b) => (b.value as number) - (a.value as number));
  if (averageLabel && row[AVERAGE_KEY] !== null && row[AVERAGE_KEY] !== undefined) {
    entries.push({ key: AVERAGE_KEY, label: averageLabel, color: averageColor, dashed: true, value: row[AVERAGE_KEY] });
  }
  return (
    <div className="tooltip">
      <div className="year">{label}</div>
      {entries.map((e) => (
        <div className="row" key={e.key}>
          <span className={`line-key${e.dashed ? " dashed" : ""}`} style={{ borderColor: e.color }} />
          <strong>{format(e.value as number)}</strong>
          <span className="name">{e.label}</span>
        </div>
      ))}
    </div>
  );
}
