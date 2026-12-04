import { fmtMoney, fmtNumber, currencyDecimals } from '../../lib/format';

/**
 * The sidebar's product rows: one health dot and one short number per product, from answers the app already loads.
 * GET /api/sites (every page) gives the list, today's visitors and the newest session; GET /api/home (the Brief) adds
 * the period's revenue, the trend verdict and the attention items once the Brief has loaded it. No request of its own.
 */

/** good: growing or steady. quiet: no data for a day, or falling. broken: silent for two days, never sent data, or an integration that stopped. */
export type Health = 'good' | 'quiet' | 'broken' | 'unknown';

/** The fields of a GET /api/sites row the sidebar reads. */
export interface SiteListRow {
  id: string;
  name: string;
  domain: string;
  app_bundle_id: string | null;
  product_type?: string | null;
  created_at: number;
  visitors24h?: number;
  online?: number;
  last_session_at?: number | null;
  capped_at?: number | null;
  app_rejected_at?: number | null;
}

/** The fields of GET /api/home the sidebar reads (components/home/types.ts HomeData). */
export interface HomeLike {
  period: string;
  sites: {
    id: string;
    currency: string;
    payments?: boolean;
    lastSeen: number | null;
    current: { visitors: number; revenue: Record<string, number> };
    trend?: { status: string };
    type?: string;
    product?: { headline: string; metrics: { key: string; label: string; value: number }[] } | null;
  }[];
  attention?: { siteId: string; kind: string }[];
}

export interface ProductRow {
  id: string;
  name: string;
  domain: string;
  app: boolean;
  health: Health;
  /** The dot's meaning in words, for its tooltip and the screen reader. */
  healthText: string;
  /** The short number, or null while there is none to show. */
  value: string | null;
  /** What the number counts ("Revenue, last 30 days"). */
  valueText: string;
}

const HOUR = 3_600_000;
const BROKEN_KINDS: Record<string, string> = {
  no_data: 'No data yet',
  apps_no_data: 'No app sessions yet',
  payments_stopped: 'Payments stopped arriving',
  webhook_refused: 'Payment webhook refused',
};

const PERIOD_WORDS: Record<string, string> = {
  today: 'today',
  yesterday: 'yesterday',
  '24h': 'last 24 hours',
  '7d': 'last 7 days',
  '30d': 'last 30 days',
  '90d': 'last 90 days',
  thisquarter: 'this quarter',
  lastquarter: 'last quarter',
  '12m': 'last 12 months',
  all: 'all time',
};

const typeOf = (s: SiteListRow) => s.product_type || (s.app_bundle_id ? 'app' : 'website');

/** "5 hours" or "3 days". */
function since(ms: number): string {
  const h = Math.floor(ms / HOUR);
  return h >= 48 ? `${Math.floor(h / 24)} days` : `${h} hours`;
}

function healthOf(s: SiteListRow, row: HomeLike['sites'][number] | undefined, kinds: Set<string>, now: number): { health: Health; text: string } {
  for (const k of Object.keys(BROKEN_KINDS)) if (kinds.has(k)) return { health: 'broken', text: BROKEN_KINDS[k] };
  if (s.capped_at) return { health: 'broken', text: "Reached today's write cap" };
  if (s.app_rejected_at) return { health: 'broken', text: 'App events refused: no bundle id' };
  const type = typeOf(s);
  // An extension or a newsletter sends events, not sessions, so the newest session says nothing about it.
  const counted = type === 'website' || type === 'app';
  const last = row ? row.lastSeen : (s.last_session_at ?? null);
  if (counted) {
    if (last === null) {
      // A product added in the last day has not had time to send anything.
      return now - s.created_at < 24 * HOUR ? { health: 'unknown', text: 'Waiting for the first visit' } : { health: 'broken', text: 'No data yet' };
    }
    const age = now - last;
    if (age >= 48 * HOUR) return { health: 'broken', text: `No data for ${since(age)}` };
    if (age >= 24 * HOUR) return { health: 'quiet', text: `Quiet for ${since(age)}` };
  }
  // The Brief's own verdict: an event product (or any product) it found quiet for a day or more.
  if (kinds.has('quiet')) return { health: 'quiet', text: 'No data for a day or more' };
  const status = row?.trend?.status;
  if (status === 'declining') return { health: 'quiet', text: 'Down against the period before' };
  if (status === 'growing') return { health: 'good', text: 'Growing' };
  if (!counted && !row) return { health: 'unknown', text: 'No numbers yet' };
  return { health: 'good', text: 'Steady' };
}

function valueOf(s: SiteListRow, row: HomeLike['sites'][number] | undefined, period: string): { value: string | null; text: string } {
  const when = PERIOD_WORDS[period] ?? 'this period';
  if (row) {
    const minor = row.current.revenue[row.currency] ?? 0;
    if (row.payments !== false && minor > 0) return { value: fmtMoney(minor, row.currency, currencyDecimals(row.currency), true), text: `Revenue, ${when}` };
    const head = row.product?.metrics.find((m) => m.key === row.product!.headline);
    if (head) return { value: fmtNumber(head.value), text: `${head.label}, ${when}` };
    return { value: fmtNumber(row.current.visitors), text: `Visitors, ${when}` };
  }
  if (typeof s.visitors24h === 'number') return { value: fmtNumber(s.visitors24h), text: 'Visitors, last 24 hours' };
  return { value: null, text: '' };
}

/**
 * One row per product, A to Z, so the list never reorders while answers arrive. `home` is the Brief's answer when the
 * Brief has loaded it for the period on screen; without it the rows show today's visitors from /api/sites.
 */
export function productRows(sites: SiteListRow[], home: HomeLike | null, now = Date.now()): ProductRow[] {
  const rows = new Map((home?.sites ?? []).map((r) => [r.id, r]));
  const kinds = new Map<string, Set<string>>();
  for (const a of home?.attention ?? []) {
    if (!kinds.has(a.siteId)) kinds.set(a.siteId, new Set());
    kinds.get(a.siteId)!.add(a.kind);
  }
  return [...sites]
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
    .map((s) => {
      const row = rows.get(s.id);
      const h = healthOf(s, row, kinds.get(s.id) ?? new Set(), now);
      const v = valueOf(s, row, home?.period ?? '30d');
      return { id: s.id, name: s.name, domain: s.domain, app: !!s.app_bundle_id, health: h.health, healthText: h.text, value: v.value, valueText: v.text };
    });
}

/** The Brief entry's count: products that are not fine, red when any of them is broken. */
export function briefCount(rows: ProductRow[]): { count: number; broken: boolean } {
  const off = rows.filter((r) => r.health === 'broken' || r.health === 'quiet');
  return { count: off.length, broken: off.some((r) => r.health === 'broken') };
}

/** People on every product in the last 5 minutes. */
export const onlineNow = (sites: SiteListRow[]) => sites.reduce((n, s) => n + (s.online ?? 0), 0);
