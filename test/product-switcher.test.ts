// Switching products keeps your place (src/dashboard/components/shell/place.ts) and the product header's switcher
// (components/product/switcher.ts): every route family, the fallbacks for a section the product lacks, what the query
// keeps, and the switcher's filter and keys.
import { describe, expect, it } from 'vitest';
import { placeTarget, productHref, samePlaceFor, type PlaceTarget } from '../src/dashboard/components/shell/place';
import { productRows, type SiteListRow } from '../src/dashboard/components/shell/health';
import { filterProducts, isSwitcherShortcut, startAt, switcherKey } from '../src/dashboard/components/product/switcher';

const web: PlaceTarget = { id: 'b', domain: 'habitly.example', app: false };
const both: PlaceTarget = { id: 'b', domain: 'habitly.example', app: true };
const appOnly: PlaceTarget = { id: 'b', domain: 'b.invalid', app: true };

describe('the same place on another product', () => {
  const same: [string, string][] = [
    ['/site/a', '/site/b'],
    ['/site/a/overview', '/site/b'],
    ['/site/a/plan', '/site/b/plan'],
    ['/site/a/seo/plan', '/site/b/plan'],
    ['/site/a/content', '/site/b/content'],
    ['/site/a/content/paths', '/site/b/content/paths'],
    ['/site/a/content/page/pricing', '/site/b/content'],
    ['/site/a/content/page/blog/post-1', '/site/b/content'],
    ['/site/a/drop-off', '/site/b/dropoff'],
    ['/site/a/seo', '/site/b/seo'],
    ['/site/a/seo/keywords', '/site/b/seo/keywords'],
    ['/site/a/seo/cannibalization', '/site/b/seo/cannibalization'],
    ['/site/a/seo/ranks', '/site/b/seo/ranks'],
    ['/site/a/seo/pages', '/site/b/seo/pages'],
    ['/site/a/seo/links', '/site/b/seo/links'],
    ['/site/a/ai', '/site/b/ai'],
    ['/site/a/people', '/site/b/people'],
    ['/site/a/people/retention', '/site/b/people/retention'],
    ['/site/a/people/visitor-123', '/site/b/people'],
    ['/site/a/recordings', '/site/b/recordings'],
    ['/site/a/recordings/sess-9', '/site/b/recordings'],
    ['/site/a/people/recordings', '/site/b/recordings'],
    ['/site/a/errors/abc123', '/site/b/errors'],
    ['/site/a/experiments/pricing-test', '/site/b/experiments'],
    ['/site/a/experiments/new', '/site/b/experiments'],
    ['/site/a/subscriptions', '/site/b/subscriptions'],
    ['/site/a/paid', '/site/b/paid'],
    ['/site/a/ads', '/site/b/ads'],
    ['/site/a/settings', '/site/b/settings'],
    ['/site/a/no-such-page', '/site/b'],
  ];
  it.each(same)('%s opens %s on a website', (from, to) => {
    expect(samePlaceFor(web, from)).toBe(to);
  });

  it('keeps the app sections for a product with an app', () => {
    for (const s of ['app', 'aso', 'appstore']) expect(samePlaceFor(both, `/site/a/${s}`)).toBe(`/site/b/${s}`);
    expect(samePlaceFor(both, '/site/a/ads/asa')).toBe('/site/b/ads/asa');
  });

  it('keeps the Settings group in the hash, and only a real group name', () => {
    expect(samePlaceFor(web, '/site/a/settings', '?period=7d', '#payments')).toBe('/site/b/settings?period=7d#payments');
    expect(samePlaceFor(web, '/site/a/settings', '', '#"><x')).toBe('/site/b/settings');
  });
});

describe('a section the product lacks', () => {
  it('falls back to the nearest Search and AI pill the product has', () => {
    expect(samePlaceFor(appOnly, '/site/a/seo/keywords')).toBe('/site/b/aso');
    expect(samePlaceFor(appOnly, '/site/a/ai')).toBe('/site/b/aso');
    // App Store on a website: AI answers sits next to it.
    expect(samePlaceFor(web, '/site/a/aso')).toBe('/site/b/ai');
  });

  it('falls back to the nearest view of the same lens', () => {
    // Product lens: app, people, recordings, errors, experiments.
    expect(samePlaceFor(web, '/site/a/app')).toBe('/site/b/people');
    expect(samePlaceFor(appOnly, '/site/a/recordings/s1')).toBe('/site/b/people');
    expect(samePlaceFor(appOnly, '/site/a/errors')).toBe('/site/b/experiments');
    // Money: subscriptions, appstore. A website lands on Subscriptions, set up or not.
    expect(samePlaceFor(web, '/site/a/appstore')).toBe('/site/b/subscriptions');
    // Spend: paid, ads, asa. Meta ads on an app-only product: All channels and Apple Search Ads are equally near.
    expect(samePlaceFor(appOnly, '/site/a/ads')).toBe('/site/b/paid');
    expect(samePlaceFor(web, '/site/a/ads/asa')).toBe('/site/b/ads');
  });

  it('falls back to the Overview when the lens has nothing for the product', () => {
    // Traffic: content and dropoff; dropoff fits every product, so content on an app-only product opens Drop-off.
    expect(samePlaceFor(appOnly, '/site/a/content/page/x')).toBe('/site/b/dropoff');
  });
});

describe('the query on another product', () => {
  it('keeps the period, a custom range and its grouping, and drops filters and one record', () => {
    expect(samePlaceFor(web, '/site/a/seo/keywords', '?period=7d&filters=%7B%22country%22%3A%22DE%22%7D')).toBe('/site/b/seo/keywords?period=7d');
    expect(samePlaceFor(web, '/site/a', '?from=2026-11-01&to=2026-11-07&granularity=day&visitor=v1')).toBe('/site/b?from=2026-11-01&to=2026-11-07&granularity=day');
    expect(samePlaceFor(web, '/site/a/errors', '?period=90d&issue=x&status=open')).toBe('/site/b/errors?period=90d');
  });

  it("keeps a card's tab and a sub-view on the same section, not on a fallback", () => {
    expect(samePlaceFor(web, '/site/a', '?period=7d&tab=country')).toBe('/site/b?period=7d&tab=country');
    expect(samePlaceFor(web, '/site/a/people/v1', '?view=customers')).toBe('/site/b/people?view=customers');
    expect(samePlaceFor(web, '/site/a/app', '?period=7d&view=retention')).toBe('/site/b/people?period=7d');
  });

  it('opens the Overview with the period from outside a product page, as before', () => {
    expect(samePlaceFor(web, '/', '?period=7d')).toBe('/site/b?period=7d');
    // The portfolio Plan is the exception: a product link there opens that product's own plan (below).
    expect(samePlaceFor(web, '/plan', '?period=7d&x=1')).toBe('/site/b/plan?period=7d');
    expect(samePlaceFor(web, '/live', '')).toBe('/site/b');
  });

  it("opens the open product's Overview from its own row, like before", () => {
    const loc = { pathname: '/site/b/seo/keywords', search: '?period=7d', hash: '' };
    expect(productHref(web, loc)).toBe('/site/b?period=7d');
    expect(productHref({ ...web, id: 'c' }, loc)).toBe('/site/c/seo/keywords?period=7d');
  });

  it('reads a sidebar row and a Site alike', () => {
    expect(placeTarget({ id: 'x', domain: 'x.invalid', app_bundle_id: 'com.x' })).toEqual({ id: 'x', domain: 'x.invalid', app: true });
    expect(placeTarget({ id: 'x', domain: 'x.example', app: false })).toEqual({ id: 'x', domain: 'x.example', app: false });
  });

  it('never lands on Links for a product without a website', () => {
    expect(samePlaceFor(appOnly, '/site/a/seo/links')).toBe('/site/b/aso');
  });
});

const NOW = Date.UTC(2026, 11, 4, 12);
const site = (id: string, name: string, extra: Partial<SiteListRow> = {}): SiteListRow => ({ id, name, domain: `${id}.example`, app_bundle_id: null, created_at: NOW - 90 * 86_400_000, visitors24h: 10, last_session_at: NOW - 3_600_000, ...extra });
const rows = productRows(
  [site('demo0001', 'ShipKit', { visitors24h: 30 }), site('demo0002', 'Habitly', { domain: 'demo0002.invalid', app_bundle_id: 'com.example.habitly', visitors24h: 20 }), site('demo0003', 'Indie Notes', { domain: 'indienotes.example' })],
  null,
  NOW,
);

describe('the product switcher', () => {
  it('opens on the open product and lists every product in sidebar order', () => {
    expect(rows.map((r) => r.name)).toEqual(['ShipKit', 'Habitly', 'Indie Notes']);
    expect(startAt(rows, 'demo0002')).toBe(1);
    expect(filterProducts(rows, '')).toHaveLength(3);
  });

  it('filters by name or domain, word starts first, never by the placeholder domain', () => {
    expect(filterProducts(rows, 'hab').map((r) => r.name)).toEqual(['Habitly']);
    expect(filterProducts(rows, 'notes').map((r) => r.name)).toEqual(['Indie Notes']);
    expect(filterProducts(rows, 'i').map((r) => r.name)).toEqual(['Indie Notes', 'ShipKit', 'Habitly']);
    expect(filterProducts(rows, 'invalid')).toEqual([]);
    expect(filterProducts(rows, 'indienotes.ex').map((r) => r.id)).toEqual(['demo0003']);
  });

  it('moves with the arrows, wraps, and picks with Enter', () => {
    let s = { at: startAt(rows, 'demo0001') };
    s = switcherKey(s, 'ArrowDown', rows);
    expect(s.at).toBe(1);
    s = switcherKey(s, 'ArrowDown', rows);
    s = switcherKey(s, 'ArrowDown', rows);
    expect(s.at).toBe(0);
    s = switcherKey(s, 'ArrowUp', rows);
    expect(s.at).toBe(2);
    expect(switcherKey(s, 'Home', rows).at).toBe(0);
    expect(switcherKey({ at: 0 }, 'End', rows).at).toBe(2);
    expect(switcherKey({ at: 1 }, 'Enter', rows).pick).toBe('demo0002');
    expect(switcherKey({ at: 1 }, 'Escape', rows).close).toBe(true);
    expect(switcherKey({ at: 1 }, 'a', rows).handled).toBe(false);
  });

  it('a keyboard pick keeps the section: type, Enter, and the Plan opens on the picked product', () => {
    const shown = filterProducts(rows, 'hab');
    const { pick } = switcherKey({ at: 0 }, 'Enter', shown);
    const row = rows.find((r) => r.id === pick)!;
    expect(samePlaceFor(placeTarget(row), '/site/demo0001/plan', '?period=7d')).toBe('/site/demo0002/plan?period=7d');
    // Habitly is an app: Keywords lands on its App Store pill.
    expect(samePlaceFor(placeTarget(row), '/site/demo0001/seo/keywords', '')).toBe('/site/demo0002/aso');
  });

  it('answers P only outside a field, without modifiers, and not under a dialog', () => {
    const key = (k: string, extra: Partial<KeyboardEvent> = {}, target: unknown = { tagName: 'BODY' }) =>
      ({ key: k, metaKey: false, ctrlKey: false, altKey: false, defaultPrevented: false, target, ...extra }) as unknown as KeyboardEvent;
    const none = { querySelector: () => null };
    const modal = { querySelector: () => ({}) };
    expect(isSwitcherShortcut(key('p'), none)).toBe(true);
    expect(isSwitcherShortcut(key('P'), none)).toBe(true);
    expect(isSwitcherShortcut(key('p', { metaKey: true }), none)).toBe(false);
    expect(isSwitcherShortcut(key('p', {}, { tagName: 'INPUT' }), none)).toBe(false);
    expect(isSwitcherShortcut(key('p', {}, { tagName: 'DIV', isContentEditable: true }), none)).toBe(false);
    expect(isSwitcherShortcut(key('p'), modal as unknown as Document)).toBe(false);
    expect(isSwitcherShortcut(key('k'), none)).toBe(false);
  });
});

describe('from the portfolio Plan', () => {
  it("opens the product's own plan and keeps the period", () => {
    expect(samePlaceFor({ id: 'demo0002', url: 'habitly.invalid' } as any, '/plan', '?period=7d')).toBe('/site/demo0002/plan?period=7d');
  });
});

