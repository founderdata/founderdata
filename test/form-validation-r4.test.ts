// Forms that say what is wrong next to the field (UX round 4: jonas 2, 9, 10).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sumsNote } from '../src/dashboard/components/Panel';
import { buildLink, campaignSlug, inviteError } from '../src/dashboard/components/setup/Sections';
import { rememberSite, startSite } from '../src/dashboard/lib/lastSite';
import { COMMON_CURRENCIES, currencyChoices, currencyLabel } from '../src/shared/currency';
import { isCurrencyCode } from '../src/worker/payments';
import { startWorker, type TestWorker } from './helpers/worker';

describe('link builder', () => {
  it('builds a tagged link, and answers an address it cannot read with nothing to show', () => {
    expect(buildLink('https://acme.example/', 'x', 'social', campaignSlug('Launch Week'))).toBe('https://acme.example/?utm_source=x&utm_medium=social&utm_campaign=launch-week');
    expect(buildLink('https://acme.example/', 'x', 'social', '')).toBe('https://acme.example/?utm_source=x&utm_medium=social');
    expect(buildLink('not a url', 'x', 'social', '')).toBe('');
    expect(buildLink('ftp://acme.example/', 'x', 'social', '')).toBe('');
    expect(buildLink('javascript:alert(1)', 'x', 'social', '')).toBe('');
  });
});

describe('team invite', () => {
  it('applies the Worker rules before the request (name up to 60 characters without an @, a plausible email)', () => {
    expect(inviteError('Sam', '')).toBeNull();
    expect(inviteError('Sam', 'sam@acme.example')).toBeNull();
    expect(inviteError('  ', '')).toBe('Enter a name.');
    expect(inviteError('x'.repeat(61), '')).toBe('Use a name of up to 60 characters.');
    expect(inviteError('x'.repeat(60), '')).toBeNull();
    expect(inviteError('sam@acme.example', '')).toMatch(/cannot contain an @/);
    expect(inviteError('Sam', 'sam@acme')).toBe('That email address does not look right.');
  });
});

describe('currency', () => {
  it('lists the common codes first and keeps a stored code outside the list', () => {
    const list = currencyChoices();
    expect(list.slice(0, COMMON_CURRENCIES.length)).toEqual(COMMON_CURRENCIES);
    expect(list.length).toBeGreaterThan(100);
    expect(list).toContain('CHF');
    expect(list).not.toContain('ZZZ');
    expect(currencyChoices('ZZZ')[0]).toBe('ZZZ');
    expect(currencyChoices('eur')).not.toContain('eur');
    expect(currencyLabel('USD')).toBe('USD, US Dollar');
    expect(currencyLabel('ZZZ')).toBe('ZZZ');
  });

  it('every listed currency is one the Worker accepts', () => {
    for (const c of currencyChoices()) expect(isCurrencyCode(c), c).toBe(true);
  });
});

describe('site currency over the API', () => {
  let w: TestWorker;
  beforeAll(async () => {
    w = await startWorker();
  });
  afterAll(() => w?.dispose());

  it('refuses a made-up code when a site is added or edited, and keeps the one it has', async () => {
    const bad = await w.admin('/api/sites', { method: 'POST', json: { domain: 'zzz-cur.example.com', currency: 'ZZZ' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('Currency ZZZ is not an ISO 4217 code, such as USD or EUR');
    expect((await w.admin('/api/sites', { method: 'POST', json: { domain: 'toolong-cur.example.com', currency: 'USDX' } })).status).toBe(400);

    const site = (await w.admin('/api/sites', { method: 'POST', json: { domain: 'chf-cur.example.com', currency: 'chf' } })).body;
    expect(site.currency).toBe('CHF');
    const noCur = (await w.admin('/api/sites', { method: 'POST', json: { domain: 'default-cur.example.com' } })).body;
    expect(noCur.currency).toBe('USD');

    for (const currency of ['ZZZ', 'Dollars', '', '$', 5, null]) {
      const r = await w.admin(`/api/sites/${site.id}`, { method: 'PATCH', json: { currency } });
      // null leaves the field alone, as for every other field; the rest are refused.
      expect(r.status, JSON.stringify(currency)).toBe(currency === null ? 200 : 400);
    }
    const ok = await w.admin(`/api/sites/${site.id}`, { method: 'PATCH', json: { currency: 'eur', name: 'Renamed' } });
    expect(ok.status).toBe(200);
    expect(ok.body.currency).toBe('EUR');
    // A save that sends the stored currency again changes nothing else about it.
    expect((await w.admin(`/api/sites/${site.id}`, { method: 'PATCH', json: { currency: 'EUR', name: 'Again' } })).status).toBe(200);
  });
});

describe('the site a picker starts on', () => {
  const sites = [{ id: 'a', app: true }, { id: 'b', app: false }, { id: 'c', app: false }];
  it('is the site opened last when it fits, else the first that fits', () => {
    const store = new Map<string, string>();
    (globalThis as any).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(startSite(sites)).toBe('a');
    rememberSite('c');
    expect(startSite(sites)).toBe('c');
    // The last site is an app, the rule needs a website: the first website.
    rememberSite('a');
    expect(startSite(sites, (s) => !s.app)).toBe('b');
    // A site that is gone falls back.
    rememberSite('gone');
    expect(startSite(sites)).toBe('a');
    expect(startSite([])).toBe('');
    delete (globalThis as any).sessionStorage;
  });
});

describe('breakdown rows against the totals', () => {
  const rows = [
    { label: 'Organic Social', visitors: 2430, revenue: 1, customers: 47 },
    { label: 'Direct', visitors: 1257, revenue: 1, customers: 34 },
    { label: 'No source', visitors: 0, revenue: 1, customers: 2, noVisit: true },
  ];
  it('says why a source tab adds up to more than the Overview, and stays quiet when it matches (maya 4)', () => {
    expect(sumsNote('channel', rows, { visitors: 3600, customers: 82 }, true)).toBe(
      'A visitor who came by more than one route counts in each row, so the rows add up to 3,687 visitors, not 3,600. Customers add up to 83, not 82, because a person with two first payments in the period can count twice.',
    );
    expect(sumsNote('channel', rows, { visitors: 3687, customers: 83 }, true)).toBeNull();
    // Tabs that are not split by visit, and a missing total, say nothing.
    expect(sumsNote('country', rows, { visitors: 10, customers: 1 }, true)).toBeNull();
    expect(sumsNote('channel', rows, undefined, true)).toBeNull();
    expect(sumsNote('channel', rows, { visitors: 3600, customers: 82 }, false)).not.toMatch(/Customers/);
  });
});
