// UX round 1, lane A: the app shell. The section row puts what does not fit into a More menu instead of cutting it
// off, the command palette finds Settings groups and does not match loose letters, and no page uses the browser's
// confirm() any more.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Site } from '../src/dashboard/lib/api';
import { ALL_VIEWS, SECTION_GROUPS, sectionState, type View } from '../src/dashboard/lib/sections';
import { fitSections } from '../src/dashboard/components/Toolbar';
import { rankItem } from '../src/dashboard/components/CommandPalette';
import { isPro } from '../src/dashboard/lib/pro';

const ROOT = path.resolve(__dirname, '..');
const site = (fields: Partial<Site> = {}): Site => ({ id: 's1', name: 'Shop', domain: 'shop.example.com', ...fields }) as Site;
const webOnly = site();

/** Every tab 80 px, every group name 60 px, More 60 px: 17 tabs are 1360 px plus 4 group gaps. */
const tabs = Object.fromEntries(ALL_VIEWS.map((v) => [v, 80]));
const names = Object.fromEntries(SECTION_GROUPS.map((g) => [g.id, 60]));
const fit = (view: View, room: number, s = webOnly) => fitSections(s, view, room, tabs, names, 60, true);

describe('section row fit', () => {
  it('shows every tab, with group names when they fit too', () => {
    expect(fit('overview', 2000)).toEqual({ shown: null, labels: true });
    expect(fit('overview', 1430)).toEqual({ shown: null, labels: false });
  });

  it('keeps the open section and moves the rest into More in row order, set-up sections first', () => {
    const r = fit('appstore', 600);
    expect(r.shown).toContain('appstore');
    // What is shown fits next to the More button.
    expect(r.shown!.length * 80 + 60).toBeLessThanOrEqual(600);
    // On a Pro build some sections are muted for a website without an app: none of those is shown while a set-up one is hidden.
    if (isPro) {
      const hidden = ALL_VIEWS.filter((v) => !r.shown!.includes(v));
      const mutedShown = r.shown!.filter((v) => v !== 'appstore' && sectionState(webOnly, v).muted);
      if (mutedShown.length) expect(hidden.every((v) => sectionState(webOnly, v).muted)).toBe(true);
    }
    // The row keeps the order of the full row.
    expect(r.shown).toEqual(ALL_VIEWS.filter((v) => r.shown!.includes(v)));
  });

  it('always keeps the open section, even on the narrowest phone', () => {
    for (const v of ALL_VIEWS) expect(fit(v, 100).shown).toEqual([v]);
  });
});

describe('command palette matching', () => {
  const row = (label: string, extra: { keywords?: string; hint?: string; group?: string } = {}) => ({ label, group: 'Results', ...extra });
  it('does not match a name that only shares its first letters (M8: "mateo" found Meta ads)', () => {
    expect(rankItem(row('Meta ads'), 'mateo')).toBe(-1);
    expect(rankItem(row('Mail'), 'mateo')).toBe(-1);
    expect(rankItem(row('Last 12 months'), 'mateo')).toBe(-1);
  });
  it('finds a Settings group by the words people type for it', () => {
    expect(rankItem(row('Agents and API', { keywords: 'settings api key keys token mcp' }), 'api key')).toBeGreaterThanOrEqual(0);
    expect(rankItem(row('Payments', { keywords: 'settings Stripe Dodo Payments' }), 'stripe')).toBeGreaterThanOrEqual(0);
    expect(rankItem(row('Last 7 days'), '7 days')).toBe(1);
  });
  it('ranks a label that starts with the text above one that only contains it', () => {
    expect(rankItem(row('Subscriptions'), 'sub')).toBeLessThan(rankItem(row('Paid overview', { keywords: 'subscriptions' }), 'sub'));
  });
});

describe('confirm dialogs', () => {
  const files = (dir: string): string[] =>
    fs.existsSync(dir)
      ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []))
      : [];
  it("never calls the browser's confirm(); every question uses the app's dialog (M16, P19)", () => {
    const offenders = [...files(path.join(ROOT, 'src/dashboard')), ...files(path.join(ROOT, 'pro/dashboard'))].filter((f) =>
      /(^|[^\w.])confirm\(|window\.confirm\(/.test(fs.readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => path.relative(ROOT, f))).toEqual([]);
  });
});

describe('page landmarks', () => {
  it('has one main landmark, in the shell, and a skip link first', () => {
    const app = fs.readFileSync(path.join(ROOT, 'src/dashboard/App.tsx'), 'utf8');
    expect(app).toContain('<main>');
    expect(app).toMatch(/<SkipLink \/>\s*<Page/);
    const pages = ['src/dashboard/pages', 'pro/dashboard/pages'].flatMap((d) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).map((f) => path.join(ROOT, d, f)) : []));
    for (const f of pages) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/<main\b/);
  });
});
