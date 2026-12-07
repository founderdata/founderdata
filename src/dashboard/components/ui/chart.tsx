import type { ReactNode } from 'react';
import { ReferenceArea } from 'recharts';

/**
 * Recharts in the house style, two lines per chart:
 *
 *   <CartesianGrid {...chartGrid} />  <XAxis dataKey="day" {...chartXAxis} />  <YAxis {...chartYAxis} />
 *   <Tooltip {...chartTooltip} content={...<ChartTooltip .../>} />  <Area {...chartAnim} ... fill="url(#fd-visitors)" />
 *
 * and {chartDefs()} as a direct child of the chart for the gradient fills. Colors come from CSS variables, so every
 * chart follows the theme without a re-render.
 */

/** Gradient fills, by id: fd-visitors, fd-revenue, fd-brand (areas), fd-revenue-bar (bars). Call it, do not render it. */
export function chartDefs() {
  const area = (id: string, color: string, top = 0.24) => (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={color} stopOpacity={top} />
      <stop offset="1" stopColor={color} stopOpacity={0} />
    </linearGradient>
  );
  return (
    <defs>
      {area('fd-visitors', 'rgb(var(--visitors))')}
      {area('fd-revenue', 'rgb(var(--revenue))')}
      {area('fd-brand', 'rgb(var(--brand))', 0.2)}
      <linearGradient id="fd-revenue-bar" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="rgb(var(--revenue))" stopOpacity={1} />
        <stop offset="1" stopColor="rgb(var(--revenue))" stopOpacity={0.72} />
      </linearGradient>
    </defs>
  );
}

const tick = { fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'inherit' };

/** Horizontal hairlines only. */
export const chartGrid = { vertical: false, stroke: 'var(--chart-grid)' } as const;
/** No axis line or ticks, muted 11 px labels, a little air under the plot. */
export const chartXAxis = { axisLine: false, tickLine: false, tick, tickMargin: 8, minTickGap: 24 } as const;
export const chartYAxis = { axisLine: false, tickLine: false, tick, width: 44, tickMargin: 4 } as const;
/** The hover band and a tooltip that follows without lag. */
export const chartTooltip = {
  cursor: { fill: 'var(--chart-cursor)', stroke: 'var(--chart-cursor-line)', strokeWidth: 0 },
  isAnimationActive: false,
  wrapperStyle: { outline: 'none', zIndex: 20 },
} as const;
/** For a line chart's tooltip: a vertical hairline instead of a band. */
export const chartLineCursor = { stroke: 'var(--chart-cursor-line)', strokeWidth: 1 } as const;

/**
 * Series draw at once, with their data, on the first paint. Recharts' draw-in started every series from an empty clip
 * or a zero height: under load, in a background tab or behind an open menu it stayed there, and the chart showed axes
 * with no line or bars. Spread it on every series so a chart keeps one rule.
 */
export function chartAnim() {
  return { isAnimationActive: false } as const;
}

/** Line and area series style: 2 px, rounded, a ringed dot on hover. */
export const chartLine = (color: string) => ({
  stroke: color,
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  dot: false,
  activeDot: { r: 4, strokeWidth: 2, stroke: 'var(--chart-dot-ring)', fill: color },
});

/**
 * Today is partial (decision 12): a period that ends now has a last bucket still running, and drawn like the others it
 * reads as a crash to zero. splitPartial adds two keys per series: `<key>Full`, the finished buckets (null on the
 * running one), and `<key>SoFar`, the last finished bucket and the running one, which the chart draws with
 * chartSoFar(): dashed and lighter. The original keys stay for the tooltip, and the running row gets `soFar: true`, so
 * its title says "so far". Without `partial`, `<key>Full` is every bucket and `<key>SoFar` none.
 *
 *   const rows = splitPartial(data, ['visitors'], answer.partial);
 *   <Area dataKey="visitorsFull" ... />  <Area dataKey="visitorsSoFar" {...chartSoFar(SERIES.visitors)} />
 */
export function splitPartial<T extends object>(rows: T[], keys: (keyof T & string)[], partial: boolean | undefined): (T & { soFar?: boolean } & Record<string, unknown>)[] {
  const last = rows.length - 1;
  const on = !!partial && rows.length >= 2;
  return rows.map((r, i) => {
    const out: Record<string, unknown> = { ...(r as Record<string, unknown>) };
    for (const k of keys) {
      out[`${k}Full`] = on && i === last ? null : r[k];
      out[`${k}SoFar`] = on && i >= last - 1 ? r[k] : null;
    }
    if (on && i === last) out.soFar = true;
    return out as T & { soFar?: boolean } & Record<string, unknown>;
  });
}

/**
 * A gap in the data is not zero (round 2, decision 11). When a product's last visit is older than `lateMs` (a day by
 * default) and the series ends in buckets with nothing in `key`, those buckets are a gap: the line ends at the last
 * bucket with data and the gap is shaded "No data" (noDataArea), never drawn as a cliff to zero. Null without a gap,
 * and when the whole series is empty (the chart's own quiet state covers that). Exported for the tests.
 */
export function trailingGap<T extends { bucket: string }>(rows: T[], key: keyof T & string, lastAt: number | null | undefined, now = Date.now(), lateMs = 86_400_000): { index: number; from: string; to: string } | null {
  if (lastAt == null || now - lastAt < lateMs || rows.length < 2) return null;
  let i = rows.length;
  while (i > 0 && !Number(rows[i - 1][key])) i--;
  if (i === rows.length || i === 0) return null;
  return { index: i, from: rows[i].bucket, to: rows[rows.length - 1].bucket };
}

/** The rows with `key` blanked (null) from the gap on, so a line stops at the last data point. */
export function withGap<T extends object>(rows: T[], keys: string[], gap: { index: number } | null): T[] {
  if (!gap) return rows;
  return rows.map((r, i) => (i < gap.index ? r : ({ ...r, ...Object.fromEntries(keys.map((k) => [k, null])) } as T)));
}

/** The gap's shading with its "No data" label. Call it as a direct child of the chart, like chartDefs(). */
export function noDataArea(gap: { from: string; to: string } | null, yAxisId?: string) {
  if (!gap) return null;
  return (
    <ReferenceArea
      key="fd-no-data"
      {...(yAxisId ? { yAxisId } : {})}
      x1={gap.from}
      x2={gap.to}
      fill="var(--chart-cursor)"
      fillOpacity={0.9}
      ifOverflow="visible"
      label={{ value: 'No data', position: 'insideTop', fill: 'var(--chart-axis)', fontSize: 11 }}
    />
  );
}

/** The words a tooltip or a label adds to the running bucket. */
export const SO_FAR = 'so far';

/** The running bucket's series style: the series color, dashed, lighter, no fill, no hover dot of its own. */
export const chartSoFar = (color: string) => ({
  stroke: color,
  strokeWidth: 2,
  strokeDasharray: '3 4',
  strokeOpacity: 0.7,
  strokeLinecap: 'round' as const,
  fill: 'none',
  dot: false,
  activeDot: false as const,
  isAnimationActive: false,
  legendType: 'none' as const,
});

/** A running bar's opacity next to finished ones, for a Cell's fillOpacity. */
export const SO_FAR_BAR_OPACITY = 0.4;

export interface TooltipRow {
  label: ReactNode;
  value: ReactNode;
  /** A CSS color for the swatch: 'rgb(var(--visitors))'. */
  color?: string;
  muted?: boolean;
}

/** The shared tooltip box: a title (the day) and aligned rows with swatches. Use it as a Recharts Tooltip content. */
export function ChartTooltip({ title, rows, footer }: { title: ReactNode; rows: TooltipRow[]; footer?: ReactNode }) {
  return (
    <div className="pop min-w-[168px] px-3 py-2.5 text-xs" style={{ animation: 'fd-fade var(--dur-fast) var(--ease-out) both' }}>
      <div className="mb-1.5 font-medium text-stone-500">{title}</div>
      <div className="space-y-1">
        {rows.map((r, i) => (
          <div key={i} className={`flex items-center gap-2 ${r.muted ? 'text-stone-400' : 'text-ink'}`}>
            {r.color && <span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: r.color }} aria-hidden="true" />}
            <span className="text-stone-500">{r.label}</span>
            <span className="ml-auto pl-4 font-medium tabular-nums">{r.value}</span>
          </div>
        ))}
      </div>
      {footer && <div className="mt-2 border-t border-stone-200/70 pt-2 text-stone-400">{footer}</div>}
    </div>
  );
}

/** The series colors as CSS values, for Recharts props and ChartTooltip swatches. */
export const SERIES = {
  visitors: 'rgb(var(--visitors))',
  revenue: 'rgb(var(--revenue))',
  brand: 'rgb(var(--brand-text))',
  muted: 'rgb(var(--stone-400))',
} as const;

/** A chart with several series names this many lines. A sixth series and every one after it share one grey "Other". */
export const MAX_NAMED_SERIES = 5;

/**
 * Splits series that are already sorted largest first: with 5 or fewer, all are named; with 6 or more, the 5 largest
 * are named and the rest (one or more) fold into Other. Folding sums the rest, so a caller whose metric does not add
 * up (a rate, an average) drops `rest` instead and says how many lines it shows.
 */
export function foldSeries<T>(ordered: readonly T[], max = MAX_NAMED_SERIES): { named: T[]; rest: T[] } {
  return ordered.length > max ? { named: ordered.slice(0, max), rest: ordered.slice(max) } : { named: [...ordered], rest: [] };
}
