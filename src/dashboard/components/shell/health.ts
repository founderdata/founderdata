import { fmtMoney, fmtNumber, currencyDecimals } from '../../lib/format';

/**
 * The sidebar's product rows: one health dot and one short number per product, from answers the app already loads.
 * GET /api/sites (every page) gives the list, today's visitors and the newest session; GET /api/home (the Brief) adds
 * the period's revenue, the trend verdict and the attention items once the Brief has loaded it. No request of its own.
 */

/**
 * A product's health is two signals (docs/DESIGN.md, "Product health"), one rule for the sidebar, the Brief's Products
 * panel, the product header and Settings:
 *
 * 1. The dot is performance against the period before: growing (green), steady (neutral), falling (amber), broken
 *    (red), unknown (hollow, nothing measured yet). Red only means broken: an integration that fails now, the write
 *    cap, or data that stopped arriving past the product's normal gap (at most 72 hours).
 * 2. Freshness is its own chip, shown only once data is late, always in the words of freshnessText():
 *    "No data since Dec 3, 14:00".
 */
export type Performance = 'growing' | 'steady' | 'falling' | 'broken' | 'unknown';

/** The dot's color for each performance. Its meaning is always in words too (a tooltip and the accessible name). */
export const PERFORMANCE_DOT: Record<Performance, string> = {
  growing: 'bg-emerald-500',
  steady: 'bg-stone-400',
  falling: 'bg-amber-500',
  broken: 'bg-red-500',
  unknown: 'bg-transparent ring-1 ring-inset ring-stone-400',
};

/** The legend for the dot, in the order the Products panel's tooltip lists it. */
export const PERFORMANCE_LEGEND: { performance: Performance; text: string }[] = [
  { performance: 'growing', text: 'Growing against the period before' },
  { performance: 'steady', text: 'About the same' },
  { performance: 'falling', text: 'Falling against the period before' },
  { performance: 'broken', text: 'Broken: data stopped arriving, or a payment or integration fails' },
];

/**
 * The old four-state health, kept so code written against it still compiles: growing and steady are `good`, falling or
 * late data is `quiet`. New code reads `performance` and `freshness`.
 * @deprecated Use Performance and freshnessText.
 */
export type Health = 'good' | 'quiet' | 'broken' | 'unknown';
/** @deprecated Use PERFORMANCE_DOT. */
export const HEALTH_DOT: Record<Health, string> = {
  good: 'bg-emerald-500',
  quiet: 'bg-amber-500',
  broken: 'bg-red-500',
  unknown: 'bg-stone-300',
};

/** Data is never called late before this many hours, and always called broken after this many. */
export const QUIET_HOURS = 12;
export const SILENT_HOURS = 72;

const HOUR = 3_600_000;

/**
 * Hours without data after which a product counts as broken: eight of its usual gaps between visits, from 12 to 72
 * hours. A product with 1,000 visits a day is late after 12 hours; one with 3 a day after 64. Without a measured rate
 * it is 24 hours.
 */
export function lateAfterHours(perDay: number | undefined): number {
  if (perDay === undefined || !Number.isFinite(perDay)) return 24;
  if (perDay <= 0) return SILENT_HOURS;
  return Math.min(SILENT_HOURS, Math.max(QUIET_HOURS, Math.ceil((8 * 24) / perDay)));
}

/**
 * The one wording for late data, everywhere: "No data since Dec 3, 14:00", or "No data yet" when nothing ever arrived.
 * `tz` is the reporting timezone when the screen knows it, else the browser's.
 */
export function freshnessText(lastSeen: number | null, tz?: string): string {
  if (lastSeen === null) return 'No data yet';
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  let when: string;
  try {
    when = new Date(lastSeen).toLocaleString('en-US', tz ? { ...opts, timeZone: tz } : opts);
  } catch {
    when = new Date(lastSeen).toLocaleString('en-US', opts);
  }
  return `No data since ${when}`;
}

/** "28 hours" or "5 days", for sentences that count the gap. */
export function lateFor(ms: number): string {
  const h = Math.floor(ms / HOUR);
  return h >= 48 ? `${Math.floor(h / 24)} days` : `${h} ${h === 1 ? 'hour' : 'hours'}`;
}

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
  /** The reporting timezone, for the freshness words. */
  tz?: string;
  /** The period's bounds, for the visitors a day each product's normal gap is measured from. */
  range?: { from: number; to: number };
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
  attention?: { siteId: string; kind: string; text?: string }[];
  actions?: { site_id: string; kind: string }[];
}

/** The setup steps health reads: a step that is set up and failing makes its product broken. */
export interface SetupLike {
  steps: { site: { id: string } | null; status: string; title: string }[];
}

export interface ProductRow {
  id: string;
  name: string;
  domain: string;
  app: boolean;
  /** website, app, extension or newsletter: the rail's icon. */
  type: string;
  /** The dot: growing, steady, falling, broken or unknown. */
  performance: Performance;
  /** The dot's meaning in words ("Growing", "No data since Dec 3, 14:00"), for its tooltip and the screen reader. */
  performanceText: string;
  /** freshnessText() once data is late, else null: the freshness chip. */
  freshness: string | null;
  /** The short number, or null while there is none to show. */
  value: string | null;
  /** What the number counts ("Revenue, last 30 days"). */
  valueText: string;
  /** @deprecated The old four-state health; read performance and freshness. */
  health: Health;
  /** @deprecated performanceText. */
  healthText: string;
}

/** Attention kinds that mean an integration fails now, and how the dot's tooltip says it. */
const BROKEN_KINDS: Record<string, string> = {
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
  custom: 'this range',
};

const typeOf = (s: SiteListRow) => s.product_type || (s.app_bundle_id ? 'app' : 'website');

/** What health is decided from. Each screen fills it from the answers it has; `productHealth` is the one rule. */
export interface HealthFacts {
  /** website, app, extension or newsletter. */
  type: string;
  createdAt: number;
  /** The newest visit, app session or event, or null when none ever arrived. */
  lastSeen: number | null;
  /** An integration that fails now, in words, or null. */
  broken: string | null;
  /** The server found the product quiet (attention kind `quiet`): how an extension or a newsletter goes quiet. */
  quiet?: boolean;
  /** The verdict against the period before (siteTrend in src/worker/home.ts). */
  trend?: string;
  /** Some numbers for the period exist (an extension's or a newsletter's own counts). */
  hasNumbers?: boolean;
  /** Visitors a day in the period, for the product's normal gap (lateAfterHours). */
  perDay?: number;
  /** The reporting timezone, for the freshness words. */
  tz?: string;
}

/** What productHealth answers: the dot, its words, and the freshness chip's words once data is late. */
export interface ProductHealth {
  performance: Performance;
  text: string;
  /** freshnessText() when data is late, else null. */
  freshness: string | null;
  /** @deprecated The old four-state health. */
  health: Health;
}

const LEGACY: Record<Performance, Health> = { growing: 'good', steady: 'good', falling: 'quiet', broken: 'broken', unknown: 'unknown' };

function answer(performance: Performance, text: string, freshness: string | null = null): ProductHealth {
  return { performance, text, freshness, health: freshness && performance !== 'broken' ? 'quiet' : LEGACY[performance] };
}

/**
 * The health rule (docs/DESIGN.md, "Product health"). Broken first: a failing integration, then data late past the
 * product's normal gap (lateAfterHours) or past 72 hours. Then the trend decides the dot.
 */
export function productHealth(f: HealthFacts, now = Date.now()): ProductHealth {
  if (f.broken) return answer('broken', f.broken);
  // A website or an app sends visits; an extension or a newsletter sends events, which the server's `quiet` reads.
  const counted = f.type === 'website' || f.type === 'app';
  if (f.lastSeen === null && counted) {
    const age = now - f.createdAt;
    // A product added in the last day has not had time to send anything.
    if (age < 24 * HOUR) return answer('unknown', 'Waiting for the first visit');
    return age < SILENT_HOURS * HOUR ? answer('unknown', 'No data yet', 'No data yet') : answer('broken', 'No data since it was added', 'No data yet');
  }
  if (f.lastSeen !== null) {
    const age = now - f.lastSeen;
    const late = counted ? age > lateAfterHours(f.perDay) * HOUR || age > SILENT_HOURS * HOUR : !!f.quiet;
    if (late) {
      const words = freshnessText(f.lastSeen, f.tz);
      return answer('broken', words, words);
    }
  } else if (f.quiet) {
    return answer('broken', 'No data yet', 'No data yet');
  }
  if (f.trend === 'declining') return answer('falling', 'Falling against the period before');
  if (f.trend === 'growing') return answer('growing', 'Growing against the period before');
  if (!counted && !f.trend && !f.hasNumbers) return answer('unknown', 'No numbers yet');
  return answer('steady', 'About the same as the period before');
}

/** Health without the freshness part: the old name for productHealth. */
export const siteHealth = productHealth;

/**
 * Why a product is broken, from what the Brief's answer and the setup state say: a payment that stopped, a webhook
 * the server refused, a next action that says an integration fails, or a setup step that is set up and failing.
 */
export function brokenReason(siteId: string, home: Pick<HomeLike, 'attention' | 'actions'> | null, setup: SetupLike | null): string | null {
  for (const a of home?.attention ?? []) if (a.siteId === siteId && BROKEN_KINDS[a.kind]) return BROKEN_KINDS[a.kind];
  if ((home?.actions ?? []).some((a) => a.site_id === siteId && a.kind === 'integration_failing')) return 'An integration is failing';
  const step = setup?.steps.find((s) => s.site?.id === siteId && s.status === 'broken');
  return step ? `${step.title} is failing` : null;
}

/** The short number and what it counts, plus the two sort keys: revenue in minor units (null without money) and the count. */
function valueOf(s: SiteListRow, row: HomeLike['sites'][number] | undefined, period: string): { value: string | null; text: string; money: number | null; count: number } {
  const when = PERIOD_WORDS[period] ?? 'this period';
  if (row) {
    const minor = row.current.revenue[row.currency] ?? 0;
    if (row.payments !== false && minor > 0) return { value: fmtMoney(minor, row.currency, currencyDecimals(row.currency), true), text: `Revenue, ${when}`, money: minor, count: 0 };
    const head = row.product?.metrics.find((m) => m.key === row.product!.headline);
    if (head) return { value: fmtNumber(head.value), text: `${head.label}, ${when}`, money: null, count: head.value };
    return { value: fmtNumber(row.current.visitors), text: `Visitors, ${when}`, money: null, count: row.current.visitors };
  }
  if (typeof s.visitors24h === 'number') return { value: fmtNumber(s.visitors24h), text: 'Visitors, last 24 hours', money: null, count: s.visitors24h };
  return { value: null, text: '', money: null, count: 0 };
}

/**
 * The one product order, for the sidebar and the Brief's Products panel: broken first, then products with money by the
 * period's revenue, then the rest by their main count, both largest first, then A to Z.
 */
export function rankProducts<T extends { performance: Performance; money: number | null; count: number; name: string }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      Number(b.performance === 'broken') - Number(a.performance === 'broken') ||
      Number(b.money !== null) - Number(a.money !== null) ||
      (b.money ?? 0) - (a.money ?? 0) ||
      b.count - a.count ||
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
}

/** Days between two instants, at least one. */
const daysOf = (r: { from: number; to: number } | undefined) => (r ? Math.max(1, (r.to - r.from) / 86_400_000) : 0);

/**
 * One row per product, in the one product order (rankProducts). `home` is the Brief's answer when the tab has it for
 * the period on screen; without it the rows show today's visitors from /api/sites. `setup` is the last setup state
 * this tab read, if any: a failing step turns its product red here as on the Brief.
 */
export function productRows(sites: SiteListRow[], home: HomeLike | null, now = Date.now(), setup: SetupLike | null = null): ProductRow[] {
  const rows = new Map((home?.sites ?? []).map((r) => [r.id, r]));
  const days = daysOf(home?.range);
  const list = sites.map((s) => {
    const row = rows.get(s.id);
    const broken = s.capped_at ? "Reached today's write cap" : s.app_rejected_at ? 'App events refused: no bundle id' : brokenReason(s.id, home, setup);
    const h = productHealth(
      {
        type: typeOf(s),
        createdAt: s.created_at,
        lastSeen: row ? row.lastSeen : (s.last_session_at ?? null),
        broken,
        quiet: (home?.attention ?? []).some((a) => a.siteId === s.id && a.kind === 'quiet'),
        trend: row?.trend?.status,
        hasNumbers: !!row,
        perDay: row && days ? row.current.visitors / days : undefined,
        tz: home?.tz,
      },
      now,
    );
    const v = valueOf(s, row, home?.period ?? '30d');
    const out: ProductRow = {
      id: s.id,
      name: s.name,
      domain: s.domain,
      app: !!s.app_bundle_id,
      type: typeOf(s),
      performance: h.performance,
      performanceText: h.text,
      freshness: h.freshness,
      value: v.value,
      valueText: v.text,
      health: h.health,
      healthText: h.freshness ?? h.text,
    };
    return { row: out, performance: h.performance, money: v.money, count: v.count, name: s.name };
  });
  return rankProducts(list).map((x) => x.row);
}

/** People on every product in the last 5 minutes. */
export const onlineNow = (sites: SiteListRow[]) => sites.reduce((n, s) => n + (s.online ?? 0), 0);
