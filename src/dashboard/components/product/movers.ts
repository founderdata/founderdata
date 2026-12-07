import { qs, type BreakdownRow, type Query } from '../../lib/api';
import { useApi } from '../../lib/useApi';

/**
 * What moved a number: the sources or entry pages whose share changed the most against the period before. The story
 * line names the first one, and the evidence drawer lists the top three. Both read GET /api/sites/:id/breakdown for the
 * period and again with compare=previous, so the rows add up to the total on both sides (one session, one row).
 */
export interface Mover {
  /** The breakdown it came from: a channel or an entry page. */
  dim: 'channel' | 'entry_page';
  label: string;
  current: number;
  previous: number;
  /** current minus previous. */
  delta: number;
}

/** A row's name as a sentence reads it: the bare "/" entry page is the home page. */
/**
 * A mover as the story line names it: "/pricing" for a web page, "The home page" for "/", and for an app's screen its
 * name: "The Today screen", never the path "/Today".
 */
export const moverName = (m: Pick<Mover, 'dim' | 'label'>, app = false) => {
  if (m.dim !== 'entry_page') return m.label;
  if (app) {
    const name = m.label.replace(/^\/+/, '').trim();
    return name ? `The ${name} screen` : 'The first screen';
  }
  return m.label === '/' ? 'The home page' : m.label;
};

/** Rows that are not a source or a page ("No source", "App Store, no source") explain nothing about the change. */
const real = (r: BreakdownRow) => !!r.label && !r.noVisit && !r.appStore;

/**
 * Every row's change in `by`, joined by label across the two periods. A row only in one period counts 0 on the
 * other side. Sorted with the change in the same direction as `total` first, largest first; rows that moved against
 * it come after, so the list explains the change before it lists what offset it.
 */
export function moversOf(dim: Mover['dim'], cur: BreakdownRow[] | null, prev: BreakdownRow[] | null, by: 'revenue' | 'visitors', total: number): Mover[] {
  if (!cur || !prev) return [];
  const m = new Map<string, Mover>();
  for (const r of cur.filter(real)) m.set(r.label!, { dim, label: r.label!, current: r[by], previous: 0, delta: r[by] });
  for (const r of prev.filter(real)) {
    const e = m.get(r.label!) ?? { dim, label: r.label!, current: 0, previous: 0, delta: 0 };
    e.previous = r[by];
    e.delta = e.current - e.previous;
    m.set(r.label!, e);
  }
  const up = total >= 0;
  return [...m.values()]
    .filter((x) => x.delta !== 0)
    .sort((a, b) => {
      const sa = up ? a.delta > 0 : a.delta < 0;
      const sb = up ? b.delta > 0 : b.delta < 0;
      if (sa !== sb) return sa ? -1 : 1;
      return Math.abs(b.delta) - Math.abs(a.delta);
    });
}

/**
 * The one row that moved `by` the most in the direction of the change, from the channels and the entry pages. Both
 * split the same total, so the larger single change is the sharper answer; on a tie the page wins, it says more.
 */
export function driverOf(channels: Mover[], pages: Mover[], change: number): Mover | null {
  const pick = (list: Mover[]) => list.find((x) => (change >= 0 ? x.delta > 0 : x.delta < 0)) ?? null;
  const c = pick(channels);
  const p = pick(pages);
  if (!c) return p;
  if (!p) return c;
  return Math.abs(p.delta) >= Math.abs(c.delta) ? p : c;
}

/** The share of `by` the biggest channel holds, from 0 to 1: over 0.9 the source clause says nothing. */
export function topShare(rows: BreakdownRow[] | null, by: 'revenue' | 'visitors', total: number): number {
  if (!rows?.length || total <= 0) return 0;
  return Math.max(0, ...rows.filter(real).map((r) => r[by])) / total;
}

/**
 * The four breakdown answers movers need. The current channel rows are the Channel card's own request (same URL, one
 * shared answer); the other three load only once `on` is true, after the overview arrived.
 */
export function useMoverRows(siteId: string, q: Query, reloadKey: number, on: boolean) {
  const url = (dim: string, prev: boolean) => (on ? `/api/sites/${siteId}/breakdown?${qs(q, prev ? { dim, compare: 'previous' } : { dim })}` : null);
  const a = useApi<BreakdownRow[]>(url('channel', false), reloadKey);
  const b = useApi<BreakdownRow[]>(url('channel', true), reloadKey);
  const c = useApi<BreakdownRow[]>(url('entry_page', false), reloadKey);
  const d = useApi<BreakdownRow[]>(url('entry_page', true), reloadKey);
  // Settled: every answer arrived or failed, so a line that waits for them never waits forever.
  const ready = on && [a, b, c, d].every((r) => r.data || r.error);
  return { channels: a.data ?? null, channelsBefore: b.data ?? null, pages: c.data ?? null, pagesBefore: d.data ?? null, ready };
}
