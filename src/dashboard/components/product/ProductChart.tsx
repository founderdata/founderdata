import { useMemo } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { qs, type Overview } from '../../lib/api';
import { useDash } from '../../lib/context';
import { bucketLabel, fmtNumber } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { ProductNumbers } from '../ProductType';
import { Key } from '../site/primitives';
import { ChartTooltip, chartAnim, chartDefs, chartGrid, chartLine, chartLineCursor, chartTooltip, chartXAxis, chartYAxis, noDataArea, SERIES, trailingGap, withGap } from '../ui/chart';
import { SkeletonChart } from '../ui/Skeleton';

/**
 * The Overview chart of an extension or a newsletter: what the product counts, not visits. An extension draws the
 * browsers active each day over a strip of installs (up) and uninstalls (down). A newsletter draws its subscribers over
 * a strip of who joined (up) and who left (down).
 *
 * Each series is the Overview's own series with a goal filter (GET /api/sites/:id/overview?filters={"goal":"install"}):
 * the visitors who sent that event on each day. An extension's browser and a subscriber each have one visitor id, so
 * that is one install, one active browser or one subscribe per day. Two charts on one x axis, never two y scales.
 */
const EVENTS = {
  extension: { line: 'active', up: 'install', down: 'uninstall', lineLabel: 'Active browsers', upLabel: 'Installs', downLabel: 'Uninstalls' },
  newsletter: { line: null, up: 'subscribe', down: 'unsubscribe', lineLabel: 'Subscribers', upLabel: 'Joined', downLabel: 'Left' },
} as const;

/** Joins in the line's blue, softer; leaves in neutral grey below the zero line. Never red: a leave is not broken. */
const UP = 'rgb(var(--visitors) / 0.45)';
const DOWN = 'rgb(var(--stone-300))';

/** Round ticks from 0: four steps of 1, 2, 2.5 or 5 times a power of ten. */
function niceTicks(max: number, steps = 4): number[] {
  const raw = Math.max(1, max) / steps;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  const step = Math.max(1, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p);
  return Array.from({ length: steps + 1 }, (_, i) => Math.round(i * step));
}

export function ProductChart({ type, product }: { type: 'extension' | 'newsletter'; product: ProductNumbers | null }) {
  const { site, q, reloadKey } = useDash();
  const e = EVENTS[type];
  const url = (goal: string | null) => (goal ? `/api/sites/${site.id}/overview?${qs({ ...q, filters: { ...q.filters, goal } })}` : null);
  const line = useApi<Overview>(url(e.line), reloadKey).data;
  const up = useApi<Overview>(url(e.up), reloadKey).data;
  const down = useApi<Overview>(url(e.down), reloadKey).data;
  const g = up?.range.granularity ?? 'day';

  const rows = useMemo(() => {
    if (!up || !down || (e.line && !line)) return null;
    const downBy = new Map(down.series.map((d) => [d.bucket, d.visitors]));
    const lineBy = new Map((line?.series ?? []).map((d) => [d.bucket, d.visitors]));
    // A newsletter's line: the subscribers at the start of the period, plus each day's joins less its leaves.
    let total = type === 'newsletter' ? product?.metrics.find((m) => m.key === 'subscribers')?.previous ?? 0 : 0;
    return up.series.map((d) => {
      const left = downBy.get(d.bucket) ?? 0;
      total = Math.max(0, total + d.visitors - left);
      return { bucket: d.bucket, line: type === 'newsletter' ? total : lineBy.get(d.bucket) ?? 0, up: d.visitors, down: -left };
    });
  }, [up, down, line, e.line, type, product]);

  // Data that stopped is a gap, not zero: the line ends at the last event and the rest is shaded "No data".
  const gap = rows ? trailingGap(rows, 'up', site.last_session_at ?? null) : null;
  const lineRows = rows ? withGap(rows, ['line'], gap) : null;
  if (!rows || !lineRows) return <SkeletonChart height={324} className="px-[52px]" />;
  const fmtBucket = (b: string) => bucketLabel(b, g);
  const lineTicks = niceTicks(Math.max(...rows.map((r) => r.line)));
  const flowTicks = niceTicks(Math.max(...rows.map((r) => Math.max(r.up, -r.down))), 2);
  const xAxis = { ...chartXAxis, dataKey: 'bucket', tickFormatter: fmtBucket };
  const yAxis = { ...chartYAxis, width: 52, allowDecimals: false, tickFormatter: (v: number) => fmtNumber(Math.abs(v)) };
  const tip = (
    <Tooltip
      {...chartTooltip}
      cursor={chartLineCursor}
      content={({ active, payload }) => {
        if (!active || !payload?.length) return null;
        const d = payload[0].payload as (typeof rows)[number];
        return (
          <ChartTooltip
            title={bucketLabel(d.bucket, g, true)}
            rows={[
              d.line === null ? { label: e.lineLabel, value: 'No data', color: SERIES.visitors } : { label: e.lineLabel, value: fmtNumber(d.line), color: SERIES.visitors },
              { label: e.upLabel, value: fmtNumber(d.up), color: UP },
              { label: e.downLabel, value: fmtNumber(-d.down), color: DOWN },
            ]}
          />
        );
      }}
    />
  );
  return (
    <div>
      <div className="mb-1 flex min-h-[20px] flex-wrap items-center justify-end gap-x-4 gap-y-1 px-2 text-xs text-stone-500">
        <Key swatch="h-[3px] w-3 rounded-full bg-visitors" label={e.lineLabel} />
        <Key swatch="h-2 w-2 rounded-[3px] bg-visitors/45" label={e.upLabel} />
        <Key swatch="h-2 w-2 rounded-[3px] bg-stone-300" label={e.downLabel} />
      </div>
      <div style={{ height: 196 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={lineRows} syncId="product" margin={{ top: 14, right: 8, left: 0, bottom: 6 }}>
            {chartDefs()}
            <CartesianGrid {...chartGrid} />
            <XAxis {...xAxis} hide />
            <YAxis {...yAxis} domain={[0, lineTicks[lineTicks.length - 1]]} ticks={lineTicks} interval={0} />
            {tip}
            {noDataArea(gap)}
            <Area type="monotone" dataKey="line" fill="url(#fd-visitors)" {...chartLine(SERIES.visitors)} {...chartAnim()} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div style={{ height: 128 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} syncId="product" stackOffset="sign" margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid {...chartGrid} />
            <XAxis {...xAxis} />
            <YAxis {...yAxis} domain={[-flowTicks[2], flowTicks[2]]} ticks={[-flowTicks[2], 0, flowTicks[2]]} interval={0} />
            <Tooltip {...chartTooltip} cursor={chartLineCursor} content={() => null} />
            <ReferenceLine y={0} stroke="var(--chart-grid)" />
            <Bar dataKey="up" stackId="flow" fill={UP} radius={[3, 3, 0, 0]} maxBarSize={14} {...chartAnim()} />
            <Bar dataKey="down" stackId="flow" fill={DOWN} radius={[3, 3, 0, 0]} maxBarSize={14} {...chartAnim()} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
