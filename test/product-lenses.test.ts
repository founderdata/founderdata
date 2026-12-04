// The product page's lenses (src/dashboard/lib/sections.ts LENSES, lib/routes.ts lensOfPath): every address a section
// had keeps working and opens its lens and sub-view, every section sits in exactly one lens, and a lens shows only when
// something is behind it.
import { describe, expect, it } from 'vitest';
import type { Site } from '../src/dashboard/lib/api';
import { lensOfPath, matchRoute } from '../src/dashboard/lib/routes';
import { ALL_VIEWS, LENSES, lensHome, lensOf, lensReady, lensViews, sectionPath, viewFit, type LensId, type View } from '../src/dashboard/lib/sections';

const site = (fields: Partial<Site> = {}): Site => ({ id: 's1', name: 'Shop', domain: 'shop.example.com', app_bundle_id: null, ...fields }) as Site;
const webOnly = site();
const appOnly = site({ domain: 's1.invalid', app_bundle_id: 'com.example.shop' });
const full = site({ app_bundle_id: 'com.example.shop', has_meta: true, has_asa: true, stripe_webhook_secret: 'whsec_test' } as Partial<Site>);

describe('lens mapping', () => {
  it('puts every section but the Plan in exactly one lens, in the spec order', () => {
    expect(LENSES.map((l) => l.label)).toEqual(['Overview', 'Traffic', 'Search and AI', 'Product', 'Money', 'Spend']);
    const inLenses = LENSES.flatMap((l) => l.views);
    expect(new Set(inLenses).size).toBe(inLenses.length);
    expect([...inLenses, 'plan'].sort()).toEqual([...ALL_VIEWS].sort());
    expect(lensOf('plan')).toBeNull();
  });

  // Every address lib/routes.ts opens, with the lens and sub-view it lands on.
  const cases: [string, LensId, View][] = [
    ['/site/s1', 'overview', 'overview'],
    ['/site/s1/', 'overview', 'overview'],
    ['/site/s1/overview', 'overview', 'overview'],
    ['/site/s1/content', 'traffic', 'content'],
    ['/site/s1/content/paths', 'traffic', 'content'],
    ['/site/s1/content/page/pricing', 'traffic', 'content'],
    ['/site/s1/dropoff', 'traffic', 'dropoff'],
    ['/site/s1/drop-off', 'traffic', 'dropoff'],
    ['/site/s1/seo', 'search', 'seo'],
    ['/site/s1/seo/search', 'search', 'seo'],
    ['/site/s1/seo/keywords', 'search', 'seo'],
    ['/site/s1/seo/cannibalization', 'search', 'seo'],
    ['/site/s1/seo/ranks', 'search', 'seo'],
    ['/site/s1/seo/ai', 'search', 'seo'],
    ['/site/s1/seo/plan', 'search', 'seo'],
    ['/site/s1/seo/pages', 'search', 'seo'],
    ['/site/s1/ai', 'search', 'ai'],
    ['/site/s1/aso', 'search', 'aso'],
    ['/site/s1/app', 'product', 'app'],
    ['/site/s1/people', 'product', 'people'],
    ['/site/s1/people/retention', 'product', 'people'],
    ['/site/s1/people/v123', 'product', 'people'],
    ['/site/s1/recordings', 'product', 'recordings'],
    ['/site/s1/recordings/abc-123', 'product', 'recordings'],
    ['/site/s1/people/recordings', 'product', 'recordings'],
    ['/site/s1/errors', 'product', 'errors'],
    ['/site/s1/errors/a1b2c3d4e5f6', 'product', 'errors'],
    ['/site/s1/experiments', 'product', 'experiments'],
    ['/site/s1/experiments/new', 'product', 'experiments'],
    ['/site/s1/experiments/pricing', 'product', 'experiments'],
    ['/site/s1/subscriptions', 'money', 'subscriptions'],
    ['/site/s1/appstore', 'money', 'appstore'],
    ['/site/s1/paid', 'spend', 'paid'],
    ['/site/s1/ads', 'spend', 'ads'],
    ['/site/s1/ads/asa', 'spend', 'asa'],
  ];

  it.each(cases)('%s opens %s on %s', (path, lens, view) => {
    expect(lensOfPath(path, false)).toEqual({ lens, view });
    expect(matchRoute(path, false)).toEqual({ page: 'dashboard', siteId: 's1', view });
  });

  it('covers every section by its own address', () => {
    for (const v of ALL_VIEWS) {
      const at = lensOfPath(sectionPath('s1', v), false);
      if (v === 'plan') expect(at).toBeNull();
      else expect(at, v).toEqual({ lens: lensOf(v), view: v });
    }
  });

  it('gives no lens to the Plan, Settings, Home or an unknown address', () => {
    for (const p of ['/site/s1/plan', '/site/s1/settings', '/', '/site/s1/nonsense', '/live']) expect(lensOfPath(p, false), p).toBeNull();
  });
});

describe('which lenses a product shows', () => {
  const ready = (s: Site) => LENSES.filter((l) => lensReady(s, l)).map((l) => l.id);

  it('shows a lens only when its data or setup exists', () => {
    // A website with no subscriptions and no ad spend: Money and Spend are ghost tabs.
    expect(ready(webOnly)).toEqual(['overview', 'traffic', 'search', 'product']);
    // An app has App Store sales and App Store search; still no spend without Apple Search Ads.
    expect(ready(appOnly)).toEqual(['overview', 'traffic', 'search', 'product', 'money']);
    expect(ready(full)).toEqual(['overview', 'traffic', 'search', 'product', 'money', 'spend']);
    expect(ready(site({ has_spend: true }))).toContain('spend');
  });

  it('answers the same in core and Pro, so both editions show the same lenses', () => {
    // viewFit never reads the edition: a section of a website is ready or not by what the site has.
    expect(viewFit(webOnly, 'seo')).toBe('ready');
    expect(viewFit(appOnly, 'seo')).toBe('elsewhere');
    expect(viewFit(webOnly, 'app')).toBe('elsewhere');
    expect(viewFit(webOnly, 'ads')).toBe('muted');
  });

  it('leaves sub-views that need the other kind of product out of the pills, unless one is open', () => {
    const product = LENSES.find((l) => l.id === 'product')!;
    expect(lensViews(webOnly, product, 'people')).toEqual(['people', 'recordings', 'errors', 'experiments']);
    expect(lensViews(appOnly, product, 'people')).toEqual(['app', 'people', 'experiments']);
    // An old link to /app on a website still lands in its lens, with its pill.
    expect(lensViews(webOnly, product, 'app')).toContain('app');
  });

  it('opens a lens on its first ready sub-view', () => {
    const search = LENSES.find((l) => l.id === 'search')!;
    expect(lensHome(appOnly, search)).toBe('aso');
    expect(lensHome(webOnly, search)).toBe('seo');
    const spend = LENSES.find((l) => l.id === 'spend')!;
    expect(lensHome(webOnly, spend)).toBe('paid');
    expect(lensHome(site({ app_bundle_id: 'com.example.shop', has_asa: true }), spend)).toBe('paid');
  });
});

describe('the Overview story line', async () => {
  const { storyLine } = await import('../src/dashboard/components/product/StoryLine');
  const money = (n: number) => `$${(n / 100).toLocaleString('en-US')}`;
  const base = { noPayments: false, channels: null, lastVisitAt: Date.UTC(2026, 11, 3), filtered: false, money, day: () => 'Dec 3' };
  const row = (label: string, visitors: number, revenue: number, extra = {}) => ({ label, visitors, revenue, customers: 0, ...extra });

  it('leads with revenue and its change, then the channel that brought the most', () => {
    const channels = [row('Direct', 900, 400_000), row('Organic Social', 400, 644_100), row('No source', 0, 900_000, { noVisit: true })];
    expect(storyLine({ ...base, current: { visitors: 5880, revenue: 2_107_500 }, previous: { visitors: 3800, revenue: 655_800 }, channels })).toBe(
      'Revenue $21,075, up 221%. Organic Social brought the most, $6,441.',
    );
  });

  it('names the share when one channel brought half or more', () => {
    expect(storyLine({ ...base, current: { visitors: 100, revenue: 10_000 }, previous: { visitors: 90, revenue: 12_000 }, channels: [row('Newsletter', 40, 7_000)] })).toBe(
      'Revenue $100, down 17%. Newsletter brought the most, $70, 70% of it.',
    );
  });

  it('leads with visitors when no payments are connected, or nothing was paid', () => {
    const channels = [row('Organic Search', 2100, 0), row('Direct', 900, 0)];
    expect(storyLine({ ...base, noPayments: true, current: { visitors: 5880, revenue: 0 }, previous: { visitors: 3818, revenue: 0 }, channels })).toBe(
      '5,880 visitors, up 54%. Organic Search brought the most, 2,100.',
    );
    expect(storyLine({ ...base, current: { visitors: 10, revenue: 0 }, previous: { visitors: 0, revenue: 0 }, channels: [] })).toBe(
      'No revenue in this period. 10 visitors, none in the period before.',
    );
  });

  it('says when the last visit came on a quiet period, and handles a product with no visit yet', () => {
    expect(storyLine({ ...base, current: { visitors: 0, revenue: 0 }, previous: { visitors: 12, revenue: 0 } })).toBe('No visits in this period. The last one came on Dec 3.');
    expect(storyLine({ ...base, lastVisitAt: null, current: { visitors: 0, revenue: 0 }, previous: null })).toBe('No visits yet. This line fills in after the first one.');
    expect(storyLine({ ...base, filtered: true, current: { visitors: 0, revenue: 0 }, previous: null })).toBe('No visits match these filters in this period.');
  });

  it('says a filter is on', () => {
    expect(storyLine({ ...base, filtered: true, current: { visitors: 50, revenue: 5_000 }, previous: { visitors: 50, revenue: 5_000 } })).toBe(
      'Revenue $50 for these filters, the same as the period before.',
    );
  });
});
