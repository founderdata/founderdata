import { memo, useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { bucketLabel, fmtNumber } from '../../lib/format';
import { CardHeader, chartAnim, chartDefs, chartGrid, chartLine, chartLineCursor, chartSoFar, chartTooltip, chartXAxis, chartYAxis, ChartTooltip, SERIES, SO_FAR, splitPartial, trailingGap, withGap, noDataArea } from '../ui';
import type { HomeData } from './types';

/**
 * Visitors across all sites, per bucket. Revenue has its own chart in the money card, never a second y-axis here. A
 * running last bucket (`partial`) draws dashed, "so far", and the busiest bucket counts finished ones only.
 */
export const VisitorsChart = memo(function VisitorsChart({ series, granularity, partial = false, lastAt = null }: { series: HomeData['series']; granularity: HomeData['range']['granularity']; partial?: boolean; lastAt?: number | null }) {
  // `lastAt`: the newest visit on any product. When every product stopped sending, the line ends at the last visit and
  // the rest is shaded "No data" instead of falling to zero.
  const gap = useMemo(() => trailingGap(series, 'visitors', lastAt), [series, lastAt]);
  const rows = useMemo(() => withGap(splitPartial(series.map((b) => ({ bucket: b.bucket, visitors: b.visitors })), ['visitors'], partial && !gap), ['visitorsFull', 'visitorsSoFar'], gap), [series, partial, gap]);
  const total = useMemo(() => rows.reduce((t, r) => t + r.visitors, 0), [rows]);
  const peak = useMemo(() => rows.filter((r) => !r.soFar).reduce((m, r) => (r.visitors > m.visitors ? r : m), rows[0] ?? { bucket: '', visitors: 0 }), [rows]);
  return (
    <section className="panel" aria-labelledby="visitors-title">
      <CardHeader
        title={
          <h2 id="visitors-title" className="flex items-center gap-2 text-[13px] font-semibold leading-6 text-ink">
            <span className="h-2 w-2 rounded-[3px] bg-visitors" aria-hidden="true" />
            Visitors per {granularity}, all products
          </h2>
        }
        right={
          total > 0 && (
            <p className="text-xs text-stone-500">
              Busiest {granularity}: <span className="font-medium text-ink">{bucketLabel(peak.bucket, granularity, true)}</span>, {fmtNumber(peak.visitors)} visitors
            </p>
          )
        }
      />
      <div className="h-[240px] px-5 pb-5">
        <ResponsiveContainer width="100%" height="100%" className="fd-draw">
          <AreaChart data={rows} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
            {chartDefs()}
            <CartesianGrid {...chartGrid} />
            <XAxis dataKey="bucket" tickFormatter={(b) => bucketLabel(b, granularity)} {...chartXAxis} />
            <YAxis {...chartYAxis} allowDecimals={false} tickFormatter={(v) => fmtNumber(v)} />
            <Tooltip
              {...chartTooltip}
              cursor={chartLineCursor}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={`${bucketLabel(payload[0].payload.bucket, granularity, true)}${payload[0].payload.soFar ? `, ${SO_FAR}` : ''}`}
                    rows={[{ label: 'Visitors', value: fmtNumber(payload[0].payload.visitors), color: SERIES.visitors }]}
                  />
                ) : null
              }
            />
            {noDataArea(gap)}
            <Area type="monotone" dataKey="visitorsFull" fill="url(#fd-visitors)" {...chartLine(SERIES.visitors)} {...chartAnim()} />
            <Area type="monotone" dataKey="visitorsSoFar" {...chartSoFar(SERIES.visitors)} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
});
