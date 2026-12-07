// The Brief's words and lists (src/dashboard/components/home/brief.ts): the headline from measured totals, Needs you,
// What changed ranked by money at stake, and the setup line.
import { describe, expect, it } from 'vitest';
import { coreChanges, coreNeedsYou, growRows, healthOf, mainNumber, mergeChanges, needsCounts, numbersSentence, productVerdict, rankItems, setupLine, sortNeeds, staleCaveat, statusSentence, type BriefItem } from '../src/dashboard/components/home/brief';
import type { HomeData, Kpis, SiteRow } from '../src/dashboard/components/home/types';
import type { SetupState, Step } from '../src/shared/setup-steps';
import { productRows } from '../src/dashboard/components/shell/health';

const kpis = (revenue: number, visitors = 1000, customers = 10): Kpis => ({
  visitors,
  sessions: visitors,
  bounceRate: 0.4,
  avgDuration: 30_000,
  customers,
  payments: customers,
  revenue: revenue ? { USD: revenue } : {},
  appStoreRevenue: {},
});

function site(id: string, name: string, cur: number, prev: number, extra: Partial<SiteRow> = {}): SiteRow {
  return {
    id,
    name,
    domain: `${id}.example`,
    currency: 'USD',
    hasApp: false,
    bundleId: null,
    kind: 'web',
    createdAt: 0,
    lastSeen: Date.now(),
    online: 0,
    appVisitors: 0,
    current: kpis(cur),
    previous: kpis(prev),
    topSource: null,
    series: [],
    appStore: null,
    payments: true,
    trend: { status: 'flat', revenueChange: cur - prev },
    ...extra,
  };
}

function home(sites: SiteRow[], extra: Partial<HomeData> = {}): HomeData {
  const sum = (k: 'current' | 'previous') => sites.reduce((t, s) => t + (s[k].revenue.USD ?? 0), 0);
  const v = (k: 'current' | 'previous') => sites.reduce((t, s) => t + s[k].visitors, 0);
  return {
    range: { from: 0, to: 30 * 86_400_000, granularity: 'day' },
    tz: 'UTC',
    currency: 'USD',
    period: '30d',
    minBase: 20,
    sites,
    totals: { current: { ...kpis(sum('current'), v('current')) }, previous: { ...kpis(sum('previous'), v('previous')) }, online: 0 },
    series: [],
    sources: [],
    payments: [],
    attention: [],
    actions: [],
    ...extra,
  };
}

const PREV = 'the 30 days before';

describe('the Brief headline', () => {
  it('says the revenue, its change and the product that brought most of it', () => {
    const d = home([site('a', 'ShipKit', 2_100_000, 600_000), site('b', 'Habitly', 429_100, 350_000)]);
    expect(numbersSentence(d, PREV)).toBe('Your products made $25,291, up 166%. ShipKit brought in 83% of it.');
  });

  it('names the one product, and says a down period', () => {
    expect(numbersSentence(home([site('a', 'ShipKit', 80_000, 100_000)]), PREV)).toBe('ShipKit made $800, down 20%.');
  });

  it('says the top earner in money when no product brought 40%', () => {
    const d = home([site('a', 'A', 30_000, 0), site('b', 'B', 35_000, 0), site('c', 'C', 35_000, 0)]);
    expect(numbersSentence(d, PREV)).toBe('Your products made $1,000, against nothing the 30 days before. B brought in the most, $350.');
  });

  it('says no sales against what came before', () => {
    expect(numbersSentence(home([site('a', 'A', 0, 50_000), site('b', 'B', 0, 0)]), PREV)).toBe('Your products made no sales in this period, against $500 the 30 days before.');
  });

  it('leads with visitors when no money is connected', () => {
    const d = home([site('a', 'Blog', 0, 0, { payments: false, current: kpis(0, 1200), previous: kpis(0, 1000) })]);
    expect(numbersSentence(d, PREV)).toBe('Blog had 1,200 visitors, up 20%.');
  });

  it("leads with a newsletter's subscribers when it is the only product", () => {
    const product = { type: 'newsletter' as const, headline: 'subscribers' as const, metrics: [{ key: 'subscribers' as const, label: 'Subscribers', value: 2334, previous: 2061, change_pct: 13 }] };
    const d = home([site('a', 'Indie Weekly', 0, 0, { payments: false, product })]);
    expect(numbersSentence(d, PREV)).toBe('Indie Weekly has 2,334 subscribers, up 13%.');
  });

  it('says what needs the owner, or that nothing does', () => {
    expect(statusSentence(0, 0)).toBe('Nothing needs you.');
    expect(statusSentence(1, 3)).toBe('One thing is broken and three things wait on you.');
    expect(statusSentence(0, 1)).toBe('One thing waits on you.');
    expect(statusSentence(2, 0)).toBe('Two things are broken.');
  });
});

describe('Needs you', () => {
  const NOW = Date.UTC(2026, 11, 4, 12);
  const H = 3_600_000;
  it('lists broken first and groups products whose data stopped in the same hour into one row', () => {
    const sites = [
      site('a', 'A', 0, 0, { lastSeen: NOW - 28 * H }),
      site('b', 'B', 0, 0, { lastSeen: NOW - 28 * H + 60_000 }),
      site('c', 'C', 0, 0, { lastSeen: NOW - 120 * H }),
      site('d', 'D', 0, 0, { lastSeen: NOW - H }),
    ];
    const d = home(sites, {
      attention: [
        { siteId: 'a', kind: 'quiet', text: 'A has had no visits for 28 hours. Check that the tracking script is still on the site.', link: 'settings' },
        { siteId: 'b', kind: 'quiet', text: 'B has had no visits for 28 hours. Check the script.', link: 'settings' },
        { siteId: 'c', kind: 'quiet', text: 'C has had no visits for 5 days. Check the script.', link: 'settings' },
        { siteId: 'd', kind: 'webhook_refused', text: 'Stripe refused 3 deliveries for D. Check the signing secret.', link: 'settings' },
      ],
    });
    const items = coreNeedsYou(d, null, NOW);
    expect(items.map((i) => i.title)).toEqual(['Stripe refused 3 deliveries for D', 'No data from 2 products since Dec 3, 08:00', 'No data from C since Nov 29, 12:00']);
    expect(items[1].places.map((p) => p.id)).toEqual(['a', 'b']);
    expect(items[2].evidence).toBe('5 days without data. Check the script.');
    expect(items.every((i) => i.tone === 'broken')).toBe(true);
    expect(needsCounts(items)).toEqual({ broken: 3, waiting: 0 });
    expect(staleCaveat(d, null, NOW)).toBe('Data is 28 hours old for 2 products and 5 days old for C.');
  });

  it('sorts broken, then money at risk, then what waits', () => {
    const row = (id: string, tone: BriefItem['tone'], stake = 0): BriefItem => ({ id, kind: 'x', tone, places: [], title: id, evidence: '', href: '/', stake });
    expect(sortNeeds([row('reply', 'waits'), row('card', 'money', 4900), row('refund', 'money', 9900), row('tracker', 'broken')]).map((i) => i.id)).toEqual(['tracker', 'refund', 'card', 'reply']);
  });

  it('says nothing about late data while every product is fresh', () => {
    expect(staleCaveat(home([site('a', 'A', 0, 0, { lastSeen: NOW - H })]), null, NOW)).toBeNull();
  });
});

describe('the Products panel', () => {
  const NOW = Date.UTC(2026, 11, 4, 12);
  it('gives each product a one-line verdict', () => {
    const ship = site('a', 'ShipKit', 589_800, 409_900, { lastSeen: NOW });
    const d = home([ship]);
    const n = mainNumber(ship, 'USD');
    expect(productVerdict(ship, n, healthOf(ship, d, null, NOW))).toEqual({ text: '+$1,799, up 44%', tone: 'up' });
    const blog = site('b', 'Blog', 0, 0, { payments: false, lastSeen: NOW, current: kpis(0, 880), previous: kpis(0, 1000) });
    expect(productVerdict(blog, mainNumber(blog, 'USD'), healthOf(blog, home([blog]), null, NOW))).toEqual({ text: 'Down 12%', tone: 'down' });
  });
});

describe('What changed', () => {
  it('ranks by money at stake and lists a big revenue move', () => {
    const d = home([site('a', 'ShipKit', 2_100_000, 600_000), site('b', 'Habitly', 100_000, 98_000)], {
      actions: [{ site_id: 'b', kind: 'seo_striking', title: 'Push 3 pages to page one. They sit at 11 to 14.', value: 3_000_000, currency: 'USD', value_basis: 'Clicks at position 5', clicks: 400, link: '/site/b/seo' }],
    });
    const items = coreChanges(d, PREV);
    expect(items.map((i) => i.kind)).toEqual(['seo_striking', 'revenue_move']);
    expect(items[1].title).toBe('ShipKit made $15,000 more');
    expect(items[1].worth).toBe('+$15,000');
    // Habitly moved 2%: not listed.
    expect(items.some((i) => i.title.startsWith('Habitly'))).toBe(false);
  });

  it('keeps Pro rows in the same ranking', () => {
    const row = (id: string, stake: number): BriefItem => ({ id, kind: 'x', tone: 'down', places: [], title: id, evidence: '', href: '/', stake });
    expect(rankItems([row('small', 10), row('big', 500), row('none', 0)]).map((i) => i.id)).toEqual(['big', 'small', 'none']);
  });

  it("drops core's change count when Pro sends its own", () => {
    const row = (id: string, kind: string): BriefItem => ({ id, kind, tone: 'agent', places: [], title: id, evidence: '', href: '/', stake: 0 });
    const core = [row('changes:7d', 'changes'), row('verdict:1', 'verdict')];
    expect(mergeChanges(core, [row('plan-changes:30d', 'changes')]).map((i) => i.id)).toEqual(['verdict:1', 'plan-changes:30d']);
    expect(mergeChanges(core, [row('errors:a', 'errors')]).map((i) => i.id)).toEqual(['changes:7d', 'verdict:1', 'errors:a']);
  });
});

describe('setup line and Grow', () => {
  const step = (id: string, extra: Partial<Step>): Step => ({
    id,
    group: 'revenue',
    site: null,
    title: id,
    outcome: '',
    status: 'todo',
    who: 'agent',
    required: true,
    evidence: null,
    next: null,
    prompt: null,
    skill: null,
    url: null,
    command: null,
    cost: null,
    ...extra,
  });
  const state = (steps: Step[]) => ({ steps }) as unknown as SetupState;

  it('counts the required steps left and the ones the agent does alone', () => {
    expect(setupLine(state([step('a', {}), step('b', { who: 'browser' }), step('c', { status: 'done' })]))).toEqual({ left: 2, agent: 1 });
    expect(setupLine(state([step('c', { status: 'done' })]))).toBeNull();
  });

  it('lists each growth feature once across products, open ones before Pro ones', () => {
    const rows = growRows(
      state([
        step('google:a', { group: 'growth', required: false, status: 'locked', title: 'Connect Google Search Console', site: { id: 'a', name: 'A' } }),
        step('google:b', { group: 'growth', required: false, status: 'locked', title: 'Connect Google Search Console', site: { id: 'b', name: 'B' } }),
        step('email', { group: 'deploy', required: false, status: 'todo', title: 'Send alerts by email', url: '/site/a/settings#alerts' }),
      ]),
    );
    expect(rows.map((r) => [r.title, r.products, r.locked])).toEqual([
      ['Send alerts by email', 0, false],
      ['Connect Google Search Console', 2, true],
    ]);
  });
});

describe('the Brief and the sidebar share one health rule', () => {
  const NOW = Date.UTC(2026, 11, 4, 12);
  const H = 3_600_000;
  it('shows a product whose data stopped red in both, with the same freshness words, and a falling one amber', () => {
    const silent = site('n', 'Indie Notes', 0, 0, { lastSeen: NOW - 120 * H, createdAt: NOW - 400 * H, payments: false });
    const falling = site('f', 'Falling', 0, 0, { lastSeen: NOW - H, createdAt: NOW - 400 * H, payments: false, trend: { status: 'declining', revenueChange: 0 } });
    const d = home([silent, falling]);
    expect(healthOf(silent, d, null, NOW)).toMatchObject({ performance: 'broken', text: 'No data since Nov 29, 12:00', freshness: 'No data since Nov 29, 12:00' });
    expect(healthOf(falling, d, null, NOW)).toMatchObject({ performance: 'falling', freshness: null });
    const list = [silent, falling].map((s) => ({ id: s.id, name: s.name, domain: s.domain, app_bundle_id: null, created_at: s.createdAt, last_session_at: s.lastSeen }));
    const rows = productRows(list, d, NOW);
    expect(rows[0]).toMatchObject({ id: 'n', performance: 'broken', freshness: 'No data since Nov 29, 12:00' });
    expect(rows[1]).toMatchObject({ id: 'f', performance: 'falling' });
  });

  it('says no comparison for all time', () => {
    expect(numbersSentence(home([site('a', 'ShipKit', 80_000, 0)]), '')).toBe('ShipKit made $800.');
  });
});
