import { memo, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { bucketLabel } from '../../lib/format';
import { chartAnim, chartDefs, chartGrid, chartTooltip, chartXAxis, chartYAxis, ChartTooltip, Segmented, SERIES, SO_FAR, SO_FAR_BAR_OPACITY } from '../ui';
import { RevenueBucket } from './RevenueBucket';
import { currenciesOf, money } from './shared';
import type { HomeData, Money } from './types';

/** Revenue per bucket across all sites, one currency at a time: the chart under the headline. */
const RevenueChart = memo(function RevenueChart({
  series,
  granularity,
  currency,
  onPick,
  partial = false,
}: {
  series: HomeData['series'];
  /** The last bucket is still running: its bar is lighter and its tooltip says so far. */
  partial?: boolean;
  granularity: HomeData['range']['granularity'];
  currency: string | undefined;
  /** Opens a bar's details; only bars with revenue in some currency open. */
  onPick: (bucket: string) => void;
}) {
  const rows = useMemo(() => series.map((b) => ({ bucket: b.bucket, revenue: currency ? b.revenue[currency] ?? 0 : 0, any: Object.values(b.revenue).some((v) => v !== 0) })), [series, currency]);
  if (!currency) return <div className="card-inset flex h-full items-center justify-center text-[13px] text-stone-500">No payments in this period.</div>;
  // A click anywhere in a bar's column opens it, so a short bar is as easy to hit as a tall one.
  const pick = (s: { activeLabel?: string | number } | null) => {
    const row = s?.activeLabel !== undefined ? rows.find((r) => r.bucket === String(s.activeLabel)) : undefined;
    if (row?.any) onPick(row.bucket);
  };
  return (
    <ResponsiveContainer width="100%" height="100%" className="fd-draw">
      <BarChart data={rows} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="22%" onClick={pick} className="cursor-pointer">
        {chartDefs()}
        <CartesianGrid {...chartGrid} />
        <XAxis dataKey="bucket" tickFormatter={(b) => bucketLabel(b, granularity)} {...chartXAxis} />
        <YAxis {...chartYAxis} width={52} tickFormatter={(v) => money(v, currency, true)} />
        <Tooltip
          {...chartTooltip}
          content={({ active, payload }) =>
            active && payload?.length ? (
              <ChartTooltip
                title={`${bucketLabel(payload[0].payload.bucket, granularity, true)}${partial && payload[0].payload.bucket === rows[rows.length - 1]?.bucket ? `, ${SO_FAR}` : ''}`}
                rows={[{ label: 'Revenue', value: money(payload[0].payload.revenue, currency), color: SERIES.revenue }]}
                footer={payload[0].payload.any ? 'Click for sites, sources and payments' : undefined}
              />
            ) : null
          }
        />
        <Bar dataKey="revenue" fill="url(#fd-revenue-bar)" radius={[3, 3, 0, 0]} maxBarSize={22} {...chartAnim()}>
          {rows.map((r, i) => (
            <Cell key={r.bucket} fillOpacity={partial && i === rows.length - 1 ? SO_FAR_BAR_OPACITY : 1} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
});

/**
 * Revenue per bucket across all products, for the Brief's More detail: the chart the money card had, with a click on a
 * bar opening its sites, sources and payments (RevenueBucket).
 */
export function RevenueChartCard({ data }: { data: HomeData }) {
  const chartCurrencies = useMemo(() => {
    const t: Money = {};
    for (const b of data.series) for (const [cc, v] of Object.entries(b.revenue)) t[cc] = (t[cc] ?? 0) + v;
    const list = currenciesOf(t).map(([cc]) => cc);
    return data.currency ? [data.currency, ...list.filter((cc) => cc !== data.currency)] : list;
  }, [data.series, data.currency]);
  const [picked, setPicked] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const currency = picked && chartCurrencies.includes(picked) ? picked : chartCurrencies[0];
  return (
    <section className="panel flex h-full flex-col" aria-labelledby="revenue-chart-title">
      <div className="flex min-h-12 items-center justify-between gap-3 px-5 pt-3">
        <h2 id="revenue-chart-title" className="flex items-center gap-2 text-[13px] font-semibold leading-6 text-ink">
          <span className="h-2 w-2 rounded-[3px] bg-revenue" aria-hidden="true" />
          Revenue per {data.range.granularity}, all products
        </h2>
        {chartCurrencies.length > 1 && <Segmented size="sm" label="Currency" options={chartCurrencies.map((cc) => ({ value: cc, label: cc }))} value={currency!} onChange={setPicked} />}
      </div>
      <div className="h-[240px] px-5 pb-5">
        <RevenueChart series={data.series} granularity={data.range.granularity} currency={currency} onPick={setOpened} partial={!!data.partial} />
      </div>
      <RevenueBucket bucket={opened} granularity={data.range.granularity} period={data.period} tz={data.tz} onClose={() => setOpened(null)} />
    </section>
  );
}
