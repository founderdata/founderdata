// The redesign's shell: the sidebar's product rows (health dot and number) and the one period in the URL.
import { describe, expect, it } from 'vitest';
import { freshnessText, lateAfterHours, productHealth, productRows, type HomeLike, type SiteListRow } from '../src/dashboard/components/shell/health';
import { periodPatch, periodQuery, readPeriod, withPeriod } from '../src/dashboard/components/shell/period';
import { monogram } from '../src/dashboard/components/shell/Sidebar';
import { splitPartial } from '../src/dashboard/components/ui/chart';
import { fmtMoney, fmtNumber } from '../src/dashboard/lib/format';
import { isRail, needsBadge } from '../src/dashboard/components/shell/state';

const NOW = Date.UTC(2026, 11, 4, 12);
const H = 3_600_000;
const site = (id: string, name: string, extra: Partial<SiteListRow> = {}): SiteListRow => ({ id, name, domain: `${id}.example`, app_bundle_id: null, created_at: NOW - 90 * 24 * H, visitors24h: 12, last_session_at: NOW - H, ...extra });

describe('sidebar product rows', () => {
  it('falls back to the last 24 hours of visitors without the Brief, largest first', () => {
    const rows = productRows([site('b', 'beta', { visitors24h: 3 }), site('a', 'Alpha')], null, NOW);
    expect(rows.map((r) => r.name)).toEqual(['Alpha', 'beta']);
    expect(rows[0]).toMatchObject({ performance: 'steady', value: '12', valueText: 'Visitors, last 24 hours', freshness: null });
  });

  it('turns a product red once its data is late, with one wording, and puts it first', () => {
    const rows = productRows(
      [
        site('f', 'Fresh', { last_session_at: NOW - H }),
        site('q', 'Late', { last_session_at: NOW - 30 * H }),
        site('s', 'Silent', { last_session_at: NOW - 5 * 24 * H }),
        site('c', 'Capped', { capped_at: NOW - H }),
        site('n', 'New', { last_session_at: null, created_at: NOW - H }),
      ],
      null,
      NOW,
    );
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.q).toMatchObject({ performance: 'broken', freshness: freshnessText(NOW - 30 * H) });
    expect(by.s.performance).toBe('broken');
    expect(by.c).toMatchObject({ performance: 'broken', performanceText: "Reached today's write cap", freshness: null });
    expect(by.n.performance).toBe('unknown');
    expect(rows.slice(0, 3).map((r) => r.id).sort()).toEqual(['c', 'q', 's']);
  });

  it("measures late against the product's normal gap: 12 hours for a busy product, 72 at most", () => {
    expect(lateAfterHours(1000)).toBe(12);
    expect(lateAfterHours(4)).toBe(48);
    expect(lateAfterHours(1)).toBe(72);
    expect(lateAfterHours(undefined)).toBe(24);
    expect(freshnessText(Date.UTC(2026, 11, 3, 14), 'UTC')).toBe('No data since Dec 3, 14:00');
    expect(freshnessText(null)).toBe('No data yet');
  });

  it('turns a product red for a failing setup step the tab has read', () => {
    const [row] = productRows([site('a', 'A')], null, NOW, { steps: [{ site: { id: 'a' }, status: 'broken', title: 'Stripe' }] });
    expect(row).toMatchObject({ performance: 'broken', performanceText: 'Stripe is failing' });
  });

  it('is one rule: falling is amber, growing green, an event product without numbers hollow', () => {
    const base = { type: 'website', createdAt: NOW - 90 * 24 * H, lastSeen: NOW - H, broken: null };
    expect(productHealth({ ...base, trend: 'declining' }, NOW).performance).toBe('falling');
    expect(productHealth({ ...base, trend: 'growing' }, NOW).performance).toBe('growing');
    expect(productHealth({ ...base, trend: 'flat' }, NOW).performance).toBe('steady');
    expect(productHealth({ ...base, type: 'newsletter', lastSeen: null }, NOW).performance).toBe('unknown');
    expect(productHealth({ ...base, lastSeen: null, createdAt: NOW - 48 * H }, NOW)).toMatchObject({ performance: 'unknown', freshness: 'No data yet' });
  });

  it("shows the period's revenue from the Brief's answer, and the Brief's own verdicts", () => {
    const home: HomeLike = {
      period: '7d',
      sites: [
        { id: 'a', currency: 'USD', payments: true, lastSeen: NOW - H, current: { visitors: 300, revenue: { USD: 421_600 } }, trend: { status: 'growing' } },
        { id: 'b', currency: 'USD', payments: false, lastSeen: NOW - H, current: { visitors: 890, revenue: {} }, trend: { status: 'declining' } },
      ],
      attention: [{ siteId: 'a', kind: 'payments_stopped' }],
    };
    const [a, b] = productRows([site('a', 'A'), site('b', 'B')], home, NOW);
    expect(a).toMatchObject({ value: '$4,216', valueText: 'Revenue, last 7 days', performance: 'broken' });
    expect(b).toMatchObject({ value: '890', valueText: 'Visitors, last 7 days', performance: 'falling' });
  });
});

describe('the Needs you badge', () => {
  it('counts every Needs you item and says so; broken adds a red dot', () => {
    expect(needsBadge(null)).toBeNull();
    expect(needsBadge({ broken: 0, waiting: 0 })).toBeNull();
    expect(needsBadge({ broken: 0, waiting: 2 })).toEqual({ count: 2, broken: false, label: 'Needs you: 2 things wait on you' });
    expect(needsBadge({ broken: 1, waiting: 2 })).toMatchObject({ count: 3, broken: true, label: 'Needs you: 3 things wait on you, 1 of them broken' });
    expect(needsBadge({ broken: 1, waiting: 0 })?.label).toBe('Needs you: 1 thing waits on you, and it is broken');
    expect(needsBadge({ broken: 2, waiting: 0 })?.label).toBe('Needs you: 2 things wait on you, all broken');
  });
});

describe('the one period', () => {
  it('reads ?period=, a custom range, or 30 days', () => {
    expect(readPeriod('?period=7d')).toBe('7d');
    expect(readPeriod('?from=2026-01-01&to=2026-01-31')).toBe('custom');
    expect(readPeriod('')).toBe('30d');
  });
  it('keeps the URL clean for 30 days and drops a custom range for a preset', () => {
    expect(periodPatch('30d')).toEqual({ period: null, from: null, to: null, granularity: null });
    expect(periodPatch('90d').period).toBe('90d');
  });
  it("sends a custom range to the Brief's request, and 30 days for a broken one", () => {
    expect(periodQuery('custom', '?from=2026-03-03&to=2026-03-09')).toBe('period=custom&from=2026-03-03&to=2026-03-09');
    expect(periodQuery('custom', '?from=2026-03-09&to=2026-03-03')).toBe('period=30d');
    expect(periodQuery('yesterday')).toBe('period=yesterday');
  });
  it('draws the rail under 1280 px unless the person chose otherwise', () => {
    expect(isRail(null, false)).toBe(true);
    expect(isRail(null, true)).toBe(false);
    expect(isRail('full', false)).toBe(false);
    expect(isRail('rail', true)).toBe(true);
  });
});

describe('the redesign fix round helpers', () => {
  it('carries the period, and only the period, into in-app links', () => {
    expect(withPeriod('/site/a', '?period=7d&filters=x')).toBe('/site/a?period=7d');
    expect(withPeriod('/site/a/settings#install', '?period=7d')).toBe('/site/a/settings?period=7d#install');
    expect(withPeriod('/site/a?period=30d', '?period=7d')).toBe('/site/a?period=30d');
    expect(withPeriod('/site/a', '?from=2026-11-01&to=2026-11-07')).toBe('/site/a?from=2026-11-01&to=2026-11-07');
    expect(withPeriod('/', '')).toBe('/');
  });

  it('gives each product two letters for the rail', () => {
    expect(['Indie Notes', 'Indie Weekly', 'ShipKit', 'Habitly'].map(monogram)).toEqual(['IN', 'IW', 'SK', 'HA']);
  });

  it('shows full numbers under 100,000 and one case for K', () => {
    expect(fmtNumber(13_512)).toBe('13,512');
    expect(fmtNumber(128_400)).toBe('128.4K');
    expect(fmtMoney(2_107_500, 'USD', 2, true)).toBe('$21,075');
    expect(fmtMoney(12_840_000, 'USD', 2, true)).toBe('$128.4K');
  });

  it('draws a running last bucket apart', () => {
    const rows = splitPartial([{ v: 1 }, { v: 2 }, { v: 0 }], ['v'], true);
    expect(rows.map((r) => [r.vFull, r.vSoFar, r.soFar ?? false])).toEqual([
      [1, null, false],
      [2, 2, false],
      [null, 0, true],
    ]);
  });
});
