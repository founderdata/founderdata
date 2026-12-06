import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { countLine, globeSummary, latestPurchases, legendItems, placesOfVisitors, productLine, purchaseCount, spotLines, spotOf, topPlaces } from '../src/dashboard/components/live/summary';
import type { LiveEvent, LivePlace, LiveVisitor } from '../src/dashboard/components/live/types';

const ROOT = path.resolve(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const place = (country: string, city: string | null, visitors: number): LivePlace => ({ key: `${country}|${city ?? ''}|1|2`, country, city, lat: 1, lon: 2, visitors });
const visitor = (id: string, country: string, city: string | null): LiveVisitor => ({
  id,
  siteId: 's1',
  platform: 'web',
  country,
  region: null,
  city,
  lat: 1,
  lon: 2,
  page: '/',
  source: null,
  device: null,
  customer: false,
  startedAt: 0,
  lastSeenAt: 0,
});
const event = (key: string, kind: LiveEvent['kind'], ts: number, country: string, city: string | null, amount: number | null = null, currency: string | null = null): LiveEvent => ({ key, ts, siteId: 's1', kind, label: null, amount, currency, country, city, lat: 1, lon: 2 });

describe('the Live card count line', () => {
  it('says who is online, then the day', () => {
    expect(countLine({ online: 3, visitors: 1204, purchases: 9 })).toBe('3 online now · 1,204 visitors and 9 purchases in 24 hours');
  });
  it('reads a quiet day in words, never a bare zero', () => {
    expect(countLine({ online: 0, visitors: 1, purchases: 0 })).toBe('Nobody online now · 1 visitor and no purchases in 24 hours');
    expect(countLine({ online: 1, visitors: 2, purchases: 1 })).toBe('1 online now · 2 visitors and 1 purchase in 24 hours');
  });
});

describe('the globe legend', () => {
  it('has the same words on the card and on /live, the window named once', () => {
    expect(legendItems('in 24 hours').map((i) => i.label)).toEqual(['Online now', 'Visitors in 24 hours', 'Purchases', 'Trials and sign-ups']);
    // Now on /live draws no places, so the legend leaves them out.
    expect(legendItems(null).map((i) => i.key)).toEqual(['online', 'purchase', 'signup']);
  });
});

describe('the lists under the globe', () => {
  it('ranks places by visitors and keeps the top ones', () => {
    const top = topPlaces([place('DE', 'Berlin', 4), place('US', 'Austin', 9), place('FR', null, 6), place('GB', 'London', 1)], 3);
    expect(top.map((p) => p.city ?? p.country)).toEqual(['Austin', 'FR', 'Berlin']);
  });
  it('keeps purchases only, newest first', () => {
    const events = [event('a', 'payment', 10, 'DE', 'Berlin', 900, 'USD'), event('b', 'signup', 30, 'US', 'Austin'), event('c', 'payment', 20, 'US', 'Austin', 4900, 'USD')];
    expect(latestPurchases(events, 5).map((e) => e.key)).toEqual(['c', 'a']);
    expect(latestPurchases(events, 1).map((e) => e.key)).toEqual(['c']);
  });
  it('counts purchases across currencies without adding the money', () => {
    expect(purchaseCount([{ currency: 'USD', amount: 9000, payments: 7 }, { currency: 'EUR', amount: 100, payments: 2 }])).toBe(9);
  });
  it('names the product, and the plan when the provider sent a readable one', () => {
    expect(productLine('shipkit_pro_monthly', 'ShipKit')).toBe('ShipKit');
    expect(productLine('habitly.pro.weekly', 'Habitly')).toBe('Habitly');
    expect(productLine('Pro license', 'ShipKit')).toBe('ShipKit · Pro license');
    expect(productLine('ShipKit Pro license', 'ShipKit')).toBe('ShipKit Pro license');
    expect(productLine(null, 'ShipKit')).toBe('ShipKit');
  });
  it('groups the people online by city for the live page Now', () => {
    const places = placesOfVisitors([visitor('1', 'DE', 'Berlin'), visitor('2', 'DE', 'Berlin'), visitor('3', 'US', null)]);
    expect(places.map((p) => [p.city, p.visitors])).toEqual([
      ['Berlin', 2],
      [null, 1],
    ]);
  });
});

describe('a hovered marker', () => {
  const data = {
    places: [place('DE', 'Berlin', 40), place('US', 'Austin', 12)],
    visitors: [visitor('v1', 'DE', 'Berlin'), visitor('v2', 'DE', 'berlin'), visitor('v3', 'JP', 'Tokyo')],
    events: [event('p1', 'payment', 5, 'DE', 'Berlin', 4900, 'USD'), event('p2', 'payment', 6, 'DE', 'Berlin', 2000, 'EUR'), event('p3', 'payment', 7, 'DE', 'Berlin', 100, 'USD'), event('t1', 'trial', 8, 'DE', 'Berlin')],
  };
  it('says the same about its city whichever marker was hovered', () => {
    const fromPlace = spotOf(data.places[0].key, data)!;
    expect(spotOf('v1', data)).toEqual(fromPlace);
    expect(spotOf('p1', data)).toEqual(fromPlace);
    expect(fromPlace.visitors).toBe(40);
    expect(fromPlace.online).toBe(2);
    expect(fromPlace.purchases).toBe(3);
    // Money stays per currency: never one sum across them.
    expect(fromPlace.money).toBe('$50 + €20');
  });
  it('counts a visitor online in a city the places do not list yet', () => {
    expect(spotOf('v3', data)).toMatchObject({ visitors: 1, online: 1, purchases: 0, money: null });
  });
  it('knows nothing about an unknown id', () => {
    expect(spotOf('nope', data)).toBeNull();
  });
  it('writes the visitors, who is online and the purchases in teal', () => {
    expect(spotLines({ title: 'Berlin', visitors: 40, online: 2, purchases: 1, money: '$49' })).toEqual([
      { text: '40 visitors in 24 hours, 2 online now', tone: 'muted' },
      { text: '1 purchase, $49', tone: 'money' },
    ]);
    expect(spotLines({ title: 'Austin', visitors: 1, online: 0, purchases: 0, money: null }, 'in the last hour')).toEqual([{ text: '1 visitor in the last hour', tone: 'muted' }]);
    expect(spotLines({ title: 'Austin', visitors: 3, online: 3, purchases: 0, money: null }, null)).toEqual([{ text: '3 online now', tone: 'muted' }]);
  });
});

describe('the globe for a screen reader', () => {
  it('says the counts, the top places and the newest purchase', () => {
    const text = globeSummary({
      online: 3,
      visitors: 1204,
      purchases: 9,
      places: [place('DE', 'Berlin', 40), place('US', 'Austin', 12)],
      latest: event('p', 'payment', 1, 'DE', 'Berlin', 4900, 'USD'),
    });
    expect(text).toContain('3 people online now.');
    expect(text).toContain('In the last 24 hours: 1,204 visitors and 9 purchases.');
    expect(text).toMatch(/Most visitors came from Berlin, Germany \(40\) and Austin, United States \(12\)\./);
    expect(text).toContain('Newest purchase: $49 from Berlin, Germany.');
  });
  it('reads a day with nothing in it', () => {
    expect(globeSummary({ online: 0, visitors: 0, purchases: 0, places: [], latest: null })).toBe('Nobody online now. In the last 24 hours: 0 visitors and no purchases.');
  });
});

describe('where the globe lives', () => {
  it('puts the Live card on the Brief, at the top of the right column from lg up and after the numbers on a phone', () => {
    const home = read('src/dashboard/pages/Home.tsx');
    expect(home).toMatch(/order-5 min-w-0">\s*<LiveCard compact \/>/);
    expect(home).toMatch(/order-7 flex[^"]*lg:col-span-5">[\s\S]*?\{twoColumns && \(\s*<Reveal delay=\{100\}>\s*<LiveCard \/>/);
  });
  it('polls from the card only while it is on screen, and asks for the day', () => {
    const card = read('src/dashboard/components/home/LiveCard.tsx');
    expect(card).toContain('useLive({ placesMinutes: DAY_MINUTES, paused: !onScreen, pollMs: CARD_POLL_MS })');
    expect(card).toMatch(/const DAY_MINUTES = 1440;/);
    expect(card).toMatch(/const CARD_POLL_MS = 30_000;/);
    // The header is one link to /live.
    expect(card).toMatch(/<CardHeaderLink\s+id="live-title"\s+href="\/live"/);
  });
  it('lists Live in the sidebar under Brief and the Pro rows, and in the phone Products sheet', () => {
    const side = read('src/dashboard/components/shell/Sidebar.tsx');
    expect(side.indexOf("{slot('nav')}")).toBeLessThan(side.indexOf('<SidebarLink to="/live"'));
    expect(side.indexOf('<SidebarLink to="/live"')).toBeLessThan(side.indexOf('title="Products"'));
    expect(read('src/dashboard/components/shell/PhoneTabs.tsx')).toMatch(/<a href="\/live"[^>]*aria-label=\{liveLabel\(online\)\}/);
  });
  it('documents the globe on the Brief in DESIGN.md', () => {
    expect(read('docs/DESIGN.md')).toContain('**Where the globe lives.** On the Brief, in the Live card');
  });
});
