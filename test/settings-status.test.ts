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
  it('says Quiet since <day> for a site that had visits, and keeps Needs setup for one that never had any', () => {
    const quiet = statusFor('tracker', site(), data({ visitors24h: 0, last_session_at: NOV_17 }))!;
    expect(quiet).toMatchObject({ tone: 'warn', label: 'Quiet', detail: 'Quiet since Nov 17' });
    const sdk = statusFor('ios-sdk', site({ app_bundle_id: 'app.example' }), data({ visitors24h: 0, last_session_at: NOV_17 }))!;
    expect(sdk.label).toBe('Quiet');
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

describe('Payments tile', () => {
  it('is Connected while App Store purchases arrive without a provider card', () => {
    const app = site({ app_bundle_id: 'app.example', last_payments: { app_store: Date.now() - 86_400_000 } });
    expect(paymentsTile(app, data({})).status).toMatchObject({ tone: 'ok', label: 'Connected', detail: 'App Store purchases' });
    expect(paymentsTile(site(), data({})).status).toMatchObject({ tone: 'warn', label: 'Needs setup', detail: 'No provider connected' });
  });
});
