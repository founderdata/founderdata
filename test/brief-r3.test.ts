// Round 3 of the redesign, core side: reach on the first screen (decision 3: the headline's reach sentence, the reach
// row's grid with no tile alone on a row, the phone order), the badge in ink with a red dot only for broken (decision 5)
// and the sidebar counts that say what they count (decision 6).
import fs from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { numbersSentence, reachSentence } from '../src/dashboard/components/home/brief';
import { ReachStrip, reachGrid, type ReachCell } from '../src/dashboard/components/home/ReachStrip';
import { CountBadge } from '../src/dashboard/components/ui/CountBadge';
import type { HomeData, Kpis, SiteRow } from '../src/dashboard/components/home/types';
import type { GrowthSite } from '../src/shared/growth';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

const kpis = (revenue: number): Kpis => ({ visitors: 1000, sessions: 1000, bounceRate: 0.4, avgDuration: 30_000, customers: 10, payments: 10, revenue: revenue ? { USD: revenue } : {}, appStoreRevenue: {} });
const site = (id: string, name: string, cur: number, prev: number): SiteRow =>
  ({ id, name, domain: `${id}.example`, currency: 'USD', hasApp: false, bundleId: null, kind: 'web', createdAt: 0, lastSeen: Date.now(), online: 0, appVisitors: 0, current: kpis(cur), previous: kpis(prev), topSource: null, series: [], appStore: null, payments: true, trend: { status: 'flat', revenueChange: cur - prev } }) as SiteRow;
const home = (sites: SiteRow[]): HomeData =>
  ({
    range: { from: 0, to: 30 * 86_400_000, granularity: 'day' },
    tz: 'UTC',
    currency: 'USD',
    period: '30d',
    minBase: 20,
    sites,
    totals: { current: kpis(sites.reduce((t, s) => t + (s.current.revenue.USD ?? 0), 0)), previous: kpis(sites.reduce((t, s) => t + (s.previous.revenue.USD ?? 0), 0)), online: 0 },
    series: [],
    sources: [],
    payments: [],
    attention: [],
    actions: [],
  }) as HomeData;

const search = (clicks: number, prev: number | null) => ({ from: '2026-11-04', to: '2026-12-03', days: 30, clicks, impressions: clicks * 30, position: 8.8, previous: prev === null ? null : { from: '2026-10-05', to: '2026-11-03', clicks: prev, impressions: prev * 30, position: 9.2 }, stale: false });
const ai = (checks: number, mentioned: number) => ({ from: '2026-11-05', to: '2026-12-04', days: 30, checks, mentioned, cited: 0, mention_rate: mentioned / checks, citation_rate: 0, previous: null, counted_at: '2026-12-05T08:55:00Z' });
const g = (id: string, extra: Partial<GrowthSite> = {}): GrowthSite => ({ id, spend: null, search: null, ai: null, ...extra });

describe('the reach sentence', () => {
  it('says Google clicks and AI answers with their basis, two parts at most', () => {
    const sites = [g('a', { search: search(835, 690), ai_panel: { date: '2026-12-01', measured: 19, mentioned: 9 }, backlinks: { linking_sites: 214, linking_sites_previous: 205, checked_at: '2026-12-04', previous_checked_at: '2026-11-06' } })];
    expect(reachSentence({ sites: [...sites, g('b')] })).toBe('Google sent 21% more clicks, and 9 of 19 AI answers on Dec 1 named you.');
  });

  it('counts runner checks as a rate of checks, and falls back to App Store and links', () => {
    expect(reachSentence({ sites: [g('a', { ai: ai(84, 30) }), g('b')] })).toBe('AI answers named you in 36% of 84 checks.');
    expect(reachSentence({ sites: [g('a', { aso: { top10: 10, top10_previous: 9, checks: 24, checks_previous: 24, checked_at: '2026-12-04', previous_checked_at: '2026-11-27' } }), g('b', { backlinks: { linking_sites: 1, linking_sites_previous: null, checked_at: '2026-12-04', previous_checked_at: null } })] })).toBe(
      '10 App Store keywords rank in the top 10, and 1 site links to you.',
    );
    expect(reachSentence({ sites: [g('a', { search: search(40, 50) })] })).toBe('Google sent 20% fewer clicks.');
    expect(reachSentence({ sites: [g('a', { search: search(40, null) })] })).toBe('Google sent 40 clicks.');
  });

  it("states the newest AI check when Pro sends it, the reach row's number", () => {
    const check = (day: string, answers: number, named: number) => ({ day, answers, named, source: 'checks' as const, previous: null });
    // The newest check wins over the runner's window and the panel.
    expect(reachSentence({ sites: [g('a', { search: search(835, 690), ai: ai(84, 30), ai_check: check('2026-12-04', 28, 13) }), g('b')] })).toBe('Google sent 21% more clicks, and 46% of 28 AI answers on Dec 4 named you.');
    expect(reachSentence({ sites: [g('a', { ai_check: check('2026-12-04', 28, 13) }), g('b', { ai_check: check('2026-12-03', 12, 1) })] })).toBe("35% of 40 AI answers in each product's newest check named you.");
    expect(reachSentence({ sites: [g('a', { ai_check: check('2026-12-04', 40, 1) })] })).toBe('2.5% of 40 AI answers on Dec 4 named it.');
  });

  it('is null without reach numbers', () => {
    expect(reachSentence(null)).toBeNull();
    expect(reachSentence({ sites: [g('a'), g('b', { search: search(0, null) })] })).toBeNull();
  });

  it('takes the second place in the headline, after the money', () => {
    const d = home([site('a', 'ShipKit', 2_100_000, 600_000), site('b', 'Habitly', 429_100, 350_000)]);
    expect(numbersSentence(d, 'the 30 days before', 'Google sent 21% more clicks.')).toBe('Your products made $25,291, up 166%. Google sent 21% more clicks.');
    expect(numbersSentence(d, 'the 30 days before', null)).toBe('Your products made $25,291, up 166%. ShipKit brought in 83% of it.');
  });
});

describe('the reach row', () => {
  const cell = (id: string): ReachCell => ({ id, label: id, value: '1', change: '+1 in 28 days', tone: 'good', href: `/site/a/${id}` });

  it('never leaves one tile alone on a row', () => {
    // Five: three over two from sm, one row from xl; on a phone the fifth spans both columns.
    const five = reachGrid(5);
    expect(five.list).toContain('sm:grid-cols-6');
    expect(five.list).toContain('xl:grid-cols-5');
    expect([0, 1, 2].map(five.cell).every((c) => c.includes('sm:col-span-2'))).toBe(true);
    expect([3, 4].map(five.cell).every((c) => c.includes('sm:col-span-3'))).toBe(true);
    expect(five.cell(4)).toContain('max-sm:col-span-2');
    expect(reachGrid(4).list).toContain('sm:grid-cols-2');
    expect(reachGrid(4).cell(3)).not.toContain('col-span-2');
    expect(reachGrid(6).list).toContain('xl:grid-cols-6');
    expect(reachGrid(6).list).toContain('sm:grid-cols-3');
    expect(reachGrid(3).cell(2)).toContain('max-sm:col-span-2');
  });

  it('links each number to its page with the period, and draws nothing without cells', () => {
    const html = renderToStaticMarkup(h(ReachStrip, { cells: [cell('seo'), cell('ai')] }));
    expect(html).toContain('aria-label="Reach"');
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html).toContain('href="/site/a/seo');
    expect(renderToStaticMarkup(h(ReachStrip, { cells: [] }))).toBe('');
  });

  it('comes right after Last night on a phone and right under the vitals on a wide screen', () => {
    const src = read('src/dashboard/pages/Home.tsx');
    const order = (marker: string) => Number(new RegExp(`order-(\\d)[^"]*"[^>]*>\\s*(?:<div[^>]*>\\s*)?${marker}`).exec(src)?.[1]);
    expect(order('<LastNight')).toBe(1);
    expect(order('<ProSlot name="briefReach"')).toBe(2);
    expect(order('<Vitals')).toBe(4);
    expect(src).toContain('onSentence={setSlotReach}');
  });
});

describe('count badges', () => {
  it('stay ink, with a red dot when something is broken, and say what they count in a tooltip', () => {
    const plain = renderToStaticMarkup(h(CountBadge, { count: 8, label: '8 unread threads' }));
    expect(plain).toContain('title="8 unread threads"');
    expect(plain).not.toContain('bg-red');
    const broken = renderToStaticMarkup(h(CountBadge, { count: 11, broken: true, label: 'Needs you: 11 things wait on you, 2 of them broken' }));
    expect(broken).toContain('bg-ink/[0.08]');
    expect(broken.match(/bg-red-600/g)).toHaveLength(1);
    expect(broken).toMatch(/<span class="absolute[^"]*bg-red-600[^"]*" aria-hidden="true">/);
  });
});
