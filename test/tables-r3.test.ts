import fs from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Row, Table } from '../src/dashboard/components/site/primitives';
import { Breakable } from '../src/dashboard/components/ui/Breakable';
import { stripGrid } from '../src/dashboard/components/ui/StatTile';
import { keyLabel, keyLabelInline, propLabel } from '../src/dashboard/lib/format';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// UX round 3, lane B: cards, tables and widgets.
describe('stat strip', () => {
  it('shares a short last row evenly, so the strip never ends in an empty cell', () => {
    // 7 tiles in 4 columns: 12 grid columns, the first row 3 each, the last 3 tiles 4 each.
    expect(stripGrid(7, 4)).toEqual({ grid: 12, span: 3, tail: 3, tailSpan: 4 });
    // 5 in 3: the last 2 tiles share the row.
    expect(stripGrid(5, 3)).toEqual({ grid: 6, span: 2, tail: 2, tailSpan: 3 });
    expect(stripGrid(6, 3).tail).toBe(0);
  });
});

describe('command text', () => {
  it('keeps a flag in one piece, so "--mail" never wraps after its dashes', () => {
    const html = renderToStaticMarkup(h('code', null, h(Breakable, { text: 'npm run setup -- --mail' })));
    expect(html).toContain('<span class="whitespace-nowrap">--mail</span>');
    expect(html).toContain('<span class="whitespace-nowrap">--</span>');
  });

  it('draws "--" as two dashes in code', () => {
    expect(read('src/dashboard/styles.css')).toMatch(/\.code \{[^}]*font-variant-ligatures: none/);
  });
});

describe('labels from keys', () => {
  it('reads a key the app sent as words', () => {
    expect(keyLabel('user_state')).toBe('User state');
    expect(keyLabel('build_channel')).toBe('Build channel');
    expect(keyLabel('exp_paywall')).toBe('Experiment paywall');
    expect(keyLabel('purchase_cancelled')).toBe('Purchase cancelled');
    expect(keyLabel('ASA_source')).toBe('ASA source');
    expect(keyLabelInline('user_state')).toBe('user state');
    expect(keyLabelInline('ASA_source')).toBe('ASA source');
    expect(propLabel('prop:exp_paywall_copy')).toBe('Experiment paywall copy');
    expect(propLabel('channel')).toBeNull();
  });
});

describe('tables at 820', () => {
  it('moves the tablet columns to a second line from 640 to 1023 px', () => {
    const html = renderToStaticMarkup(h(Table, { head: ['Variant', 'Sessions', 'Per session'], stackTablet: [2], children: h(Row, { cells: ['annual_first', 653, '$0.77'] }) }));
    expect(html).toMatch(/<th[^>]*sm:max-lg:hidden[^>]*>Per session<\/th>/);
    expect(html).toContain('hidden sm:max-lg:flex');
  });
});

describe('breakdown panel', () => {
  it('reserves the sort arrow slot on every sortable label', () => {
    const src = read('src/dashboard/components/Panel.tsx');
    expect(src).toMatch(/sort === c \? 'text-ink' : 'invisible'/);
  });

  it('never shows the previous tab\'s rows under a new tab', () => {
    expect(read('src/dashboard/components/Panel.tsx')).toContain('useViewApi<BreakdownRow[]>');
    expect(read('src/dashboard/pages/SharePage.tsx')).toContain('useViewApi<BreakdownRow[]>');
  });
});
