// Settings' status chips (src/dashboard/components/setup/status.tsx, Overview.tsx): a quiet site is not waiting for its
// first visit, and Payments is not "Needs setup" while revenue arrives (UX round 1, M5, J4, J17).
import { describe, expect, it } from 'vitest';
import { paymentsTile } from '../src/dashboard/components/setup/Overview';
import { quietSince, statusFor, type SetupData } from '../src/dashboard/components/setup/status';
import type { Site } from '../src/dashboard/lib/api';

const NOV_17 = Date.UTC(2026, 10, 17, 12);
const site = (extra: Partial<Site> = {}) => ({ id: 'demo0003', name: 'Indie Notes', domain: 'indienotes.example.com', timezone: 'UTC', currency: 'USD', app_bundle_id: null, ...extra }) as Site;
const data = (row: Partial<NonNullable<SetupData['row']>>, extra: Partial<SetupData> = {}): SetupData => ({
  row: { ...site(), ...row } as SetupData['row'],
  google: null, keys: null, devices: null, rules: null, team: null, shares: null, asa: null, x: null, meta: null, ...extra,
});

describe('tracker and SDK chips', () => {
  it("says No data since <time> for a site that had visits, in the shell's words, and keeps Needs setup for one that never had any", () => {
    const quiet = statusFor('tracker', site(), data({ visitors24h: 0, last_session_at: NOV_17 }))!;
    expect(quiet).toMatchObject({ tone: 'warn', label: 'Late' });
    expect(quiet.detail).toMatch(/^No data since Nov 17, \d\d:\d\d$/);
    const sdk = statusFor('ios-sdk', site({ app_bundle_id: 'app.example' }), data({ visitors24h: 0, last_session_at: NOV_17 }))!;
    expect(sdk.label).toBe('Late');
    expect(statusFor('tracker', site(), data({ visitors24h: 0, last_session_at: null }))).toMatchObject({ label: 'Needs setup', detail: 'No visit yet' });
    expect(statusFor('ios-sdk', site(), data({ visitors24h: 0, last_session_at: null }))).toMatchObject({ label: 'Needs setup', detail: 'No app session yet' });
    expect(statusFor('tracker', site(), data({ visitors24h: 12, last_session_at: NOV_17 }))!.label).toBe('Receiving data');
  });

  it('reads the day in the site timezone', () => {
    const late = Date.UTC(2026, 10, 17, 23, 30);
    expect(quietSince(late, 'UTC')).toBe('Quiet since Nov 17');
    expect(quietSince(late, 'Pacific/Auckland')).toBe('Quiet since Nov 18');
    expect(quietSince(late, 'not/a-zone')).toMatch(/^Quiet since /);
  });
});

describe('Apple Search Ads and Meta chips', () => {
  const app = site({ app_bundle_id: 'app.example' });
  it('says where the numbers came from when data is stored without credentials (UX round 3, J1)', () => {
    expect(statusFor('apple-search-ads', app, data({}, { asa: { configured: false, hasData: true, importedAt: null, lastDay: '2026-11-22', error: null } }))).toMatchObject({
      label: 'Imported, not syncing',
      detail: 'Numbers through Nov 22. Needs your Apple Search Ads keys to import more',
    });
    expect(statusFor('apple-search-ads', app, data({}, { asa: { configured: false, hasData: false, importedAt: null, lastDay: null, error: null } }))).toMatchObject({ label: 'Not connected' });
    expect(statusFor('apple-search-ads', app, data({}, { asa: { configured: true, hasData: true, importedAt: Date.now(), lastDay: '2026-11-22', error: null } }))!.label).toBe('Connected');
  });

  it('does the same for a Meta ad account that imported before its token went away', () => {
    const meta = (account: { imported_at: number | null; last_day: string | null } | null) => ({ configured: false, settings: { adAccountId: 'act_1', capiLastError: null }, account });
    expect(statusFor('meta-ads', site(), data({}, { meta: meta({ imported_at: NOV_17, last_day: '2026-11-16' }) }))).toMatchObject({ label: 'Imported, not syncing', detail: 'Numbers through Nov 16. Needs your Meta login to import more' });
    expect(statusFor('meta-ads', site(), data({}, { meta: meta(null) }))).toMatchObject({ label: 'Not connected' });
  });
});

describe('Payments tile', () => {
  it('is Connected while App Store purchases arrive without a provider card', () => {
    const app = site({ app_bundle_id: 'app.example', last_payments: { app_store: Date.now() - 86_400_000 } });
    expect(paymentsTile(app, data({})).status).toMatchObject({ tone: 'ok', label: 'Connected', detail: 'App Store purchases' });
    expect(paymentsTile(site(), data({})).status).toMatchObject({ tone: 'warn', label: 'Needs setup', detail: 'No provider connected' });
  });
});

describe('Search Console pushed by script', () => {
  const google = (extra: Partial<NonNullable<SetupData['google']>> = {}) => ({ configured: false, connected: false, error: null, sites: [], ...extra });
  it('counts a pushed snapshot as connected and names its source', () => {
    const at = Date.now() - 2 * 3_600_000;
    expect(statusFor('google', site(), data({}, { google: google(), seo: { gscPushedAt: at } }))).toMatchObject({ tone: 'ok', label: 'Connected', detail: 'Last updated 2 hours ago' });
    expect(statusFor('google', site(), data({}, { google: google({ configured: true }), seo: { gscPushedAt: at } }))).toMatchObject({ label: 'Connected' });
  });
  it('says what is missing in words, never a secret name', () => {
    expect(statusFor('google', site(), data({}, { google: google(), seo: { gscPushedAt: null } }))).toMatchObject({ label: 'Not connected', detail: 'Needs your Google sign-in' });
  });
});

describe('one setup score per product', async () => {
  const { scoreOfSteps } = await import('../src/dashboard/components/setup/Overview');
  const step = (status: string, required: boolean, who = 'you') => ({ id: `s${Math.random()}`, status, required, who }) as never;
  it('splits steps into working, waits on you and optional, leaving Pro steps out', () => {
    const score = scoreOfSteps([step('done', true), step('done', false), step('todo', true, 'agent'), step('waiting', true), step('broken', false), step('off', false), step('todo', false), step('locked', false)]);
    expect(score).toEqual({ working: 2, waiting: 3, optional: 2, agentCan: 1 });
  });
});
