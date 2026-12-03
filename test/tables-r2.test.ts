import fs from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Row, Table } from '../src/dashboard/components/site/primitives';
import { breakParts } from '../src/dashboard/components/ui/Breakable';
import { canPin, STICKY_MAX_SHARE } from '../src/dashboard/components/ui/ScrollX';
import { stripGrid } from '../src/dashboard/components/ui/StatTile';
import { bucketLabel } from '../src/dashboard/lib/format';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// UX round 2, lane B: tables and cards right at 390, 820, 1440 and 1920 px.
describe('pinned first column', () => {
  it('pins a first column only while it takes at most 45% of the scroller', () => {
    expect(STICKY_MAX_SHARE).toBe(0.45);
    expect(canPin(150, 340)).toBe(true);
    expect(canPin(153, 340)).toBe(true);
    expect(canPin(287, 340)).toBe(false);
    expect(canPin(100, 0)).toBe(false);
  });

  it('lets the phone line under a label wrap instead of widening the column', () => {
    const html = renderToStaticMarkup(h(Table, { head: ['Version', 'Onboarding finished', 'Bought'], stack: [1], children: h(Row, { cells: ['2.4.0', '501 of 839, 60% (+7.2 pts)', '36'] }) }));
    const phone = /<div class="[^"]*sm:hidden[^"]*">(.*?)<\/div><\/td>/.exec(html)?.[1] ?? '';
    expect(phone).not.toContain('whitespace-nowrap');
    // A no-break space ties the value to its header.
    expect(phone).toContain('Onboarding finished</span> <span');
  });
});

describe('words that wrap', () => {
  it('breaks paths and ids after a separator, never inside a word', () => {
    expect(breakParts('/Onboarding/Welcome')).toEqual(['/', 'Onboarding/', 'Welcome']);
    expect(breakParts('annual_first')).toEqual(['annual_', 'first']);
    expect(breakParts('CLOUDFLARE_ACCOUNT_ID')).toEqual(['CLOUDFLARE_', 'ACCOUNT_', 'ID']);
    // A flag's dashes stay together; a hyphen inside a slug may break.
    expect(breakParts('npm run setup -- --mail')).toEqual(['npm run setup -- --mail']);
    expect(breakParts('build-in-public')).toEqual(['build-', 'in-', 'public']);
  });

  it('puts break chances in a table label and wraps it at them on a phone', () => {
    const html = renderToStaticMarkup(h(Table, { head: ['Screen', 'Sessions'], children: h(Row, { cells: ['/Onboarding/Welcome', 3] }) }));
    expect(html).toContain('/<wbr/>Onboarding/<wbr/>Welcome');
    expect(html).toContain('max-sm:[overflow-wrap:break-word]');
    expect(html).not.toContain('overflow-wrap:anywhere');
  });

  it('wraps code and copy fields at separators, not anywhere', () => {
    expect(read('src/dashboard/components/Code.tsx')).not.toContain('anywhere');
    expect(read('src/dashboard/components/setup/kit.tsx')).not.toMatch(/CopyField[\s\S]*overflow-wrap:anywhere/);
  });
});

describe('cards', () => {
  it('ends a ragged stat strip with a row that fills the width', () => {
    // Round 3: the short last row shares the width evenly instead of one wide tile (tables-r3.test.ts).
    expect(stripGrid(7, 4)).toEqual({ grid: 12, span: 3, tail: 3, tailSpan: 4 });
    expect(stripGrid(8, 4).tail).toBe(0);
    expect(stripGrid(5, 4)).toEqual({ grid: 4, span: 1, tail: 1, tailSpan: 4 });
    expect(stripGrid(6, 6)).toEqual({ grid: 6, span: 1, tail: 0, tailSpan: 1 });
  });

  it('labels months with an apostrophe year so they never read as a day', () => {
    expect(bucketLabel('2026-11', 'month')).toBe("Nov '26");
    expect(bucketLabel('2026-11', 'month', true)).toBe('Nov 2026');
  });

  it('gives every tab strip a scroll cue', () => {
    const tabs = read('src/dashboard/components/ui/Tabs.tsx');
    expect(tabs).toMatch(/<ScrollX focusable=\{false\}/);
    expect(read('src/dashboard/components/GoalsPanel.tsx')).not.toMatch(/<TabRow[^>]*overflow-x-auto/);
    expect(read('src/dashboard/pages/Notifications.tsx')).not.toContain('max-w-full overflow-x-auto');
  });

  it('stands each breakdown column label over its own column', () => {
    const src = read('src/dashboard/components/Panel.tsx');
    expect(src).toMatch(/justify-end self-end pr-2\.5[^`]*\$\{ownLine \? '' :/);
  });

  it('keeps a clickable stat tile free of nested buttons', () => {
    const src = read('src/dashboard/components/ui/StatTile.tsx');
    const tile = src.slice(src.indexOf('if (!onClick)'), src.indexOf('export function stripGrid'));
    expect(tile).toMatch(/<button[^>]*\/>/);
    expect(tile).not.toMatch(/<button[^/]*>\s*\{body\}/);
  });

  it('shows the muted line of a setup row in full', () => {
    expect(read('src/dashboard/components/ui/SetupRow.tsx')).not.toMatch(/text-stone-500 sm:truncate/);
  });

  it('meets 4.5:1 for coral text on its tint in both themes', () => {
    const css = read('src/dashboard/styles.css');
    const lum = (rgb: number[]) => {
      const [r, g, b] = rgb.map((x) => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const all = (name: string) => [...css.matchAll(new RegExp(`--${name}: (\\d+) (\\d+) (\\d+);`, 'g'))].map((m) => [1, 2, 3].map((i) => Number(m[i])));
    const text = all('revenue-text');
    const soft = all('revenue-soft');
    expect(text).toHaveLength(2);
    for (let i = 0; i < 2; i++) expect(ratio(text[i], soft[i])).toBeGreaterThanOrEqual(4.5);
  });
});
