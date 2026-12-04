import { qs, type BreakdownRow, type Kpis, type Overview } from '../../lib/api';
import { useDash } from '../../lib/context';
import { changeView, fmtNumber } from '../../lib/format';
import { useApi } from '../../lib/useApi';

/** What the story line needs, all of it already on the Overview: the KPI totals and the Channel card's rows. */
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
}

/** ", up 221%", ", down 12%", ", none in the period before", or nothing when there is no comparison or no change. */
function changeWords(cur: number, prev: number | null, fmt: (n: number) => string): string {
  if (prev === null) return '';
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

/**
 * One or two sentences above the KPI tiles, built in code from measured totals: the money first, then where it came
 * from. "Revenue $21,075, up 221%. Organic social brought the most, $6,441." Without revenue it leads with visitors;
 * a quiet period says when the last visit was. No model call.
 */
export function storyLine(s: StoryInput): string {
  const scope = s.filtered ? ' for these filters' : '';
  const { current: c, previous: p } = s;
  if (c.visitors === 0 && c.revenue === 0) {
    if (s.filtered) return 'No visits match these filters in this period.';
    if (s.lastVisitAt === null) return 'No visits yet. This line fills in after the first one.';
    return `No visits in this period. The last one came on ${s.day(s.lastVisitAt)}.`;
  }
  if (!s.noPayments && c.revenue > 0) {
    const head = `Revenue ${s.money(c.revenue)}${scope}${changeWords(c.revenue, p?.revenue ?? null, s.money)}.`;
    const top = topChannel(s.channels, 'revenue');
    if (!top) return head;
    const share = c.revenue > 0 ? top.revenue / c.revenue : 0;
    return `${head} ${top.label} brought the most, ${s.money(top.revenue)}${share >= 0.5 ? `, ${Math.round(share * 100)}% of it` : ''}.`;
  }
  const visitors = `${fmtNumber(c.visitors)} ${c.visitors === 1 ? 'visitor' : 'visitors'}${scope}${changeWords(c.visitors, p?.visitors ?? null, fmtNumber)}.`;
  const lead = s.noPayments ? visitors : `No revenue in this period. ${visitors}`;
  const top = topChannel(s.channels, 'visitors');
  return top ? `${lead} ${top.label} brought the most, ${fmtNumber(top.visitors)}.` : lead;
}

/** The story line on the Overview, from the overview answer and the Channel card's request (the same URL, so cached). */
export function StoryLine({ overview }: { overview: Overview | null }) {
  const { site, q, reloadKey, money } = useDash();
  const channels = useApi<BreakdownRow[]>(overview ? `/api/sites/${site.id}/breakdown?${qs(q, { dim: 'channel' })}` : null, reloadKey).data;
  if (!overview) return <div className="mb-4 mt-1 h-7 w-2/3 max-w-[520px] rounded-full bg-ink/[0.05]" aria-hidden="true" />;
  const text = storyLine({
    current: overview.current,
    previous: overview.previous ?? null,
    noPayments: site.payments_connected === false,
    channels: channels ?? null,
    lastVisitAt: overview.lastVisitAt ?? null,
    filtered: Object.keys(q.filters).length > 0,
    money: (n) => money(n),
    day: (ts) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: site.timezone }).format(ts),
  });
  return (
    <p className="mb-4 mt-1 max-w-[860px] text-pretty text-[19px] font-medium leading-7 tracking-[-0.01em] text-ink sm:text-[21px] sm:leading-8" aria-live="polite">
      {text}
    </p>
  );
}
