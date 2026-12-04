import { qs, type BreakdownRow, type Kpis, type Overview } from '../../lib/api';
import { useDash } from '../../lib/context';
import { changeView, fmtNumber } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { LensId } from '../../lib/sections';
import { typeOf, type ProductNumbers } from '../ProductType';
import { driverOf, moverName, moversOf, topShare, useMoverRows, type Mover } from './movers';

/** What the Overview's story line needs, all of it already on the Overview: the KPI totals and the Channel card's rows. */
export interface StoryInput {
  current: Pick<Kpis, 'visitors' | 'revenue'>;
  previous: Pick<Kpis, 'visitors' | 'revenue'> | null;
  /** No payment provider set up and no payment ever (GET /api/sites payments_connected false). */
  noPayments: boolean;
  /** The Channel card's rows, or null before they arrive. */
  channels: BreakdownRow[] | null;
  /** When the last visit or app session started; null before the first one. */
  lastVisitAt: number | null;
  filtered: boolean;
  money: (minor: number) => string;
  /** "Dec 3" for a time, in the site's timezone. */
  day: (ts: number) => string;
  /**
   * The source or page that moved the lead number the most against the period before (components/product/movers.ts).
   * With it the line names the cause of the change; without it, the channel that brought the most.
   */
  driver?: Mover | null;
  /** An extension's or a newsletter's own numbers (GET /api/sites/:id/product): it leads with them when nothing was paid. */
  product?: ProductNumbers | null;
}

/** One number a lens leads with: "706 weekly active, down 1%". */
export interface StoryMetric {
  /** Lower case unless it is a name: "weekly active", "installs", "trials". */
  label: string;
  value: number;
  /** The same number for the period before; null or absent leaves the change out. */
  previous?: number | null;
  /** How the number reads. Counts by default. */
  format?: (n: number) => string;
  /** A rate (a fraction from 0 to 1): its change reads in points. */
  rate?: boolean;
  /** "$1,234 revenue" puts the value first and the label after it, as counts do; `before` reads "Revenue $1,234". */
  order?: 'value-first' | 'label-first';
}

/** What a lens names as the cause: "/pricing added the most, $11,020 more." */
export interface StoryDriver {
  label: string;
  /** The change it brought, in the metric's units: positive added, negative took away. */
  delta: number;
  format?: (n: number) => string;
}

/** ", up 221%", ", down 12%", ", none in the period before", or nothing when there is no comparison or no change. */
export function changeWords(cur: number, prev: number | null | undefined, fmt: (n: number) => string, rate = false): string {
  if (prev === null || prev === undefined) return '';
  if (rate) {
    if (cur === prev) return ', the same as the period before';
    const pts = Math.abs(cur - prev) * 100;
    return `, ${cur > prev ? 'up' : 'down'} ${pts >= 10 ? Math.round(pts) : Math.round(pts * 10) / 10} ${pts === 1 ? 'point' : 'points'}`;
  }
  if (prev === 0 && cur > 0) return ', none in the period before';
  const v = changeView(cur, prev, { fmt });
  if (v.kind === 'none' || v.kind === 'noData') return v.kind === 'none' ? ', the same as the period before' : '';
  const amount = v.text.replace(/\s*[↑↓]$/, '').replace(/^[+−]/, '');
  return `, ${v.up ? 'up' : 'down'} ${amount}`;
}

/** The channel row that brought the most of `by`, leaving out the rows that are not a channel ("No source"). */
function topChannel(rows: BreakdownRow[] | null, by: 'revenue' | 'visitors'): BreakdownRow | null {
  const real = (rows ?? []).filter((r) => r.label && !r.noVisit && !r.appStore && r[by] > 0);
  return real.sort((a, b) => b[by] - a[by])[0] ?? null;
}

/** "/pricing added the most, $11,020 more." or "Organic social lost the most, 120 fewer." */
export function driverWords(d: StoryDriver, money = false): string {
  const fmt = d.format ?? fmtNumber;
  const amount = fmt(Math.abs(d.delta));
  if (d.delta >= 0) return `${d.label} added the most, ${amount} more.`;
  return `${d.label} lost the most, ${amount} ${money ? 'less' : 'fewer'}.`;
}

/** "706 weekly active, down 1%." One sentence per metric, at most two, then the driver. */
export function metricsStory(metrics: StoryMetric[], driver?: StoryDriver | null, scope = ''): string {
  const parts = metrics.slice(0, 2).map((m, i) => {
    const fmt = m.format ?? fmtNumber;
    const value = fmt(m.value);
    const head = m.order === 'label-first' ? `${capital(m.label)} ${value}` : `${value} ${m.label}`;
    return `${i === 0 ? capital(head) : head}${i === 0 ? scope : ''}${changeWords(m.value, m.previous, fmt, m.rate)}.`;
  });
  if (driver && driver.delta !== 0) parts.push(driverWords(driver));
  return parts.join(' ');
}

const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** An extension leads with weekly active and installs; a newsletter with subscribers and the net change. */
export function productStory(p: ProductNumbers, scope = ''): string | null {
  const m = (k: string) => p.metrics.find((x) => x.key === k);
  if (p.type === 'extension') {
    const wau = m('weekly_active');
    const inst = m('installs');
    if (!wau) return null;
    return metricsStory(
      [
        { label: 'weekly active', value: wau.value, previous: wau.previous },
        ...(inst ? [{ label: inst.value === 1 ? 'install' : 'installs', value: inst.value, previous: inst.previous }] : []),
      ],
      null,
      scope,
    );
  }
  const subs = m('subscribers');
  if (!subs) return null;
  const net = subs.value - subs.previous;
  const joined = m('new_subscribers')?.value ?? 0;
  const left = m('unsubscribes')?.value ?? 0;
  const head = `${fmtNumber(subs.value)} ${subs.value === 1 ? 'subscriber' : 'subscribers'}${scope}`;
  const change = net === 0 ? ', the same as at the start of the period.' : `, ${fmtNumber(Math.abs(net))} ${net > 0 ? 'more' : 'fewer'} than at the start of the period.`;
  const flow = joined || left ? ` ${fmtNumber(joined)} joined and ${fmtNumber(left)} left.` : '';
  return `${head}${change}${flow}`;
}

/**
 * One or two sentences above the KPI tiles, built in code from measured totals: the money and its change first, then
 * what moved it. "Revenue $21,075, up 221%. /pricing added the most, $11,020 more." Without revenue it leads with the
 * product type's own count (weekly active, subscribers) or visitors. When one source holds over 90% of the number,
 * naming it says nothing, so the source clause goes. A quiet period says when the last visit was. No model call.
 */
export function storyLine(s: StoryInput): string {
  const scope = s.filtered ? ' for these filters' : '';
  const { current: c, previous: p } = s;
  if (!s.noPayments && c.revenue > 0) {
    const head = `Revenue ${s.money(c.revenue)}${scope}${changeWords(c.revenue, p?.revenue ?? null, s.money)}.`;
    if (s.driver && s.driver.delta !== 0 && p && p.revenue !== c.revenue) {
      // A page is always worth naming; a channel only when it is not nearly all of the money.
      if (s.driver.dim === 'entry_page' || topShare(s.channels, 'revenue', c.revenue) <= 0.9) return `${head} ${driverWords({ label: moverName(s.driver), delta: s.driver.delta, format: s.money }, true)}`;
      return head;
    }
    const top = topChannel(s.channels, 'revenue');
    if (!top) return head;
    const share = top.revenue / c.revenue;
    if (share > 0.9) return head;
    return `${head} ${top.label} brought the most, ${s.money(top.revenue)}${share >= 0.5 ? `, ${Math.round(share * 100)}% of it` : ''}.`;
  }
  // No revenue: an extension or a newsletter leads with its own count, which visits do not measure.
  const own = s.product ? productStory(s.product, scope) : null;
  if (own) return s.noPayments ? own : `No revenue in this period. ${own}`;
  if (c.visitors === 0 && c.revenue === 0) {
    if (s.filtered) return 'No visits match these filters in this period.';
    if (s.lastVisitAt === null) return 'No visits yet. This line fills in after the first one.';
    return `No visits in this period. The last one came on ${s.day(s.lastVisitAt)}.`;
  }
  const visitors = `${fmtNumber(c.visitors)} ${c.visitors === 1 ? 'visitor' : 'visitors'}${scope}${changeWords(c.visitors, p?.visitors ?? null, fmtNumber)}.`;
  const lead = s.noPayments ? visitors : `No revenue in this period. ${visitors}`;
  if (topShare(s.channels, 'visitors', c.visitors) > 0.9) return lead;
  if (s.driver && s.driver.delta !== 0 && p && p.visitors !== c.visitors) return `${lead} ${driverWords({ label: moverName(s.driver), delta: s.driver.delta })}`;
  const top = topChannel(s.channels, 'visitors');
  return top ? `${lead} ${top.label} brought the most, ${fmtNumber(top.visitors)}.` : lead;
}

/**
 * The line's look: large, light and tight, in the site's title voice. The first sentence (the answer) is ink, what
 * follows it (the evidence) is set back in the muted title shade, as the site's two-part titles are.
 */
const LINE = 'mb-5 mt-2 max-w-[920px] text-pretty text-[22px] font-[450] leading-[1.25] tracking-[-0.03em] text-ink sm:text-[28px] sm:leading-[1.2]';

/** "Revenue $21,769, up 237%." in ink, then the rest set back. The text reads the same to a screen reader. */
export function TwoPart({ text }: { text: string }) {
  const at = text.indexOf('. ');
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at + 1)} <span className="title-mute">{text.slice(at + 2)}</span>
    </>
  );
}

/**
 * The story line on top of a lens view. Three ways to fill it, all optional, so any lens can use it:
 *
 * - `overview`: the Overview's own line, from the overview answer, the channel rows and what moved the number.
 * - `metrics` (and `driver`): a lens's lead numbers, "56 trials, down 4 points. Paywall added the most, 12 more."
 * - `text`: a sentence the lens built itself.
 *
 * `lens` names the lens for screen readers and tests. With nothing to say yet (`loading`, or an overview still on its
 * way) it holds the line's height.
 */
export function StoryLine({
  overview,
  text,
  lens,
  metrics,
  driver,
  loading = false,
}: {
  overview?: Overview | null;
  text?: string | null;
  lens?: LensId;
  metrics?: StoryMetric[];
  driver?: StoryDriver | null;
  loading?: boolean;
}) {
  if (text !== undefined || metrics !== undefined) {
    const line = text ?? (metrics?.length ? metricsStory(metrics, driver) : null);
    if (loading || !line) return loading ? <Placeholder /> : null;
    return (
      <p className={LINE} aria-live="polite" data-lens={lens}>
        <TwoPart text={line} />
      </p>
    );
  }
  return <OverviewStory overview={overview ?? null} />;
}

function Placeholder() {
  return <div className="mb-5 mt-2 h-8 w-2/3 max-w-[560px] rounded-full bg-ink/[0.05]" aria-hidden="true" />;
}

/** The Overview's line: the overview answer, the Channel card's rows (the same URL, so cached) and what moved them. */
function OverviewStory({ overview }: { overview: Overview | null }) {
  const { site, q, reloadKey, money } = useDash();
  const rows = useMoverRows(site.id, q, reloadKey, !!overview);
  const t = typeOf(site);
  const counted = t === 'extension' || t === 'newsletter';
  const product = useApi<{ product: ProductNumbers | null }>(overview && counted ? `/api/sites/${site.id}/product?${qs(q)}` : null, reloadKey).data?.product ?? null;
  if (!overview || !rows.ready || (counted && !product && overview.current.revenue === 0)) return <Placeholder />;
  const paid = site.payments_connected !== false && overview.current.revenue > 0;
  const by = paid ? 'revenue' : 'visitors';
  const change = overview.current[by] - (overview.previous?.[by] ?? 0);
  const driver = driverOf(moversOf('channel', rows.channels, rows.channelsBefore, by, change), moversOf('entry_page', rows.pages, rows.pagesBefore, by, change), change);
  const text = storyLine({
    current: overview.current,
    previous: overview.previous ?? null,
    noPayments: site.payments_connected === false,
    channels: rows.channels,
    lastVisitAt: overview.lastVisitAt ?? null,
    filtered: Object.keys(q.filters).length > 0,
    money: (n) => money(n),
    day: (ts) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: site.timezone }).format(ts),
    driver,
    product,
  });
  return (
    <p className={LINE} aria-live="polite" data-lens="overview">
      <TwoPart text={text} />
    </p>
  );
}
