import { fmtMoney, fmtNumber, currencyDecimals } from '../../lib/format';

/**
 * The sidebar's product rows: one health dot and one short number per product, from answers the app already loads.
 * GET /api/sites (every page) gives the list, today's visitors and the newest session; GET /api/home (the Brief) adds
 * the period's revenue, the trend verdict and the attention items once the Brief has loaded it. No request of its own.
 */

/**
 * A product's health, one rule for the sidebar's dot, the Brief's Products panel and the product header's chip
 * (docs/DESIGN.md, "Product health"):
 *
 * - good (green): growing or steady.
 * - quiet (amber): no data for 24 to 72 hours, or falling against the period before.
 * - broken (red): silent, no data for over 72 hours, or broken, an integration that fails now.
 * - unknown (grey): added in the last day and nothing sent yet, or a product type with no numbers yet.
 */
export type Health = 'good' | 'quiet' | 'broken' | 'unknown';

/** The health dot's color. Its meaning is always in words too (a tooltip and the accessible name). */
export const HEALTH_DOT: Record<Health, string> = {
  good: 'bg-emerald-500',
  quiet: 'bg-amber-500',
  broken: 'bg-red-500',
  unknown: 'bg-stone-300',
};

/** Hours without data before a product turns amber, and before it turns red. */
export const QUIET_HOURS = 24;
export const SILENT_HOURS = 72;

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
  health: Health;
  /** The dot's meaning in words, for its tooltip and the screen reader. */
  healthText: string;
  /** The short number, or null while there is none to show. */
  value: string | null;
  /** What the number counts ("Revenue, last 30 days"). */
  valueText: string;
}

const HOUR = 3_600_000;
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

/** "30 hours" or "5 days". */
function since(ms: number): string {
  const h = Math.floor(ms / HOUR);
  return h >= 48 ? `${Math.floor(h / 24)} days` : `${h} hours`;
}

/** What health is decided from. Each screen fills it from the answers it has; `productHealth` is the one rule. */
export interface HealthFacts {
  /** website, app, extension or newsletter. */
  type: string;
  createdAt: number;
  /** The newest visit or app session, or null when none ever arrived. */
  lastSeen: number | null;
  /** An integration that fails now, in words, or null. */
  broken: string | null;
  /** The server found the product quiet (attention kind `quiet`): how an extension or a newsletter goes quiet. */
  quiet?: boolean;
  /** The verdict against the period before (siteTrend in src/worker/home.ts). */
  trend?: string;
  /** Some numbers for the period exist (an extension's or a newsletter's own counts). */
  hasNumbers?: boolean;
}

/** The health rule (docs/DESIGN.md, "Product health"). Broken first, then time since data, then the trend. */
export function productHealth(f: HealthFacts, now = Date.now()): { health: Health; text: string } {
  if (f.broken) return { health: 'broken', text: f.broken };
  // An extension or a newsletter sends events, not sessions, so the newest session says nothing about it.
  const counted = f.type === 'website' || f.type === 'app';
  if (counted) {
    if (f.lastSeen === null) {
      const age = now - f.createdAt;
      // A product added in the last day has not had time to send anything.
      if (age < QUIET_HOURS * HOUR) return { health: 'unknown', text: 'Waiting for the first visit' };
      return age < SILENT_HOURS * HOUR ? { health: 'quiet', text: 'No data yet' } : { health: 'broken', text: 'No data since it was added' };
    }
    const age = now - f.lastSeen;
    if (age > SILENT_HOURS * HOUR) return { health: 'broken', text: `No data for ${since(age)}` };
    if (age >= QUIET_HOURS * HOUR) return { health: 'quiet', text: `No data for ${since(age)}` };
  }
  if (f.quiet || f.trend === 'quiet') return { health: 'quiet', text: 'No data for a day or more' };
  if (f.trend === 'declining') return { health: 'quiet', text: 'Down against the period before' };
  if (f.trend === 'growing') return { health: 'good', text: 'Growing' };
  if (!counted && !f.trend && !f.hasNumbers) return { health: 'unknown', text: 'No numbers yet' };
  return { health: 'good', text: 'Steady' };
}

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
 * Brief has loaded it for the period on screen; without it the rows show today's visitors from /api/sites. `setup` is
 * the last setup state this tab read, if any: a failing step turns its product red here as on the Brief.
 */
export function productRows(sites: SiteListRow[], home: HomeLike | null, now = Date.now(), setup: SetupLike | null = null): ProductRow[] {
  const rows = new Map((home?.sites ?? []).map((r) => [r.id, r]));
  return [...sites]
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
    .map((s) => {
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
        },
        now,
      );
      const v = valueOf(s, row, home?.period ?? '30d');
      return { id: s.id, name: s.name, domain: s.domain, app: !!s.app_bundle_id, health: h.health, healthText: h.text, value: v.value, valueText: v.text };
    });
}

/** People on every product in the last 5 minutes. */
export const onlineNow = (sites: SiteListRow[]) => sites.reduce((n, s) => n + (s.online ?? 0), 0);
