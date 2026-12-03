// A quiet site's advice names what that product type sends (UX round 4, maya 13): a newsletter has no tracking
// script and an extension has no pages, so "check the tracking script" sent their owners to the wrong place.
import { describe, expect, it } from 'vitest';
import { attention } from '../src/worker/home';
import { quietWords } from '../src/worker/product-type';

type SiteRow = Parameters<typeof attention>[0][number];
const NOW = Date.UTC(2026, 10, 20, 12);
const row = (over: Partial<SiteRow>) => ({ id: 's1', name: 'Site', kind: 'web', type: 'website', lastSeen: NOW - 45 * 3_600_000, ...over }) as SiteRow;
const textOf = (over: Partial<SiteRow>) => attention([row(over)], NOW)[0]?.text;

describe('quiet site advice per product type', () => {
  it('keeps the tracking script line for a website and the events line for an app', () => {
    expect(textOf({})).toBe('Site has had no visits for 45 hours. Check that the tracking script is still on the site.');
    expect(textOf({ kind: 'app', type: 'app' })).toBe('Site has had no app sessions for 45 hours. Check that the app still sends events.');
  });

  it('names subscriber events for a newsletter and extension events for an extension', () => {
    expect(textOf({ name: 'Indie Weekly', type: 'newsletter' })).toBe("Indie Weekly has had no subscriber events for 45 hours. Check that your newsletter tool's webhook still reaches FounderData.");
    expect(textOf({ name: 'Tabsaver', type: 'extension' })).toBe('Tabsaver has had no extension events for 45 hours. Check that the extension still sends its install and active events.');
    expect(textOf({ name: 'Indie Weekly', type: 'newsletter', lastSeen: null })).toBe('Indie Weekly has not received a subscriber event yet. Check that your newsletter tool sends them.');
  });

  it('says both sides for a website with an app', () => {
    expect(quietWords('website', true).what).toBe('visits or app sessions');
    expect(quietWords('website', true).cause).toContain('tracking script');
  });
});
