// Round 3 of the design pass: charts with many series fold into five named lines and one Other, markers on a narrow
// chart never overlap, the section strip scrolls the open tab clear of its arrows, and the dashboard reads a 204 from the icon route as "no icon".
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_NAMED_SERIES, foldSeries } from '../src/dashboard/components/ui/chart';
import { bucketsPerMarker, clusterBuckets, spreadBuckets } from '../src/dashboard/lib/chartMarks';
import { STRIP_FADE, stripScrollFor } from '../src/dashboard/components/Toolbar';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('foldSeries', () => {
  const sites = (n: number) => Array.from({ length: n }, (_, i) => `site ${i + 1}`);

  it('names every series up to five', () => {
    expect(MAX_NAMED_SERIES).toBe(5);
    for (const n of [0, 1, 4, 5]) expect(foldSeries(sites(n))).toEqual({ named: sites(n), rest: [] });
  });

  it('from six series on, names the five largest and folds the rest into one', () => {
    expect(foldSeries(sites(6))).toEqual({ named: sites(5), rest: ['site 6'] });
    const nine = foldSeries(sites(9));
    expect(nine.named).toEqual(sites(5));
    expect(nine.rest).toEqual(['site 6', 'site 7', 'site 8', 'site 9']);
  });
});

describe('chart markers on a narrow chart', () => {
  const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);

  it('counts how many buckets one marker covers', () => {
    expect(bucketsPerMarker(0, 30, 18)).toBe(1);
    expect(bucketsPerMarker(1000, 30, 18)).toBe(1);
    // A 290 px plot gives a day 9.7 px, so an 18 px marker covers 2 days.
    expect(bucketsPerMarker(290, 30, 18)).toBe(2);
    expect(bucketsPerMarker(120, 30, 18)).toBe(5);
  });

  it('merges markers closer than one marker and keeps the others', () => {
    const marked = ['2026-11-04', '2026-11-05', '2026-11-12', '2026-11-26', '2026-11-27'];
    expect(clusterBuckets(marked, days, 1)).toEqual(marked.map((b) => [b]));
    expect(clusterBuckets(marked, days, 2)).toEqual([['2026-11-04', '2026-11-05'], ['2026-11-12'], ['2026-11-26', '2026-11-27']]);
    // The groups sit at least `per` buckets apart, whatever the input order.
    const groups = clusterBuckets([...marked].reverse(), days, 3);
    const firsts = groups.map((g) => days.indexOf(g[0]));
    for (let i = 1; i < firsts.length; i++) expect(firsts[i] - firsts[i - 1]).toBeGreaterThanOrEqual(3);
    expect(groups.flat().sort()).toEqual([...marked].sort());
  });

  it('keeps avatars apart, best day first', () => {
    const ranked = ['2026-11-10', '2026-11-11', '2026-11-09', '2026-11-20', '2026-11-21'];
    expect(spreadBuckets(ranked, days, 1)).toEqual(ranked);
    expect(spreadBuckets(ranked, days, 3)).toEqual(['2026-11-10', '2026-11-20']);
  });

  it('draws merged note markers from the Overview chart', () => {
    const notes = read('src/dashboard/components/ChartNotes.tsx');
    expect(notes).toContain('clusterBuckets(');
    expect(read('src/dashboard/components/OverviewCard.tsx')).toContain('spreadBuckets(');
  });
});

describe('section strip scroll', () => {
  // A 358 px strip over 900 px of tabs. The arrows and their fade cover STRIP_FADE px at each end that has one.
  const at = (scrollLeft: number, left: number, width = 90) => stripScrollFor(scrollLeft, 358, 900, left, width);

  it('leaves a tab that is already clear where it is', () => {
    expect(at(0, 10)).toBe(0);
    expect(at(200, 200 + STRIP_FADE)).toBe(200);
    expect(at(200, 200 + 358 - STRIP_FADE - 90)).toBe(200);
  });

  it('moves a tab under the left arrow clear of it', () => {
    // Half behind the left arrow and its fade: the tab goes to 72 px from the edge.
    expect(at(300, 310)).toBe(310 - STRIP_FADE);
    expect(at(300, 300 + 20)).toBe(320 - STRIP_FADE);
  });

  it('moves a tab hidden to the right into view and clamps to the strip', () => {
    expect(at(0, 500)).toBe(500 - STRIP_FADE);
    // Near the end the strip cannot scroll further; with no arrow on the right the last tab sits at the edge.
    expect(at(0, 850)).toBe(900 - 358);
    expect(at(542, 850)).toBe(542);
  });

  it('never scrolls below the start', () => {
    expect(at(100, 30)).toBe(0);
  });
});

describe('the dashboard layout', () => {
  it('stacks the breakdown cards in two columns instead of stretching them to one row height', () => {
    const src = read('src/dashboard/pages/Dashboard.tsx');
    expect(src).toContain('lg:items-start');
    expect(src).toContain('lg:flex lg:min-w-0 lg:flex-col');
  });
});

describe('the site icon', () => {
  it('reads a 204 from /api/favicon as no icon, and a 404 for a name that is no domain', () => {
    const src = read('src/dashboard/components/Icons.tsx');
    expect(src).toMatch(/status === 204 \|\| status === 404/);
    expect(src).toContain('rememberMiss(host)');
  });
});
