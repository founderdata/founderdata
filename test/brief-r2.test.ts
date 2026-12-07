// Round 2 of the redesign, core side: every Brief card header is one link to its page (decision 2), the revenue split
// matches the product totals (decision 10), a broken product leads with the outage and charts end at the last data
// point (decision 11), and the ask bar's Enter and its agent actions (decision 12).
import fs from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CardHeaderLink } from '../src/dashboard/components/home/CardHeaderLink';
import { NeedsYouList, SectionTitle, WhatChanged } from '../src/dashboard/components/home/BriefList';
import { revenueSplit, type BriefItem } from '../src/dashboard/components/home/brief';
import type { HomeData } from '../src/dashboard/components/home/types';
import { outageLine } from '../src/dashboard/components/product/StoryLine';
import { trailingGap, withGap } from '../src/dashboard/components/ui/chart';
import { STEER_PROMPTS } from '../src/dashboard/components/CommandPalette';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

describe('card headers are one link', () => {
  it('puts the title, the count and the chevron in one link, and the info button beside it', () => {
    const html = renderToStaticMarkup(h(CardHeaderLink, { id: 'x-title', title: 'Needs you', count: 6, href: '/needs-you?period=7d', meta: 'Oldest 3 days', tip: h('button', { type: 'button' }, 'i') }));
    expect(html.match(/<a /g)).toHaveLength(1);
    const link = /<a [^>]*>([\s\S]*?)<\/a>/.exec(html)!;
    expect(link[0]).toContain('href="/needs-you?period=7d"');
    expect(link[1]).toContain('Needs you');
    expect(link[1]).toContain('>6<');
    expect(link[1]).toContain('Oldest 3 days');
    expect(link[1]).toContain('<svg');
    // The info button is a sibling, never inside the link.
    expect(link[1]).not.toContain('<button');
    expect(html).toContain('<button type="button">i</button>');
    // The heading holds the link, so the card's aria-labelledby names it.
    expect(html).toMatch(/<h2 id="x-title"[^>]*><a /);
  });

  it('is a button for an in-page action and a plain heading with nowhere to go', () => {
    const button = renderToStaticMarkup(h(CardHeaderLink, { id: 'p', title: 'Products', onOpen: () => undefined }));
    expect(button).toContain('<button type="button"');
    expect(button).not.toContain('<a ');
    const plain = renderToStaticMarkup(h(CardHeaderLink, { id: 'p', title: 'Products' }));
    expect(plain).not.toContain('<a ');
    expect(plain).not.toContain('<button');
    expect(plain).not.toContain('<svg');
  });

  it('keeps SectionTitle as it was without href, and makes it a link with one', () => {
    expect(renderToStaticMarkup(h(SectionTitle, { id: 's', title: 'Needs you', count: 2 }))).not.toContain('<a ');
    const linked = renderToStaticMarkup(h(SectionTitle, { id: 's', title: 'Needs you', count: 2, href: '/needs-you', right: 'See all 2' }));
    expect(linked).toContain('href="/needs-you"');
    expect(linked).toContain('See all 2');
  });

  const item = (n: number): BriefItem => ({ id: `quiet:s${n}`, kind: 'quiet', tone: 'waits', places: [], title: `Item ${n}`, evidence: 'Evidence', href: `/site/s${n}`, stake: 0 });

  it('links What changed to the plan in Pro, and opens the full list in core', () => {
    const pro = renderToStaticMarkup(h(WhatChanged, { items: [item(1), item(2)], sites: [], viewer: false, href: '/plan?period=30d' }));
    expect(pro).toMatch(/<h2 id="changed-title"[^>]*><a [^>]*href="\/plan\?period=30d"/);
    const core = renderToStaticMarkup(h(WhatChanged, { items: [1, 2, 3, 4, 5, 6, 7].map(item), sites: [], viewer: false }));
    expect(core).toMatch(/<h2 id="changed-title"[^>]*><button type="button"/);
    // Rows open their own item: each row's link is its item's address, apart from the header.
    expect(core).toContain('href="/site/s1"');
  });

  it('gives core Needs you a header that opens the full list when rows are hidden', () => {
    const many = renderToStaticMarkup(h(NeedsYouList, { items: [1, 2, 3, 4, 5, 6].map(item), sites: [], viewer: false }));
    expect(many).toMatch(/<h2 id="needs-title"[^>]*><button type="button"/);
    const few = renderToStaticMarkup(h(NeedsYouList, { items: [item(1)], sites: [], viewer: false }));
    expect(few).not.toMatch(/<h2 id="needs-title"[^>]*><(a|button) /);
  });

  it('links every Brief card header to its page', () => {
    const side = read('src/dashboard/components/home/BriefSide.tsx');
    expect(side).toContain('onOpen={openProductsList}');
    expect(side).toContain("href={top1 ? withPeriod(`/site/${top1.id}?tab=channel`) : null}");
    expect(side).toContain("<Panel id=\"agent-title\" title=\"Your agent\" href={withPeriod('/plan')}>");
    expect(side).toContain('href="/get-started"');
    const home = read('src/dashboard/pages/Home.tsx');
    expect(home).toContain("href={isPro ? withPeriod('/plan') : null}");
    expect(home).toContain('href={top ? withPeriod(moneyLensPath(top)) : null}');
  });
});

describe('the Brief order', () => {
  it('puts the agent card under the headline, then reach, then Needs you on a phone', () => {
    const home = read('src/dashboard/pages/Home.tsx');
    // Phone order by CSS order (round 3, decision 3 moved reach up): Last night 1, reach 2, Needs you 3, vitals 4,
    // What changed 5, the right column 6.
    expect(home).toMatch(/order-1[^"]*lg:col-span-12[^>]*>\s*<LastNight/);
    expect(home).toMatch(/order-2[^"]*"[^>]*>\s*<ProSlot name="briefReach"/);
    expect(home).toMatch(/order-3 min-w-0 lg:order-none">\s*\{proQueue/);
    expect(home).toMatch(/order-4[^"]*"[^>]*>\s*<div className=\{dim\}>\s*<Vitals/);
    // The left column and the numbers block dissolve below lg so their cards can take their own order.
    expect(home).toContain('contents lg:col-span-7 lg:flex');
    expect(home).toContain('contents lg:col-span-12 lg:flex');
  });
});

describe('the revenue split matches the products', () => {
  const kpis = (revenue: number, apple: number) => ({ visitors: 0, sessions: 0, bounceRate: 0, avgDuration: 0, customers: 0, trials: 0, payments: 0, revenue: { USD: revenue }, appStoreRevenue: { USD: apple } });
  const data = {
    totals: { basis: 'mixed' },
    sites: [
      // A web product with a few App Store payments (the seed's $4.99) and an app.
      { id: 'a', currency: 'USD', current: kpis(2_176_899, 499) },
      { id: 'b', currency: 'USD', current: kpis(438_151, 438_151) },
      { id: 'c', currency: 'USD', current: kpis(0, 0) },
    ],
  } as unknown as HomeData;

  it('counts each product in one part', () => {
    expect(revenueSplit(data, 'USD')).toEqual({ net: 2_176_899, appStore: 438_151 });
  });

  it('shows no split when the total is not a mix', () => {
    expect(revenueSplit({ ...data, totals: { ...data.totals, basis: 'net' } } as unknown as HomeData, 'USD')).toBeNull();
    expect(revenueSplit({ ...data, sites: [data.sites[0]] } as unknown as HomeData, 'USD')).toBeNull();
  });
});

describe('a broken product and a data gap', () => {
  const day = () => 'Nov 29';

  it('leads with the outage', () => {
    expect(outageLine({ lastVisitAt: 1, day })).toBe('No visits since Nov 29. The numbers below stop there.');
    expect(outageLine({ lastVisitAt: 1, day, app: true })).toBe('No app sessions since Nov 29. The numbers below stop there.');
    expect(outageLine({ lastVisitAt: null, day })).toBe('No visits have arrived yet. Check the tracking script.');
    expect(outageLine({ lastVisitAt: 1, day, reason: 'Payments stopped arriving' })).toBe('Payments stopped arriving. The numbers below may be short until it works again.');
  });

  const rows = [5, 7, 4, 0, 0, 0].map((visitors, i) => ({ bucket: `2026-11-2${i + 4}`, visitors }));
  const now = Date.UTC(2026, 11, 4);

  it('ends the line at the last data point once data is a day late', () => {
    const gap = trailingGap(rows, 'visitors', now - 5 * 86_400_000, now);
    expect(gap).toEqual({ index: 3, from: '2026-11-27', to: '2026-11-29' });
    expect(withGap(rows, ['visitors'], gap).map((r) => r.visitors)).toEqual([5, 7, 4, null, null, null]);
  });

  it('keeps zeros as zeros when data is fresh, and leaves an empty series to its quiet state', () => {
    expect(trailingGap(rows, 'visitors', now - 3_600_000, now)).toBeNull();
    expect(trailingGap(rows.map((r) => ({ ...r, visitors: 0 })), 'visitors', now - 5 * 86_400_000, now)).toBeNull();
    expect(trailingGap(rows.slice(0, 3), 'visitors', now - 5 * 86_400_000, now)).toBeNull();
  });
});

describe('the ask bar', () => {
  const palette = read('src/dashboard/components/CommandPalette.tsx');

  it('hands the question to Pro with a site id or null, never an empty string', () => {
    expect(palette).toContain('siteId={askSite?.id ?? null}');
    expect(palette).not.toContain("siteId={askSite?.id ?? ''}");
  });

  it('makes Enter press the row button, which leaves a receipt', () => {
    expect(palette).toContain('[data-slot-for="${i.id}"] button:not([disabled])');
    expect(palette).toMatch(/e\.key === 'Enter'\) \{\s*e\.preventDefault\(\);\s*run\(shown\[pick\]\);/);
    expect(palette).toContain("toast('Prompt copied. Paste it into your coding agent.', 'ok')");
  });

  it('offers the three agent actions with the steering keys', () => {
    expect(palette).toContain("'What did my agent do this week'");
    expect(palette).toContain("'steer:focus:ai'");
    expect(palette).toContain("'steer:pause:ads'");
    expect(palette).toContain("navigate(withPeriod('/plan'))");
    for (const p of [STEER_PROMPTS.week('ShipKit'), STEER_PROMPTS.ai(null), STEER_PROMPTS.ads('Habitly')]) {
      expect(p).toContain('FounderData MCP server');
      expect(p).not.toMatch(/—|fd_[a-z]+_/);
    }
    expect(STEER_PROMPTS.ads('Habitly')).toContain('Change nothing until I confirm.');
  });
});
