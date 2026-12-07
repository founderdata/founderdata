import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isPro } from '../lib/pro';
import { Area, Bar, CartesianGrid, ComposedChart, LabelList, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { qs, type Coverage, type Kpis, type Overview } from '../lib/api';
import { useDash } from '../lib/context';
import { navigate } from '../lib/nav';
import { useApi } from '../lib/useApi';
import { bucketsPerMarker, spreadBuckets } from '../lib/chartMarks';
import { CoverageLine } from './Coverage';
import { isAppOnly } from '../lib/siteKind';
import { bucketLabel, changeView, dayInTz, fmtDateTime, fmtDayRange, fmtDuration, fmtNumber, fmtPct } from '../lib/format';
import { EvidenceButton, type Evidence } from './evidence/EvidenceDrawer';
import { METRIC_KEYS, RULES, providerName } from './evidence/sources';
import { NoteHoverCard, NoteLegend, noteLines, type ChartNotes, type NoteHover, type NoteHoverFn } from './ChartNotes';
import { Avatar, AvatarMark } from './Icons';
import type { ChartNote } from '../lib/api';
import { BasisChip, basisNote } from './BasisChip';
import { DOWN_IS_GOOD, METRIC_NOTE, TYPE_TILES, typeOf, type ProductNumbers } from './ProductType';
import { chartAnim, chartDefs, chartGrid, chartLine, chartLineCursor, chartTooltip, chartXAxis, chartYAxis, noDataArea, SERIES, trailingGap, withGap } from './ui/chart';
import { Skeleton, SkeletonChart } from './ui/Skeleton';
import { StatStrip, StatTile } from './ui/StatTile';
import { Delta, Key } from './site/primitives';
import { Badge } from './ui/Badge';
import { ProductChart } from './product/ProductChart';
import { useEvidence } from './evidence/EvidenceDrawer';
import { driverOf, moverName, moversOf, useMoverRows } from './product/movers';
import { writeSearch } from '../lib/urlState';
import { withPeriod } from './shell/period';
import { searchWithFilter } from '../lib/useQueryState';

type Metric = 'visitors' | 'revenue';

/** The tiles a site without payments leaves out (home.ts paymentsConnected). */
/** Tiles that divide by visits or visitors: with none in the period they have no value. */
const PER_VISIT = new Set<string>(['conversionRate', 'revenuePerVisitor', 'bounceRate', 'avgDuration']);
const MONEY_TILES = new Set(['revenue', 'conversionRate', 'revenuePerVisitor']);

/** What an app's visitor count is without consent (docs/APP-API.md section 3). */
export const APP_VISITORS_NOTE =
  'Without consent, a device counts once a day, however often the app opens. The next day it counts again. An install with consent or the vendor install id counts once in the whole period.';

/** What New installs counts, so it compares with App Store Connect and RevenueCat (docs/APP-API.md section 7). */
export const NEW_INSTALLS_NOTE =
  "Installs with consent (FounderData.setConsent(true)) first seen in this period. Without consent FounderData knows a device for one day only, so it can't tell a new install from a returning one, and those installs are not counted here. App Store Connect and RevenueCat count every install.";

/** The app numbers the Overview leads with, from the same routes as the Subscriptions, App and Search Ads views. */
interface SubsLead { hasData: boolean; current: { mrr: number; mrrStart: number } }
interface TrialLead { trialToPaid: number | null; trialsPaid: number; trialsEnded: number }
/** "Oct 24 to Nov 22" from two YYYY-MM-DD days; the year comes along outside this year. */
function dayRange(from: string, to: string): string {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${from} to ${to}`;
  const year = a.getUTCFullYear() !== b.getUTCFullYear() || a.getUTCFullYear() !== new Date().getUTCFullYear();
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone: 'UTC', ...(year ? { year: 'numeric' } : {}) };
  return `${a.toLocaleDateString('en', opts)} to ${b.toLocaleDateString('en', opts)}`;
}

/** "Dec 2" from a YYYY-MM-DD day; the year comes along outside this year. */
function oneDay(day: string): string {
  const a = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(a.getTime())) return day;
  const year = a.getUTCFullYear() !== new Date().getUTCFullYear();
  return a.toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC', ...(year ? { year: 'numeric' } : {}) });
}

/**
 * Apple Search Ads over the period's own days (the same days as every other tile). `lastDay` is the last day Apple has
 * reported: Apple reports a day late, so in a period that reaches today it can be a day or two before `to`.
 */
interface AsaLead { hasSpend: boolean; from: string; to: string; lastDay?: string | null; totals: { spend: number | null; paid: number; cpa: number | null; roas: number | null } }

/**
 * One KPI tile, shown by StatTile. `num` with `fmt` ticks to each new value (null is a muted dash); `display` is shown
 * as it is ("n/a"). `meta` is the change under the number, or a short muted line.
 */
interface Tile {
  key: string;
  label: string;
  /** Next to the label: the revenue basis (BasisChip). */
  chip?: ReactNode;
  num?: number | null;
  fmt?: (n: number) => string;
  display?: ReactNode;
  /** Skeleton in place of the number while its route loads. */
  loading?: boolean;
  meta?: ReactNode;
  /** One muted line after the change. */
  sub?: ReactNode;
  tone?: 'visitors' | 'revenue';
  metric?: Metric;
  title?: string;
  /** What the tile's (i) opens: the evidence drawer (components/evidence). */
  evidence?: () => Evidence | null;
}

/** A payment row from GET /api/sites/:id/customers, the fields the chart reads. */
interface CustomerRow { id: string; visitor_id: string | null; name: string | null; pay_name: string | null; renewal: number | boolean; ts: number }

/** The chart's total height: the key row, then the visitors line over the revenue strip. */
const CHART_H = 348;

/** `controls` sit at the left of the chart's key row: the platform switch of a site with a web and an app side. */
export function OverviewCard({ data, notes, controls }: { data: Overview | null; notes: ChartNotes; controls?: ReactNode }) {
  const { money, q, site, reloadKey, decimals } = useDash();
  // Payments linked to a visit (Coverage.tsx). Whole site, so hidden while a filter is on.
  const coverage = useApi<Coverage>(Object.keys(q.filters).length ? null : `/api/sites/${site.id}/coverage?${qs(q)}`, reloadKey).data;
  // What moved revenue and visitors, for the evidence drawer: the story line asks for the same rows, so they load once.
  const moverRows = useMoverRows(site.id, q, reloadKey, !!data);
  const moverList = (by: 'revenue' | 'visitors', change: number) => {
    const ch = moversOf('channel', moverRows.channels, moverRows.channelsBefore, by, change);
    const pg = moversOf('entry_page', moverRows.pages, moverRows.pagesBefore, by, change);
    const d = driverOf(ch, pg, change);
    const list = d?.dim === 'entry_page' ? pg : ch;
    return list.filter((m) => (change >= 0 ? m.delta > 0 : m.delta < 0));
  };
  const [hidden, setHidden] = useState<Record<Metric, boolean>>({ visitors: false, revenue: false });
  // Revenue per visitor over time instead of visitors and revenue (its tile switches it).
  const [rpv, setRpv] = useState(false);
  // "Include imported history": the revenue strip draws imported and native revenue as one line (importedLine). Totals stay native.
  const [withImported, setWithImported] = useState(false);
  // New paying customers drawn on the revenue bars, by day. The first page of the Customers list is enough for a chart.
  const daily = (data?.range.granularity ?? 'day') === 'day';
  const buyers = useApi<CustomerRow[]>(daily && site.payments_connected !== false ? `/api/sites/${site.id}/customers?${qs(q)}` : null, reloadKey).data;
  const byDay = useMemo(() => {
    const m = new Map<string, CustomerRow[]>();
    for (const r of buyers ?? []) {
      if (r.renewal) continue;
      const d = dayInTz(r.ts, site.timezone);
      m.set(d, [...(m.get(d) ?? []), r]);
    }
    return m;
  }, [buyers, site.timezone]);
  // Avatars go on the days with the most new customers only, at most 8, so the bars stay readable. The hover card
  // lists every customer of a day.
  const avatarDays = useMemo(() => {
    const top = [...byDay].sort((a, b) => b[1].length - a[1].length || b[0].localeCompare(a[0])).slice(0, 8);
    return new Set(top.map(([d]) => d));
  }, [byDay]);
  const notesByBucket = useMemo(() => {
    const m = new Map<string, ChartNote[]>();
    for (const n of notes.list) m.set(n.bucket, [...(m.get(n.bucket) ?? []), n]);
    return m;
  }, [notes.list]);
  const importedRevenue = !!data?.series.some((d) => d.imported_revenue);
  const line = withImported && importedRevenue;
  const c = data?.current;
  const p = data?.previous;
  // An app that takes payments leads with what pays: revenue, MRR, trial to paid and the Search Ads cost per paid user.
  // Visit numbers (visitors, bounce rate, session time) move to a smaller row under them. MRR, trial to paid and Search
  // Ads come from Pro's routes, so a core build keeps the usual tiles instead of three dashes.
  const lead = isPro && !!site.app_bundle_id && site.payments_connected !== false && (data?.kind === 'app' || isAppOnly(site) || q.filters.platform === 'iOS');
  const subsRes = useApi<SubsLead>(lead ? `/api/sites/${site.id}/subscriptions?${qs(q)}` : null, reloadKey);
  const trialRes = useApi<TrialLead>(lead ? `/api/sites/${site.id}/app/paywall?${qs(q, { split: 'source' })}` : null, reloadKey);
  const trialBefore = useApi<TrialLead>(lead ? `/api/sites/${site.id}/app/paywall?${qs(q, { split: 'source', compare: 'previous' })}` : null, reloadKey).data;
  const asaRes = useApi<AsaLead>(lead ? `/api/sites/${site.id}/asa?${qs(q)}` : null, reloadKey);
  const [subs, trial, asa] = [subsRes.data, trialRes.data, asaRes.data];
  // The last day Apple has reported, when it falls short of the period's end: the tile says so instead of moving its days.
  const asaLag = asa?.lastDay && asa.lastDay < asa.to ? asa.lastDay : null;
  // An extension or a newsletter leads with its own numbers instead of bounce rate and session time (ProductType.tsx).
  const ptype = typeOf(site);
  const counted = ptype === 'extension' || ptype === 'newsletter' ? ptype : null;
  const productRes = useApi<{ product: ProductNumbers | null }>(counted ? `/api/sites/${site.id}/product?${qs(q)}` : null, reloadKey);
  const product = productRes.data?.product;
  // A tile whose own request failed shows a muted dash that says so, never a skeleton that waits forever.
  const pending = (res: { data: unknown; error: string | null }) =>
    res.error && !res.data ? { num: null, display: <span className="text-stone-300" title={`This number did not load: ${res.error}`}>–</span> } : { loading: true };

  // Without sessions before, visit-based numbers had nothing to measure.
  const noSessions = !!p && p.sessions === 0;
  // A rate moves in points: 4.2% to 3.9% is "0.3 pts", one decimal under ten points.
  const pts = (n: number) => {
    const v = Math.abs(n) * 100;
    return `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} pts`;
  };
  // An app-only site, or the App filter: without a kept install id a visitor is one device on one day.
  const app = data?.kind === 'app' || isAppOnly(site) || q.filters.platform === 'iOS';
  // New installs: consented installs only. An app that never asks for consent has none, so the tile says so.
  const installs = app && c?.newInstalls !== undefined;
  const noConsent = installs && !c!.consentedInstalls && !p!.consentedInstalls;
  const convDigits = c && c.conversionRate >= 0.1 ? 0 : 2;
  const kpiList: {
    key: keyof Kpis;
    label: string;
    chip?: ReactNode;
    num?: number;
    value?: string;
    show: (n: number) => string;
    invert?: boolean;
    metric?: Metric;
    tone?: 'visitors' | 'revenue';
    fmt: (n: number) => string;
    noData?: boolean;
    title?: string;
    /** Shown instead of the change. */
    note?: string;
  }[] = c
    ? [
        {
          key: 'visitors',
          label: 'Visitors',
          num: c.visitors,
          show: fmtNumber,
          metric: 'visitors',
          tone: 'visitors',
          fmt: fmtNumber,
          noData: noSessions && !p!.visitors,
          title: app ? APP_VISITORS_NOTE : undefined,
        },
        ...(installs
          ? [
              {
                key: 'newInstalls' as const,
                label: 'New installs',
                ...(noConsent ? { value: 'n/a' } : { num: c.newInstalls ?? 0 }),
                show: fmtNumber,
                fmt: fmtNumber,
                noData: noSessions,
                title: NEW_INSTALLS_NOTE,
                note: noConsent ? 'no install gave consent' : undefined,
              },
            ]
          : []),
        {
          key: 'revenue',
          label: 'Revenue',
          chip: line ? <Badge>native only</Badge> : <BasisChip basis={data?.basis} />,
          num: c.revenue,
          show: (n) => money(n, true),
          metric: 'revenue',
          tone: 'revenue',
          fmt: (n) => money(n, true),
          title:
            "Payments plus App Store sales. For the App Store, FounderData uses Apple's daily sales report on the days it has imported and the purchases it recorded on the other days, such as today. Gross, after refunds. With a filter, only payments linked to matching visits count.",
        },
        {
          key: 'conversionRate',
          label: 'Conversion rate',
          num: c.conversionRate,
          show: (n) => fmtPct(n, convDigits),
          fmt: pts,
          noData: noSessions,
          title: `New customers over visitors, from recorded payments. Apple's sales report has no customers.${app ? `\n${APP_VISITORS_NOTE}` : ''}`,
        },
        { key: 'revenuePerVisitor', label: 'Revenue/visitor', num: c.revenuePerVisitor, show: (n) => money(n), fmt: (n) => money(n), noData: noSessions },
        { key: 'bounceRate', label: 'Bounce rate', num: c.bounceRate, show: (n) => fmtPct(n), invert: true, fmt: pts, noData: noSessions },
        { key: 'avgDuration', label: 'Session time', num: c.avgDuration, show: fmtDuration, fmt: fmtDuration, noData: noSessions },
      ]
    : [];
  // A rate over no visits is not 0: with no visitor in the period the tile shows a dash.
  const kpis = c?.visitors === 0 ? kpiList.map((k) => (PER_VISIT.has(k.key) ? { ...k, num: undefined, value: '–', note: 'No visits in this period' } : k)) : kpiList;

  const g = data?.range.granularity ?? 'day';
  // The revenue strip under the line, unless revenue is hidden or the site has no payments.
  // No payment provider set up and no payment ever: pageviews instead of the money tiles, and no revenue on the chart.
  const noPay = site.payments_connected === false;
  const tiles =
    noPay && c
      ? kpis
          .filter((k) => !MONEY_TILES.has(k.key))
          .flatMap((k) =>
            k.key === (installs ? 'newInstalls' : 'visitors')
              ? [k, { key: 'pageviews' as const, label: app ? 'Screen views' : 'Pageviews', num: c.pageviews, show: fmtNumber, fmt: fmtNumber, noData: noSessions }]
              : [k],
          )
      : kpis;

  // The evidence drawer's window labels: the period on screen and the one it is compared with, in the site's days.
  const now = Date.now();
  const thisYear = dayInTz(now, site.timezone).slice(0, 4);
  const shownTo = data ? Math.min(data.range.to, now) : now;
  const periodWords = data ? fmtDayRange(dayInTz(data.range.from, site.timezone), dayInTz(shownTo, site.timezone), thisYear) : '';
  const rolling = !/quarter/.test(q.period);
  const beforeWords = data && rolling ? fmtDayRange(dayInTz(data.range.from - (data.range.to - data.range.from) - 1, site.timezone), dayInTz(data.range.from - 1, site.timezone), thisYear) : 'The period before';
  const live = data ? fmtDateTime(shownTo, site.timezone) : null;
  const web = !app || q.filters.platform === 'Web';
  const trackers = [...(web && !isAppOnly(site) ? ['Website tracker'] : []), ...(site.app_bundle_id && q.filters.platform !== 'Web' ? ['iOS app SDK'] : [])];
  const payers = coverage?.providers.length ? coverage.providers.map((x) => providerName(x.provider)) : ['Payment providers and App Store purchases'];
  const base = `/api/sites/${site.id}/export`;
  const filtered = Object.keys(q.filters).length > 0;
  const kpiEvidence = (key: keyof Kpis, label: string, show: (n: number) => string, title: string | undefined, invert?: boolean): Evidence | null => {
    if (!c || !p) return null;
    const cur = c[key] ?? 0;
    const prev = p[key] ?? 0;
    // Money in full in the drawer ($21,075), where the tile rounds ($21K).
    const full = key === 'revenue' ? (n: number) => money(n) : show;
    const ch = changeView(cur, prev, { fmt: full });
    const change = ch.kind === 'noData' ? 'No data in the period before' : ch.kind === 'none' ? 'No change' : `${ch.up ? 'Up' : 'Down'} ${ch.text.replace(/\s*[↑↓]$/, '')}${invert ? (ch.up ? ', which is worse' : ', which is better') : ''}`;
    const isMoney = key === 'revenue' || key === 'conversionRate' || key === 'revenuePerVisitor';
    const ev: Evidence = {
      siteId: site.id,
      metric: METRIC_KEYS[key] ?? key,
      title: label,
      value: full(cur),
      period: periodWords,
      periodKey: q.period,
      previous: { value: full(prev), period: beforeWords, change },
      sources: isMoney && key === 'revenue' ? payers : isMoney ? [...trackers, ...payers] : trackers,
      through: live,
      rule: RULES[key] ?? title ?? '',
      notes: filtered ? ['A filter is on: only visits that match it count, and only payments linked to those visits.'] : undefined,
      rows: isMoney
        ? { label: 'See the customers', href: withPeriod(`/site/${site.id}?tab=journey${filtered ? `&filters=${encodeURIComponent(JSON.stringify(q.filters))}` : ''}`) }
        : { label: 'See the pages', href: withPeriod(`/site/${site.id}?tab=page`) },
      csv: `${base}/${isMoney ? 'payments' : 'sessions'}.csv?${qs(q)}`,
    };
    if (key === 'revenue' || key === 'visitors') {
      const by = key;
      const list = moverList(by, cur - prev);
      if (list.length) {
        const fmtM = by === 'revenue' ? (n: number) => money(n) : fmtNumber;
        ev.movers = list.slice(0, 3).map((m) => ({
          label: moverName(m, isAppOnly(site)),
          change: `${m.delta > 0 ? '+' : '−'}${fmtM(Math.abs(m.delta))}`,
          detail: `${fmtM(m.previous)} before, ${fmtM(m.current)} now`,
          href: withPeriod(`/site/${site.id}${searchWithFilter(window.location.search, m.dim === 'channel' ? 'channel' : 'entry_page', m.label)}`),
        }));
        ev.lens = { label: 'Traffic', href: withPeriod(`/site/${site.id}/content`) };
      }
    }
    if (key === 'conversionRate') {
      ev.numerator = { label: 'New customers', value: fmtNumber(c.customers) };
      ev.denominator = { label: 'Visitors', value: fmtNumber(c.visitors) };
    } else if (key === 'revenuePerVisitor') {
      ev.numerator = { label: 'Revenue', value: money(c.revenue) };
      ev.denominator = { label: 'Visitors', value: fmtNumber(c.visitors) };
    } else if (key === 'bounceRate') {
      ev.numerator = { label: 'Sessions with one pageview and no goal', value: fmtNumber(Math.round(c.bounceRate * c.sessions)) };
      ev.denominator = { label: 'Sessions', value: fmtNumber(c.sessions) };
    } else if (key === 'revenue') {
      ev.numerator = { label: `Payments, ${fmtNumber(c.customers)} of them first purchases`, value: fmtNumber(c.payments) };
      if (coverage && coverage.payments > 0) ev.notes = [...(ev.notes ?? []), `${fmtNumber(coverage.linked)} of ${fmtNumber(coverage.payments)} payments link to a visit, so the source cards explain ${fmtPct(coverage.amount ? coverage.linkedAmount / coverage.amount : 0)} of the money.`];
      if (data?.basis === 'mixed' || data?.basis === 'app_store_gross') ev.notes = [...(ev.notes ?? []), basisNote([data.basis])];
      if (data?.imported?.revenue) ev.notes = [...(ev.notes ?? []), `Imported days (${data.imported.from} to ${data.imported.to}) are shown on the chart and left out of this total.`];
    } else if (key === 'visitors') {
      if (app) ev.notes = [...(ev.notes ?? []), APP_VISITORS_NOTE];
      ev.numerator = { label: `Visitors in ${fmtNumber(c.sessions)} sessions and ${fmtNumber(c.pageviews)} pageviews`, value: fmtNumber(c.visitors) };
    } else if (key === 'avgDuration') {
      ev.numerator = { label: 'Sessions averaged', value: fmtNumber(c.sessions) };
    }
    return ev;
  };

  const asTile = (k: (typeof tiles)[number]): Tile => ({
    key: k.key,
    label: k.label,
    chip: k.chip,
    num: k.num,
    fmt: k.show,
    display: k.value ? <span className="text-stone-400" title={k.note}>{k.value}</span> : undefined,
    tone: k.tone,
    metric: k.metric,
    title: k.title,
    evidence: () => kpiEvidence(k.key, k.label, k.show, k.title, k.invert),
    // Nothing before and nothing now is no news: no badge.
    meta: k.note || ((c![k.key] ?? 0) === 0 && (p![k.key] ?? 0) === 0) ? null : <Delta cur={c![k.key] ?? 0} prev={p![k.key] ?? 0} invert={k.invert} noData={k.noData} fmt={k.fmt} points={k.fmt === pts} />,
  });

  // The primary goal (site Settings) as a tile, the number Home shows for the site (src/worker/primary-goal.ts).
  const goalTile: Tile | null = data?.goal
    ? {
        key: 'goal',
        label: data.goal.label,
        num: data.goal.count,
        fmt: fmtNumber,
        title: `Primary goal: ${data.goal.name}. Visitors who reached it in the period, as on Home.`,
        meta: data.goal.count === 0 && data.goal.previous === 0 ? null : <Delta cur={data.goal.count} prev={data.goal.previous} fmt={fmtNumber} />,
      }
    : null;

  const decided = trial ? trial.trialsPaid + trial.trialsEnded : 0;
  const productTiles: Tile[] = counted
    ? TYPE_TILES[counted].map(({ key, label }) => {
        const m = product?.metrics.find((x) => x.key === key);
        return {
          key,
          label,
          ...(m ? { num: m.value, fmt: fmtNumber } : pending(productRes)),
          title: METRIC_NOTE[key],
          meta: m ? <Delta cur={m.value} prev={m.previous} invert={DOWN_IS_GOOD.has(key)} fmt={fmtNumber} before={key === 'subscribers' ? 'at the start of the period' : 'before'} /> : null,
        };
      })
    : [];
  const leadTiles: Tile[] = counted && c
    ? [...productTiles, ...(noPay ? [] : [asTile(tiles.find((k) => k.key === 'revenue')!)])]
    : lead && c
      ? [
          asTile(tiles.find((k) => k.key === 'revenue')!),
          ...(subs?.hasData === false
            ? []
            : [
                {
                  key: 'mrr',
                  label: 'MRR',
                  ...(subs ? { num: subs.current.mrr, fmt: (n: number) => money(n, true) } : pending(subsRes)),
                  title: 'Monthly recurring revenue of the paying subscriptions at the end of the period, as in the Subscriptions tab. A yearly plan counts as a twelfth.',
                  meta: subs ? <Delta cur={subs.current.mrr} prev={subs.current.mrrStart} fmt={(n) => money(n, true)} before="at the start of the period" /> : null,
                },
              ]),
          {
            key: 'trialToPaid',
            label: 'Trial to paid',
            ...(trial ? (trial.trialToPaid === null ? { num: null, display: <span className="text-stone-300" title="No trial decided yet">–</span> } : { num: trial.trialToPaid, fmt: (n: number) => fmtPct(n) }) : pending(trialRes)),
            title: `Trials that paid by the end of the trial plus 3 days, over the trials that paid or ended, as in the App tab.${trial ? ` ${trial.trialsPaid} of ${decided} decided.` : ''}`,
            meta: trial && trial.trialToPaid !== null ? <Delta cur={trial.trialToPaid} prev={trialBefore?.trialToPaid ?? 0} noData={trialBefore?.trialToPaid == null} fmt={pts} points /> : null,
          },
          ...(asa && !asa.hasSpend
            ? []
            : [
                {
                  key: 'asaCpp',
                  label: 'Search Ads cost per paid',
                  ...(asa ? (asa.totals.cpa === null ? { num: null, display: <span className="text-stone-300" title="No paid user from Search Ads yet">–</span> } : { num: asa.totals.cpa, fmt: (n: number) => money(n) }) : pending(asaRes)),
                  title: `Apple Search Ads spend over the users it brought who paid, over the same days as the other numbers${asa ? `, ${dayRange(asa.from, asa.to)}` : ''}. Apple reports a day late, so the last day of a period that reaches today has no spend yet${asaLag ? `. Apple reports through ${oneDay(asaLag)}` : ''}. Revenue per ad dollar is the revenue to date from those users, before Apple's cut, over the spend. The Spend tab's revenue per ad dollar uses all revenue after the cut, so the two differ.`,
                  sub: asa ? (
                    <>
                      {money(asa.totals.spend ?? 0, true)} spend, {dayRange(asa.from, asa.to)}
                      {asa.totals.roas !== null && <>, {money(Math.round(asa.totals.roas * 10 ** decimals))} per ad dollar, credited to ads, before Apple's cut</>}
                      {asaLag && <>. Apple reports through {oneDay(asaLag)}</>}
                    </>
                  ) : undefined,
                },
              ]),
        ]
      : [];
  const secondary: Tile[] = counted && c
    ? [asTile(tiles.find((k) => k.key === 'visitors')!)]
    : lead && c ? [...tiles.filter((k) => k.key !== 'revenue').map(asTile), ...(goalTile ? [goalTile] : [])] : [];
  const mainTiles: Tile[] = lead || counted ? leadTiles : c ? [...tiles.map(asTile), ...(goalTile ? [goalTile] : [])] : [];
  // Visitors and Revenue tiles pick what the chart shows: click one to show it alone, click it again for both.
  // Revenue/visitor swaps the chart for that ratio over time. Nothing else on the row changes the chart.
  const canPick = (t: Tile) => !noPay && (!!t.metric || t.key === 'revenuePerVisitor');
  const isOn = (t: Tile) => (rpv ? t.key === 'revenuePerVisitor' : !!t.metric && !hidden[t.metric]);
  const pickTile = (t: Tile) => {
    if (t.key === 'revenuePerVisitor') return setRpv((r) => !r);
    if (!t.metric) return;
    if (rpv) {
      setRpv(false);
      return setHidden({ visitors: false, revenue: false });
    }
    const other: Metric = t.metric === 'visitors' ? 'revenue' : 'visitors';
    setHidden((h) => (h[other] || h[t.metric!] ? { visitors: false, revenue: false } : { ...h, [other]: true }));
  };
  // Tiles without a builder of their own (MRR, trial to paid, the primary goal, an extension's numbers): their value and
  // the rule their tooltip already holds.
  const simpleEvidence = (t: Tile): Evidence | null => {
    if (t.num == null || !t.fmt || !t.title) return null;
    return {
      siteId: site.id,
      metric: METRIC_KEYS[t.key] ?? t.key,
      title: t.label,
      value: t.fmt(t.num),
      period: periodWords,
      periodKey: q.period,
      previous: null,
      sources: t.key === 'mrr' || t.key === 'trialToPaid' ? payers : t.key === 'asaCpp' ? ['Apple Search Ads', ...payers] : trackers,
      through: t.key === 'asaCpp' && asa ? fmtDayRange(asa.lastDay ?? asa.to, asa.lastDay ?? asa.to, thisYear) : live,
      rule: t.title,
    };
  };
  const show = useEvidence();
  const openEvidence = (t: Tile, from?: HTMLElement | null) => {
    const ev = t.evidence?.() ?? simpleEvidence(t);
    if (ev) show(ev, from);
  };
  // At most four headline tiles (docs/DESIGN.md, "Product page"): the primary goal takes the fourth place when the site
  // has one, and every other number moves to the quiet row under the strip, so the grid never ends in an orphan.
  const all = [...mainTiles, ...secondary];
  const goalAt = mainTiles.findIndex((t) => t.key === 'goal');
  const headline = goalAt > 3 ? [...mainTiles.slice(0, 3), mainTiles[goalAt]] : mainTiles.slice(0, 4);
  const more = all.filter((t) => !headline.includes(t));
  // A link can open one tile's evidence: ?evidence=revenue (the ask bar's "Revenue, ShipKit"). It opens once the
  // numbers are here, and the parameter goes, so Back and a reload do not open it again.
  const wanted = useRef<string | null>(typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('evidence'));
  useEffect(() => {
    const key = wanted.current;
    if (!key || !c || !p) return;
    const t = all.find((x) => x.key === key || METRIC_KEYS[x.key] === key);
    if (!t) return;
    wanted.current = null;
    writeSearch({ evidence: null });
    openEvidence(t, null);
  });
  const stat = (t: Tile) => {
    const can = canPick(t);
    const on = can && isOn(t);
    const hint = can ? (on && !rpv && t.metric ? 'Click to show it alone on the chart' : 'Click to show on the chart') : '';
    // The counting rule lives in the evidence drawer behind the (i); the label's tooltip says only what a click does.
    const title = hint;
    return (
      <StatTile
        key={t.key}
        label={<span title={title || undefined}>{t.label}</span>}
        info={
          <>
            {t.chip}
            {(t.evidence || t.title) && <EvidenceButton label={t.label} get={() => t.evidence?.() ?? simpleEvidence(t)} />}
          </>
        }
        // The bar under a chosen tile is the series' own color, so the tile reads as the chart's key.
        tone={t.key === 'revenuePerVisitor' ? 'revenue' : t.tone}
        value={t.num}
        format={t.fmt}
        display={t.display}
        loading={t.loading}
        footer={t.meta}
        sub={t.sub}
        onClick={can ? () => pickTile(t) : undefined}
        active={on}
        onValue={t.evidence || t.title ? () => openEvidence(t) : undefined}
        valueLabel={`${t.label}: what moved it and how it is counted`}
      />
    );
  };

  // No revenue in the whole period: the strip under the line would be an empty grid, so the line takes its height.
  const hasRevenue = !data || data.series.some((d) => d.revenue > 0 || (d.imported_revenue ?? 0) > 0);
  const showR = !noPay && !hidden.revenue && hasRevenue;
  const showV = !hidden.visitors || !showR;

  return (
    <div className="panel fd-reveal overflow-hidden">
      {c ? (
        <>
          <StatStrip flat label="Headline numbers">
            {headline.map(stat)}
          </StatStrip>
          {more.length > 0 && <MoreNumbers tiles={more} open={openEvidence} />}
        </>
      ) : (
        <TilesSkeleton payments={site.payments_connected !== false} />
      )}
      {data && !noPay && coverage && coverage.payments > 0 && coverage.linked / coverage.payments < 0.9 && (
        <CoverageLine data={coverage} settingsHref={`/site/${site.id}/settings#payments`} />
      )}

      <div className="relative px-2 pb-2 pt-3 sm:px-3">
        {counted && data && (noPay || !hasRevenue) ? (
          <ProductChart type={counted} product={product ?? null} />
        ) : data ? (
          <>
            <div className={`mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2 text-xs text-stone-500 ${controls ? 'min-h-8' : 'min-h-[20px]'}`}>
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                {controls}
                {noPay ? (
                  <a className="text-stone-400 underline-offset-2 hover:text-ink hover:underline" href={`/site/${site.id}/settings#payments`}>
                    Connect payments to see revenue
                  </a>
                ) : (
                  <div className="min-w-0">
                    <NoteLegend notes={notes.list} />
                  </div>
                )}
              </div>
              <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
                {rpv ? (
                  <Key swatch="h-[3px] w-3 rounded-full bg-revenue" label="Revenue per visitor" />
                ) : (
                  <>
                    {showV && <Key swatch="h-[3px] w-3 rounded-full bg-visitors" label="Visitors" />}
                    {showR && <Key swatch="h-2 w-2 rounded-[3px] bg-revenue" label="Revenue" />}
                    {data.series.some((d) => d.imported) && <Key swatch="h-2 w-3 rounded-[3px] bg-stone-200" label="Imported days" />}
                  </>
                )}
                {importedRevenue && !noPay && !rpv && (
                  <label className="flex cursor-pointer items-center gap-1.5" title="Draws imported revenue (from your DataFast import) and native revenue as one line, with a marker on the first day FounderData recorded itself. The numbers above stay native only.">
                    <input type="checkbox" checked={withImported} onChange={(e) => setWithImported(e.target.checked)} />
                    Include imported history
                  </label>
                )}
              </div>
            </div>
            {line && showR && !rpv && (
              <p className="px-2 pb-1 text-xs text-stone-400">
                Revenue line includes {money(data.imported?.revenue ?? 0)} imported. Totals above are native only.
              </p>
            )}
            {data.series.every((d) => !d.visitors && !d.revenue) && <QuietChart siteId={site.id} never={data.lastVisitAt == null} filtered={Object.keys(q.filters).length > 0} />}
            <OverviewChart
              data={data}
              notes={notes.list}
              notesByBucket={notesByBucket}
              byDay={byDay}
              avatarDays={avatarDays}
              daily={daily}
              decimals={decimals}
              noPay={noPay}
              line={line}
              rpv={rpv}
              showV={showV}
              showR={showR}
            />
          </>
        ) : (
          <>
            <div className="mb-1 flex h-5 items-center justify-end gap-4 px-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3 w-16" />
            </div>
            <SkeletonChart height={CHART_H} className="px-[52px]" />
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The numbers past the four headline tiles, as one quiet row under the strip: label, value and change, each one a
 * button that opens its evidence. It wraps on a phone, never into a lone tile.
 */
function MoreNumbers({ tiles, open }: { tiles: Tile[]; open: (t: Tile, from?: HTMLElement | null) => void }) {
  return (
    <ul aria-label="More numbers" className="flex flex-wrap gap-x-1 gap-y-1 border-b border-stone-200/70 px-3 py-2 dark:border-white/[0.07]">
      {tiles.map((t) => {
        const value = t.loading && t.num == null ? '…' : t.display !== undefined ? t.display : t.num == null ? '–' : t.fmt ? t.fmt(t.num) : String(t.num);
        const can = !!(t.evidence || t.title);
        const body = (
          <>
            <span className="text-stone-500">{t.label}</span>
            <span className="font-semibold tabular-nums text-ink">{value}</span>
            {t.meta}
          </>
        );
        return (
          <li key={t.key} className="min-w-0">
            {can ? (
              <button
                type="button"
                aria-haspopup="dialog"
                title="What moved it and how it is counted"
                className="inline-flex min-h-9 items-center gap-2 rounded-full px-2.5 text-[13px] transition-colors duration-fast hover:bg-ink/[0.04]"
                onClick={(e) => open(t, e.currentTarget)}
              >
                {body}
              </button>
            ) : (
              <span className="inline-flex min-h-9 items-center gap-2 px-2.5 text-[13px]">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Over a chart with nothing in it: what is missing and, for a site that never had a visit, the one next step. It sits
 * over the empty axes (which keep the card's height) and lets clicks through to them.
 */
function QuietChart({ siteId, never, filtered }: { siteId: string; never: boolean; filtered: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-10 top-12 z-[2] flex items-center justify-center">
      <div className="pointer-events-auto fd-reveal rounded-card bg-white/85 px-6 py-5 text-center backdrop-blur-sm">
        <div className="text-sm font-medium text-ink">{filtered ? 'No visits match these filters' : never ? 'No visits yet' : 'No visits in this period'}</div>
        <div className="mt-1 max-w-xs text-[13px] text-stone-500">
          {filtered ? 'Remove a filter to see more.' : never ? 'The chart fills in once the tracker sends its first visit.' : 'Pick a longer period to see earlier visits.'}
        </div>
        {never && !filtered && (
          <a
            className="btn btn-sm mt-3"
            href={`/site/${siteId}/settings#install`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              navigate(`/site/${siteId}/settings#install`);
            }}
          >
            Install the tracker
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * The KPI strip while the first answer loads, in the loaded strip's shape: four tiles, and under them the quiet row a
 * site with payments gets (bounce rate, session time), so the chart does not jump when the numbers land.
 */
function TilesSkeleton({ payments }: { payments: boolean }) {
  const row = (n: number, label: string) => (
    <StatStrip flat label={label}>
      {Array.from({ length: n }, (_, i) => (
        <StatTile key={i} label={<Skeleton className="h-3.5 w-20" />} value={undefined} loading />
      ))}
    </StatStrip>
  );
  return (
    <>
      {row(4, 'Loading')}
      {payments && (
        <div className="flex h-[53px] items-center gap-6 border-b border-stone-200/70 px-5 dark:border-white/[0.07]" aria-hidden="true">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3.5 w-28" />
        </div>
      )}
    </>
  );
}

/**
 * The visitors line over the revenue strip, one instrument: both share the x axis (same y axis widths and a band
 * scale), one hairline crosshair (syncId) and the note markers. Memoized, so a tile hover or a note card does not
 * redraw the charts.
 */
const OverviewChart = memo(function OverviewChart({
  data,
  notes,
  notesByBucket,
  byDay,
  avatarDays,
  daily,
  decimals,
  noPay,
  line,
  rpv,
  showV,
  showR,
}: {
  data: Overview;
  notes: ChartNote[];
  notesByBucket: Map<string, ChartNote[]>;
  byDay: Map<string, CustomerRow[]>;
  avatarDays: Set<string>;
  daily: boolean;
  decimals: number;
  noPay: boolean;
  line: boolean;
  rpv: boolean;
  showV: boolean;
  showR: boolean;
}) {
  const { money } = useDash();
  const g = data.range.granularity;
  const series = data.series;
  // Data that stopped is a gap, not zero: the visitors line ends at the last visit and the rest is shaded "No data".
  const gap = useMemo(() => trailingGap(series, 'visitors', data.lastVisitAt), [series, data.lastVisitAt]);
  const visitorRows = useMemo(() => withGap(series, ['visitors'], gap) as typeof series, [series, gap]);
  const wrap = useRef<HTMLDivElement>(null);
  // The note hover card: set straight from the markers' handlers, so the charts themselves never re-render for it.
  const hover = useRef<NoteHoverFn>(() => {});
  // The plot's width (the box less the y axis and the right margin), so markers that would overlap can share a place.
  const [plotWidth, setPlotWidth] = useState(0);
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setPlotWidth(Math.max(0, Math.round(el.clientWidth) - 52 - 8)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const order = useMemo(() => series.map((d) => d.bucket), [series]);
  const fit = useMemo(() => ({ order, plotWidth }), [order, plotWidth]);
  // Avatars on the bars keep 22 px between them: the days with the most new customers first, the rest only in the hover card.
  const spreadDays = useMemo(() => new Set(spreadBuckets([...avatarDays], order, bucketsPerMarker(plotWidth, order.length, 22))), [avatarDays, order, plotWidth]);
  const onNoteHover = useMemo<NoteHoverFn>(() => (h) => hover.current(h), []);

  const lineSeries = useMemo(() => importLine(series), [series]);
  const ticks = useMemo(() => chartTicks(line ? lineSeries.map((d) => ({ ...d, revenue: d.combined })) : series, decimals), [line, lineSeries, series, decimals]);
  // First and last chart bucket that holds imported days: shaded behind the visitors line.
  const importedBuckets = useMemo(() => {
    const b = series.filter((d) => d.imported).map((d) => d.bucket);
    return b.length ? { from: b[0], to: b[b.length - 1] } : null;
  }, [series]);
  const rpvSeries = useMemo(() => series.map((d) => ({ ...d, rpv: d.visitors ? d.revenue / d.visitors : 0 })), [series]);
  const rpvTicks = useMemo(() => {
    const max = Math.max(0, ...rpvSeries.map((d) => d.rpv));
    const step = niceStep(max / 3) || 1;
    return [0, 1, 2, 3].map((i) => i * step);
  }, [rpvSeries]);
  const fmtBucket = useMemo(() => (b: string) => bucketLabel(b, g), [g]);
  // On a band axis Recharts puts the line cursor at the band's left edge, while the bars and the series points sit at
  // its middle. This cursor moves the hairline to the middle, so it meets the revenue strip's crosshair.
  const bandCursor = useMemo(() => <BandCursor n={series.length} />, [series.length]);
  const anim = chartAnim();

  // The chart that owns the hover card: visitors when shown, else revenue.
  const tip = (band: boolean) => (
    <Tooltip
      {...chartTooltip}
      cursor={band ? bandCursor : chartLineCursor}
      content={({ active, payload }) => {
        if (!active || !payload?.length) return null;
        const d = payload[0].payload as Overview['series'][0];
        const who = daily ? byDay.get(d.bucket) ?? [] : [];
        const marks = notesByBucket.get(d.bucket) ?? [];
        return (
          <div className="pop min-w-[208px] max-w-[280px] px-3 py-2.5 text-xs" style={{ animation: 'fd-fade var(--dur-fast) var(--ease-out) both' }}>
            <div className="mb-1.5 font-medium text-stone-500">{bucketLabel(d.bucket, g, true)}</div>
            {d.imported && <div className="mb-1.5 text-stone-400">Imported. Visitors are summed per day.</div>}
            <div className="space-y-1">
              {d.visitors === null ? <div className="text-stone-500">No data arrived</div> : <TipRow color={SERIES.visitors} label="Visitors" value={fmtNumber(d.visitors)} strong />}
              <TipRow color="rgb(var(--stone-300))" label="Pageviews" value={fmtNumber(d.pageviews)} />
              {!noPay && <TipRow color={SERIES.revenue} label={line && d.imported_revenue ? 'Native revenue' : 'Revenue'} value={money(d.revenue)} strong />}
              {!noPay && line && !!d.imported_revenue && <TipRow color="rgb(var(--stone-300))" label="Imported revenue" value={money(d.imported_revenue)} />}
              {!noPay && d.visitors > 0 && d.revenue > 0 && <TipRow label="Revenue/visitor" value={money(d.revenue / d.visitors)} />}
            </div>
            {who.length > 0 && (
              <div className="mt-2 space-y-1 border-t border-stone-200/70 pt-2">
                {who.slice(0, 3).map((r) => (
                  <div key={r.id} className="flex items-center gap-2 text-stone-600">
                    <Avatar id={r.visitor_id ?? r.id} name={r.name ?? r.pay_name} size={16} ring={false} />
                    <span className="truncate">{r.name ?? r.pay_name ?? 'New customer'}</span>
                  </div>
                ))}
                {who.length > 3 && <div className="pl-6 text-stone-400">and {who.length - 3} more</div>}
              </div>
            )}
            {marks.length > 0 && (
              <div className="mt-2 space-y-1 border-t border-stone-200/70 pt-2 text-stone-600">
                {marks.slice(0, 3).map((n) => (
                  <div key={n.id} className="flex gap-2">
                    <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-stone-400" />
                    <span className="line-clamp-2">{n.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }}
    />
  );
  // One avatar on a day's bar for its first new customer.
  const buyerLabel = (props: { x?: number | string; y?: number | string; width?: number | string; index?: number }) => {
    const d = series[props.index ?? -1];
    const who = d && spreadDays.has(d.bucket) ? byDay.get(d.bucket) : undefined;
    if (!who?.length || !d.revenue) return null;
    const cx = Number(props.x) + Number(props.width) / 2;
    const cy = Number(props.y) - 13;
    return (
      <g pointerEvents="none" style={{ animation: 'fd-fade var(--dur-base) var(--ease-out) both' }}>
        <AvatarMark id={who[0].visitor_id ?? who[0].id} name={who[0].name ?? who[0].pay_name} cx={cx} cy={cy} r={10} />
      </g>
    );
  };
  const xAxis = { ...chartXAxis, dataKey: 'bucket', tickFormatter: fmtBucket };
  const yAxis = { ...chartYAxis, width: 52 };

  return (
    // While a note's card is open, the day's tooltip steps aside so the two never overlap.
    <div ref={wrap} className="fd-draw relative [&[data-note]_.recharts-tooltip-wrapper]:!invisible">
      {rpv && (
        <div style={{ height: CHART_H - 24 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rpvSeries} margin={{ top: 14, right: 8, left: 0, bottom: 0 }}>
              {chartDefs()}
              <CartesianGrid {...chartGrid} />
              <XAxis {...xAxis} scale="band" />
              <YAxis yAxisId="p" {...yAxis} tickFormatter={(v) => money(v)} domain={[0, rpvTicks[3]]} ticks={rpvTicks} interval={0} />
              <Tooltip
                {...chartTooltip}
                cursor={bandCursor}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as (typeof rpvSeries)[0];
                  return (
                    <div className="pop min-w-[188px] px-3 py-2.5 text-xs" style={{ animation: 'fd-fade var(--dur-fast) var(--ease-out) both' }}>
                      <div className="mb-1.5 font-medium text-stone-500">{bucketLabel(d.bucket, g, true)}</div>
                      <div className="space-y-1">
                        <TipRow color={SERIES.revenue} label="Revenue/visitor" value={d.visitors ? money(d.rpv) : '–'} strong />
                        <TipRow label="Revenue" value={money(d.revenue)} />
                        <TipRow label="Visitors" value={fmtNumber(d.visitors)} />
                      </div>
                    </div>
                  );
                }}
              />
              <Area yAxisId="p" type="monotone" dataKey="rpv" fill="url(#fd-revenue)" {...chartLine(SERIES.revenue)} {...anim} />
              {noteLines(notes, 'p', true, onNoteHover, fit)}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {!rpv && showV && (
        <div style={{ height: showR ? 200 : CHART_H - 24 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={visitorRows} syncId="overview" margin={{ top: 14, right: 8, left: 0, bottom: showR ? 6 : 0 }}>
              {chartDefs()}
              <CartesianGrid {...chartGrid} />
              <XAxis {...xAxis} scale="band" hide={showR} />
              <YAxis yAxisId="v" {...yAxis} allowDecimals={false} tickFormatter={(v) => fmtNumber(v)} domain={[0, ticks.visitors[4]]} ticks={ticks.visitors} interval={0} />
              {tip(true)}
              {importedBuckets && <ReferenceArea yAxisId="v" x1={importedBuckets.from} x2={importedBuckets.to} fill="var(--chart-cursor)" fillOpacity={0.6} ifOverflow="visible" />}
              {noDataArea(gap, 'v')}
              <Area yAxisId="v" type="monotone" dataKey="visitors" fill="url(#fd-visitors)" {...chartLine(SERIES.visitors)} {...anim} />
              {noteLines(notes, 'v', true, onNoteHover, fit)}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {!rpv && showR && (
        <div style={{ height: showV ? 148 : CHART_H - 24 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={line ? lineSeries : series} syncId="overview" margin={{ top: showV ? 26 : 30, right: 8, left: 0, bottom: 0 }}>
              {chartDefs()}
              <CartesianGrid {...chartGrid} />
              <XAxis {...xAxis} />
              <YAxis yAxisId="r" {...yAxis} tickFormatter={(v) => money(v, true)} domain={[0, ticks.revenue[2]]} ticks={ticks.revenue} interval={0} />
              {/* With the visitors chart shown, it owns the hover card; this one carries the crosshair on down. */}
              {showV ? <Tooltip {...chartTooltip} cursor={chartLineCursor} content={() => null} /> : tip(false)}
              {line ? (
                <>
                  <Area yAxisId="r" type="monotone" dataKey="combined" fill="url(#fd-revenue)" {...chartLine(SERIES.revenue)} {...anim} />
                  {data.imported?.seam_bucket && (
                    <ReferenceLine
                      yAxisId="r"
                      x={data.imported.seam_bucket}
                      stroke="var(--chart-axis)"
                      strokeDasharray="4 3"
                      label={{ value: `Native data starts ${bucketLabel(data.imported.seam_bucket, g)}`, position: 'insideTopRight', fill: 'var(--chart-axis)', fontSize: 11 }}
                    />
                  )}
                </>
              ) : (
                <Bar yAxisId="r" dataKey="revenue" fill="url(#fd-revenue-bar)" radius={[4, 4, 0, 0]} maxBarSize={18} activeBar={{ fill: SERIES.revenue }} {...anim}>
                  {daily && <LabelList dataKey="revenue" content={buyerLabel} />}
                </Bar>
              )}
              {noteLines(notes, 'r', !showV, onNoteHover, fit)}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <NoteCardLayer hover={hover} wrap={wrap} />
    </div>
  );
});

/** The hover card of a note marker, placed under the marker inside the chart and kept inside its width. */
function NoteCardLayer({ hover, wrap }: { hover: React.MutableRefObject<NoteHoverFn>; wrap: React.RefObject<HTMLDivElement> }) {
  const [h, setH] = useState<NoteHover | null>(null);
  useEffect(() => {
    hover.current = (next) => {
      const el = wrap.current;
      if (el) {
        if (next) el.dataset.note = '';
        else delete el.dataset.note;
      }
      setH(next);
    };
    return () => {
      hover.current = () => {};
    };
  }, [hover, wrap]);
  if (!h || !wrap.current) return null;
  const box = wrap.current.getBoundingClientRect();
  const left = Math.max(0, Math.min(h.x - box.left - 140, box.width - 280));
  return (
    <div className="pop pointer-events-none absolute z-30" style={{ left, top: h.y - box.top + 6, animation: 'fd-pop-in var(--dur-base) var(--ease-out) both' }} role="tooltip">
      <NoteHoverCard notes={h.notes} />
    </div>
  );
}

/** The crosshair of a band axis chart, in the middle of the hovered band. Recharts passes the plot box and points. */
function BandCursor({ n, points, width }: { n: number; points?: { x: number; y: number }[]; width?: number }) {
  if (!points?.length || !width || !n) return null;
  const x = points[0].x + width / n / 2;
  return <line x1={x} x2={x} y1={points[0].y} y2={points[points.length - 1].y} stroke="var(--chart-cursor-line)" strokeWidth={1} pointerEvents="none" />;
}

/** A tooltip row: swatch, label, right-aligned value. */
function TipRow({ color, label, value, strong }: { color?: string; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: color ?? 'transparent' }} aria-hidden="true" />
      <span className="text-stone-500">{label}</span>
      <span className={`ml-auto pl-4 tabular-nums ${strong ? 'font-semibold text-ink' : 'font-medium text-stone-600'}`}>{value}</span>
    </div>
  );
}

/** The series with imported revenue added to native, as `combined` (the "Include imported history" line); `revenue` stays native. */
function importLine<T extends { revenue: number; imported_revenue?: number }>(series: T[]): (T & { combined: number })[] {
  return series.map((d) => ({ ...d, combined: d.revenue + (d.imported_revenue ?? 0) }));
}

/** A step of 1, 2, 2.5 or 5 times a power of ten, at least `raw`. */
function niceStep(raw: number): number {
  if (!(raw > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/**
 * The y ticks: five for visitors (0 to 4 steps), three for the revenue strip (0 to 2 steps), both round numbers,
 * revenue in major units.
 */
export function chartTicks(series: { visitors: number; revenue: number }[], decimals: number) {
  const maxV = Math.max(0, ...series.map((d) => d.visitors));
  const vStep = Math.max(1, Math.ceil(niceStep(maxV / 4)));
  const unit = 10 ** decimals;
  const maxR = Math.max(0, ...series.map((d) => d.revenue)) / unit;
  const rStep = niceStep(maxR / 2) * unit;
  return { visitors: [0, 1, 2, 3, 4].map((i) => i * vStep), revenue: [0, 1, 2].map((i) => i * rStep) };
}

