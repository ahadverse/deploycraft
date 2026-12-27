import { cn } from '@deploycraft/ui';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icons';

// Charts drawn in SVG by hand: the admin app has no chart package. Colors, mark sizes and
// the hover layer follow one set of rules so every chart reads the same way.

/** Categorical hues, always taken in this order. */
export const SERIES = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
] as const;
/** Reserved for state, and always shown with an icon and a label. */
export const STATUS = {
  good: '#0aac23',
  warning: '#fbb315',
  serious: '#f18a59',
  critical: '#dc3c3d',
};
export const NEUTRAL = '#a3a3a3';
const GRID = '#e7e7e7';
const BASELINE = '#c2c2c2';
const INK = '#191919';
const INK_2 = '#666666';
const SURFACE = '#ffffff';

/** values[i][j], or 0 when it is missing. */
const cell = (rows: number[][], i: number, j: number) => rows[i]?.[j] ?? 0;

const MAX_BAR = 24;
const RADIUS = 4;
const GAP = 2;

export interface Series {
  name: string;
  color: string;
  /** Status series carry an icon so the color is never the only sign. */
  icon?: IconName;
}

export const formatNumber = (n: number) => new Intl.NumberFormat().format(n);
export const formatDay = (date: string, long = false) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(long ? { weekday: 'short' } : {}),
    timeZone: 'UTC',
  });

/** The width of an element, kept up to date as the layout changes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(
      ([entry]) => entry && setWidth(Math.floor(entry.contentRect.width)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round axis steps (1, 2, 5 × 10ⁿ) for whole-number counts, about four gridlines. */
function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0, 1, 2, 3, 4];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, ([1, 2, 2.5, 5, 10].find((m) => m * power >= raw) ?? 10) * power);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

/** Which x labels to print so they never collide: always the last one, then every `step`. */
const labelStep = (points: number, plotWidth: number) =>
  Math.max(1, Math.ceil(points / Math.max(1, Math.floor(plotWidth / 64))));

/** A bar with 4px rounded corners at its data end and a square end on the baseline. */
function topRoundedBar(x: number, y: number, w: number, h: number, rounded: boolean) {
  const r = rounded ? Math.min(RADIUS, w / 2, h) : 0;
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map((s) => (
        <li key={s.name} className="flex items-center gap-1.5">
          {s.icon ? (
            <Icon name={s.icon} className="size-3.5" style={{ color: s.color }} />
          ) : (
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
          )}
          {s.name}
        </li>
      ))}
    </ul>
  );
}

/** The hover card. Values wear text colors; the swatch carries the series identity. */
function Tooltip({
  left,
  width,
  title,
  rows,
}: {
  left: number;
  width: number;
  title: string;
  rows: { series: Series; value: number }[];
}) {
  const CARD = 176;
  const x = Math.min(Math.max(left - CARD / 2, 0), Math.max(0, width - CARD));
  const total = rows.reduce((n, r) => n + r.value, 0);
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-0 z-10 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg"
      style={{ left: x, width: CARD }}
    >
      <p className="mb-1.5 font-medium text-foreground">{title}</p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.series.name} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-sm" style={{ background: r.series.color }} />
            <span className="flex-1 text-muted-foreground">{r.series.name}</span>
            <span className="font-medium text-foreground tabular-nums">
              {formatNumber(r.value)}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > 2 && (
        <p className="mt-1.5 flex justify-between border-t pt-1.5 text-muted-foreground">
          Total{' '}
          <span className="font-medium text-foreground tabular-nums">{formatNumber(total)}</span>
        </p>
      )}
    </div>
  );
}

function YAxis({
  ticks,
  y,
  left,
  right,
}: {
  ticks: number[];
  y: (v: number) => number;
  left: number;
  right: number;
}) {
  return (
    <g>
      {ticks.map((t, i) => (
        <g key={t}>
          <line
            x1={left}
            x2={right}
            y1={y(t)}
            y2={y(t)}
            stroke={i === 0 ? BASELINE : GRID}
            strokeWidth={1}
          />
          <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK_2}>
            {formatNumber(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

const MARGIN = { top: 12, bottom: 26, left: 40 };

/** Stacked columns, one per day; hovering a day shows every segment of it. */
export function StackedColumns({
  labels,
  series,
  values,
  height = 240,
  label,
}: {
  labels: string[];
  series: Series[];
  /** values[day][series] */
  values: number[][];
  height?: number;
  label: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number>();
  const right = 8;
  const plotW = Math.max(0, width - MARGIN.left - right);
  const plotH = height - MARGIN.top - MARGIN.bottom;
  const n = labels.length;
  const band = n > 0 ? plotW / n : 0;
  const barW = Math.max(2, Math.min(MAX_BAR, band * 0.7));
  const ticks = niceTicks(Math.max(0, ...values.map((v) => v.reduce((a, b) => a + b, 0))));
  const top = ticks.at(-1) ?? 1;
  const y = (v: number) => MARGIN.top + plotH - (v / top) * plotH;
  const step = labelStep(n, plotW);

  return (
    <div ref={ref} className="relative" onPointerLeave={() => setHover(undefined)}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={label}
          className="block select-none"
        >
          <YAxis ticks={ticks} y={y} left={MARGIN.left} right={width - right} />
          {values.map((day, i) => {
            const x0 = MARGIN.left + i * band;
            const x = x0 + (band - barW) / 2;
            const drawn = day.flatMap((v, s) => (v > 0 && series[s] ? [{ v, s: series[s] }] : []));
            let base = y(0);
            return (
              <g key={labels[i]}>
                {hover === i && (
                  <rect x={x0} y={MARGIN.top} width={band} height={plotH} fill="#f4f4f5" />
                )}
                {drawn.map(({ v, s }, k) => {
                  const h = (v / top) * plotH;
                  const segTop = base - h;
                  // Every segment above the first leaves a 2px surface gap below it.
                  const segH = Math.max(0.5, k === 0 ? h : h - GAP);
                  const path = topRoundedBar(x, segTop, barW, segH, k === drawn.length - 1);
                  base = segTop;
                  return <path key={s.name} d={path} fill={s.color} />;
                })}
                {(n - 1 - i) % step === 0 && (
                  <text
                    x={x0 + band / 2}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize={11}
                    fill={INK_2}
                  >
                    {formatDay(labels[i] ?? '')}
                  </text>
                )}
                <rect
                  x={x0}
                  y={MARGIN.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  onPointerEnter={() => setHover(i)}
                />
              </g>
            );
          })}
        </svg>
      )}
      {width === 0 && <div style={{ height }} />}
      {hover !== undefined && (
        <Tooltip
          left={MARGIN.left + (hover + 0.5) * band}
          width={width}
          title={formatDay(labels[hover] ?? '', true)}
          rows={series.map((s, k) => ({ series: s, value: cell(values, hover, k) })).reverse()}
        />
      )}
    </div>
  );
}

/** Lines over days on one shared axis, named at their ends, with a crosshair on hover. */
export function LineChart({
  labels,
  series,
  values,
  height = 240,
  label,
}: {
  labels: string[];
  series: Series[];
  /** values[series][day] */
  values: number[][];
  height?: number;
  label: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number>();
  const right = 92;
  const plotW = Math.max(0, width - MARGIN.left - right);
  const plotH = height - MARGIN.top - MARGIN.bottom;
  const n = labels.length;
  const ticks = niceTicks(Math.max(0, ...values.flat()));
  const top = ticks.at(-1) ?? 1;
  const x = (i: number) => MARGIN.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (v: number) => MARGIN.top + plotH - (v / top) * plotH;
  const step = labelStep(n, plotW);

  // End labels sit at their line's last value, pushed apart so they never overlap.
  const ends = series
    .map((s, k) => ({ s, y: y(values[k]?.at(-1) ?? 0) }))
    .sort((a, b) => a.y - b.y);
  ends.forEach((end, k) => {
    const above = ends[k - 1];
    if (above) end.y = Math.max(end.y, above.y + 14);
  });
  // Then back up from the bottom so no label drops below the baseline.
  for (let k = ends.length - 1; k >= 0; k--) {
    const end = ends[k];
    const below = ends[k + 1];
    if (end) end.y = Math.min(end.y, below ? below.y - 14 : MARGIN.top + plotH - 6);
  }

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / Math.max(1, box.width);
    setHover(Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1)))));
  };

  return (
    <div ref={ref} className="relative" onPointerLeave={() => setHover(undefined)}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={label}
          className="block select-none"
        >
          <YAxis ticks={ticks} y={y} left={MARGIN.left} right={MARGIN.left + plotW} />
          {labels.map(
            (d, i) =>
              (n - 1 - i) % step === 0 && (
                <text
                  key={d}
                  x={x(i)}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fill={INK_2}
                >
                  {formatDay(d)}
                </text>
              ),
          )}
          {series.map((s, k) => (
            <polyline
              key={s.name}
              points={(values[k] ?? []).map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {ends.map(({ s, y: ly }) => (
            <text
              key={s.name}
              x={MARGIN.left + plotW + 8}
              y={ly}
              dy="0.32em"
              fontSize={11}
              fill={INK}
            >
              {s.name}
            </text>
          ))}
          {hover !== undefined && (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotH}
                stroke={BASELINE}
              />
              {series.map((s, k) => (
                <circle
                  key={s.name}
                  cx={x(hover)}
                  cy={y(cell(values, k, hover))}
                  r={4}
                  fill={s.color}
                  stroke={SURFACE}
                  strokeWidth={2}
                />
              ))}
            </g>
          )}
          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
          />
        </svg>
      )}
      {width === 0 && <div style={{ height }} />}
      {hover !== undefined && (
        <Tooltip
          left={x(hover)}
          width={width}
          title={formatDay(labels[hover] ?? '', true)}
          rows={series.map((s, k) => ({ series: s, value: cell(values, k, hover) }))}
        />
      )}
    </div>
  );
}

/** A tiny trend line for a stat tile: no axes, a light area under the line. */
export function Sparkline({
  values,
  color = SERIES[0],
  label,
  height = 44,
}: {
  values: number[];
  color?: string;
  label: string;
  height?: number;
}) {
  const [ref, width] = useWidth();
  const max = Math.max(1, ...values);
  const x = (i: number) =>
    values.length > 1 ? (i / (values.length - 1)) * (width - 4) + 2 : width / 2;
  const y = (v: number) => height - 3 - (v / max) * (height - 6);
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <div ref={ref} title={label}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label} className="block">
          <polygon
            points={`${x(0)},${height} ${line} ${x(values.length - 1)},${height}`}
            fill={color}
            fillOpacity={0.1}
          />
          <polyline
            points={line}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}

/** Ranked horizontal bars with the name and value printed beside each bar. */
export function BarList({
  items,
  color = SERIES[0],
}: {
  items: { key: string; label: ReactNode; value: number; hint?: string }[];
  color?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((n, i) => n + i.value, 0);
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li
          key={item.key}
          className="group"
          title={`${formatNumber(item.value)}${total ? ` (${Math.round((item.value / total) * 100)}%)` : ''}`}
        >
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{item.label}</span>
            <span className="font-medium tabular-nums">
              {formatNumber(item.value)}
              {item.hint && (
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  {item.hint}
                </span>
              )}
            </span>
          </div>
          <div className="h-2.5 w-full">
            <div
              className="h-full rounded-r-[4px] transition-[width,opacity] duration-500 group-hover:opacity-80"
              style={{ width: `${Math.max(1, (item.value / max) * 100)}%`, background: color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One bar split into parts of a whole, with a legend that names every part and its share. */
export function SegmentedBar({
  parts,
}: {
  parts: { key: string; label: string; value: number; color: string }[];
}) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  const [hover, setHover] = useState<string>();
  const share = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  return (
    <div className="space-y-4">
      <div className="flex h-6 w-full gap-0.5 overflow-hidden rounded-[4px]">
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <div
              key={p.key}
              title={`${p.label}: ${formatNumber(p.value)} (${share(p.value)}%)`}
              onPointerEnter={() => setHover(p.key)}
              onPointerLeave={() => setHover(undefined)}
              className={cn('h-full transition-opacity', hover && hover !== p.key && 'opacity-40')}
              style={{ flexGrow: p.value, flexBasis: 0, background: p.color }}
            />
          ))}
      </div>
      <ul className="space-y-2 text-sm">
        {parts.map((p) => (
          <li
            key={p.key}
            onPointerEnter={() => setHover(p.key)}
            onPointerLeave={() => setHover(undefined)}
            className={cn(
              'flex items-center gap-2 rounded-md px-1 transition-opacity',
              hover && hover !== p.key && 'opacity-50',
            )}
          >
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate">{p.label}</span>
            <span className="font-medium tabular-nums">{formatNumber(p.value)}</span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
              {share(p.value)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A card holding one chart, with a switch to the same numbers as a table. */
export function ChartCard({
  title,
  description,
  legend,
  chart,
  table,
  className,
}: {
  title: string;
  description?: string;
  legend?: ReactNode;
  chart: ReactNode;
  table: ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <section className={cn('flex flex-col rounded-xl border bg-card p-5 shadow-xs', className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold tracking-tight">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="flex rounded-lg border p-0.5" role="group" aria-label={`${title} view`}>
          {(['chart', 'table'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              aria-label={v === 'chart' ? 'Show chart' : 'Show table'}
              onClick={() => setView(v)}
              className={cn(
                'grid size-7 place-items-center rounded-md text-muted-foreground transition-colors',
                view === v ? 'bg-muted text-foreground' : 'hover:text-foreground',
              )}
            >
              <Icon name={v === 'chart' ? 'chart' : 'table'} className="size-3.5" />
            </button>
          ))}
        </div>
      </div>
      {view === 'chart' ? (
        <>
          {legend && <div className="mb-3">{legend}</div>}
          <div className="flex-1">{chart}</div>
        </>
      ) : (
        <div className="max-h-80 flex-1 overflow-auto">{table}</div>
      )}
    </section>
  );
}

/** A plain table for a chart's table view. */
export function DataGrid({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-sm">
      <thead className="sticky top-0 bg-card">
        <tr className="border-b text-muted-foreground">
          {head.map((h, i) => (
            <th key={h} className={cn('py-2 font-medium', i === 0 ? 'text-left' : 'text-right')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={`${String(row[0])}-${r}`} className="border-b last:border-0">
            {row.map((cell, i) => (
              <td
                key={i}
                className={cn('py-1.5', i === 0 ? 'text-left' : 'text-right tabular-nums')}
              >
                {typeof cell === 'number' ? formatNumber(cell) : cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
