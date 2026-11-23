import fs from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Row, Table } from '../src/dashboard/components/site/primitives';
import { panelColumns, PAGE_REVENUE_NOTE } from '../src/dashboard/components/Panel';
import { scrollEdges } from '../src/dashboard/components/ui/ScrollX';
import { chartAnim } from '../src/dashboard/components/ui/chart';
import { BREAKDOWN_CARDS } from '../src/shared/dashboard-tabs';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// UX round 1, lane B: tables that work at 390 px, scroll cues, charts that draw on first paint.
describe('tables on a phone', () => {
  it('moves stacked columns under the label below 640 px and keeps the answer columns', () => {
    const html = renderToStaticMarkup(
      h(Table, { head: ['Source', 'Sessions', 'Started a trial', 'Bought', 'Revenue'], stack: [1, 2], children: h(Row, { cells: ['Google', '120', '14', '3', '$90'] }) }),
    );
    const heads = [...html.matchAll(/<th[^>]*class="([^"]*)"[^>]*>(.*?)<\/th>/g)].map((m) => ({ cls: m[1], text: m[2] }));
    expect(heads.filter((x) => x.cls.includes('max-sm:hidden')).map((x) => x.text)).toEqual(['Sessions', 'Started a trial']);
    expect(heads.filter((x) => !x.cls.includes('max-sm:hidden')).map((x) => x.text)).toEqual(['Source', 'Bought', 'Revenue']);
    // The phone line under the label names each stacked column with its value.
    const phone = /<div class="[^"]*sm:hidden[^"]*">(.*?)<\/div><\/td>/.exec(html)?.[1] ?? '';
    expect(phone).toContain('Sessions');
    expect(phone).toContain('120');
    expect(phone).toContain('Started a trial');
    expect(phone).toContain('14');
    expect(phone).not.toContain('Bought');
    // The table sits in a scroller with a pinned first column.
    expect(html).toContain('fd-table');
    expect(html).toContain('data-sticky="true"');
  });

  it('puts aria-sort on the sorted header cell only', () => {
    const html = renderToStaticMarkup(h(Table, { head: ['Page', 'Visitors', 'Revenue'], sorted: { col: 2, dir: 'descending' }, children: h(Row, { cells: ['/', 1, 2] }) }));
    expect(html.match(/aria-sort/g)).toHaveLength(1);
    expect(html).toMatch(/<th aria-sort="descending"[^>]*>Revenue<\/th>/);
  });

  it('knows when a scroller hides content on either side', () => {
    expect(scrollEdges(0, 340, 340)).toEqual({ over: false, left: false, right: false });
    expect(scrollEdges(0, 340, 760)).toEqual({ over: true, left: false, right: true });
    expect(scrollEdges(200, 340, 760)).toEqual({ over: true, left: true, right: true });
    expect(scrollEdges(420, 340, 760)).toEqual({ over: true, left: true, right: false });
    // Subpixel rounding is not overflow.
    expect(scrollEdges(0, 340, 341).over).toBe(false);
  });

  it('fades the hidden edge and pins the first column in CSS', () => {
    const css = read('src/dashboard/styles.css');
    expect(css).toMatch(/\.fd-scroll\[data-fade-right\]\s*\{[^}]*mask-image/);
    expect(css).toMatch(/\.fd-scroll\[data-sticky\]\[data-over\] \.fd-table > \* > tr > :first-child \{[^}]*position: sticky/);
  });

  it('shows the Customers and Visitors cards with the money column at 390 px', () => {
    const src = read('src/dashboard/components/GoalsPanel.tsx');
    // No fixed 760 px minimum below 640 px: the secondary columns hide instead.
    expect(src).not.toMatch(/className="w-full min-w-\[760px\]/);
    expect(src.match(/sm:min-w-\[760px\]/g)).toHaveLength(2);
    expect(src).toMatch(/<th className="pr-2 font-medium max-sm:text-right">Spent<\/th>/);
  });
});

describe('code blocks', () => {
  it('wraps long commands and keeps them clear of the Copy button', () => {
    const src = read('src/dashboard/components/Code.tsx');
    expect(src).toMatch(/whitespace-pre-wrap/);
    expect(src).toMatch(/float-right[^"]*w-\[76px\]/);
  });

  it('shows the whole value in a copy field instead of a one-line input', () => {
    const src = read('src/dashboard/components/setup/kit.tsx');
    const field = src.slice(src.indexOf('export function CopyField'), src.indexOf('const Eye'));
    expect(field).not.toMatch(/<input/);
    expect(field).toMatch(/whitespace-pre-wrap/);
  });
});

describe('charts', () => {
  it('draws series on the first paint, with no draw-in animation', () => {
    expect(chartAnim()).toEqual({ isAnimationActive: false });
  });
});

describe('sources card', () => {
  it('adds Customers, Conversion and Per visitor on the source tabs', () => {
    for (const dim of ['channel', 'source', 'campaign', 'utm_source', 'utm_medium', 'keyword']) {
      expect(panelColumns(dim, false), dim).toEqual(['visitors', 'customers', 'conversion', 'revenue', 'perVisitor']);
    }
    expect(panelColumns('entry_page', false)).toEqual(['visitors', 'revenue', 'perVisitor']);
    expect(panelColumns('country', false)).toEqual(['visitors', 'revenue']);
    expect(panelColumns('campaign', true)).toEqual(['visitors']);
  });

  it('has UTM source and UTM medium tabs, with Heard about still last', () => {
    const dims = BREAKDOWN_CARDS[0].map((t) => t.dim);
    expect(dims).toEqual(['channel', 'source', 'campaign', 'utm_source', 'utm_medium', 'keyword', 'heard_about']);
    expect(BREAKDOWN_CARDS[0].find((t) => t.dim === 'utm_medium')?.filter).toBe('utm_medium');
  });

  it('says why page revenue adds up to more than the total, on the Overview and the share page', () => {
    expect(PAGE_REVENUE_NOTE).toMatch(/every page they viewed/);
    expect(read('src/dashboard/pages/SharePage.tsx')).toMatch(/dim === 'page' && earns[^\n]*PAGE_REVENUE_NOTE/);
  });
});
