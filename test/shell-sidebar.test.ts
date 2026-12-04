// The redesign's shell: the sidebar's product rows (health dot and number) and the one period in the URL.
import { describe, expect, it } from 'vitest';
import { briefCount, productRows, type HomeLike, type SiteListRow } from '../src/dashboard/components/shell/health';
import { periodPatch, readPeriod } from '../src/dashboard/components/shell/period';
import { isRail } from '../src/dashboard/components/shell/state';

const NOW = Date.UTC(2026, 11, 4, 12);
const H = 3_600_000;
const site = (id: string, name: string, extra: Partial<SiteListRow> = {}): SiteListRow => ({ id, name, domain: `${id}.example`, app_bundle_id: null, created_at: NOW - 90 * 24 * H, visitors24h: 12, last_session_at: NOW - H, ...extra });

describe('sidebar product rows', () => {
  it('sorts A to Z and falls back to the last 24 hours of visitors without the Brief', () => {
    const rows = productRows([site('b', 'beta'), site('a', 'Alpha')], null, NOW);
    expect(rows.map((r) => r.name)).toEqual(['Alpha', 'beta']);
    expect(rows[0]).toMatchObject({ health: 'good', value: '12', valueText: 'Visitors, last 24 hours' });
  });

  it('marks a product quiet after a day without data and broken after two, or when an integration stopped', () => {
    const rows = productRows(
      [site('q', 'Quiet', { last_session_at: NOW - 30 * H }), site('s', 'Silent', { last_session_at: NOW - 72 * H }), site('c', 'Capped', { capped_at: NOW - H }), site('n', 'New', { last_session_at: null, created_at: NOW - H })],
      null,
      NOW,
    );
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.q).toMatchObject({ health: 'quiet', healthText: 'Quiet for 30 hours' });
    expect(by.s).toMatchObject({ health: 'broken', healthText: 'No data for 3 days' });
    expect(by.c.health).toBe('broken');
    expect(by.n.health).toBe('unknown');
    expect(briefCount(rows)).toEqual({ count: 3, broken: true });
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
    expect(a).toMatchObject({ value: '$4,216', valueText: 'Revenue, last 7 days', health: 'broken' });
    expect(b).toMatchObject({ value: '890', valueText: 'Visitors, last 7 days', health: 'quiet' });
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
  it('draws the rail under 1280 px unless the person chose otherwise', () => {
    expect(isRail(null, false)).toBe(true);
    expect(isRail(null, true)).toBe(false);
    expect(isRail('full', false)).toBe(false);
    expect(isRail('rail', true)).toBe(true);
  });
});
