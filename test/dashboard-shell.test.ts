// UX round 1, lane A: the app shell. The section row puts what does not fit into a More menu instead of cutting it
// off, the command palette finds Settings groups and does not match loose letters, and no page uses the browser's
// confirm() any more.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Site } from '../src/dashboard/lib/api';
import { ALL_VIEWS, INNER_VIEWS, sectionState, type View } from '../src/dashboard/lib/sections';
import { rankItem } from '../src/dashboard/components/CommandPalette';
import { isPro } from '../src/dashboard/lib/pro';
import { periodStep } from '../src/dashboard/components/shell/period';

const ROOT = path.resolve(__dirname, '..');
const site = (fields: Partial<Site> = {}): Site => ({ id: 's1', name: 'Shop', domain: 'shop.example.com', ...fields }) as Site;
const webOnly = site();

// The section row with its More menu gave way to the product page's lens tabs (test/product-lenses.test.ts).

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

describe('command palette inner views (UX round 3, M9)', () => {
  const row = (v: (typeof INNER_VIEWS)[number]) => ({ label: v.label, keywords: v.keywords, group: 'Results' });
  it('finds a page inside a section by its name', () => {
    const find = (needle: string) => INNER_VIEWS.filter((v) => rankItem(row(v), needle) >= 0).map((v) => v.label);
    expect(find('retention')).toEqual(expect.arrayContaining(['People retention', 'Subscription cohorts']));
    expect(find('cohort')).toContain('Subscription cohorts');
    expect(find('paths')).toContain('Content paths');
  });
  it('points each view at a section of its own', () => {
    for (const v of INNER_VIEWS) expect(ALL_VIEWS).toContain(v.view);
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
    // The skip link comes before the shell (sidebar and top bar), so it is the first Tab stop.
    expect(app.indexOf('<SkipLink />')).toBeGreaterThan(-1);
    expect(app.indexOf('<SkipLink />')).toBeLessThan(app.indexOf('<Shell path={path}>{page}</Shell>'));
    const pages = ['src/dashboard/pages', 'pro/dashboard/pages'].flatMap((d) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).map((f) => path.join(ROOT, d, f)) : []));
    for (const f of pages) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/<main\b/);
  });
});

// UX round 2, lane A: finishing the shell.
describe('round 2 shell', () => {
  it('names the Paid overview in full, so the row never has two "Overview" tabs (M2, P13)', async () => {
    const { SECTION_SHORT_LABELS } = await import('../src/dashboard/lib/sections');
    const shown = Object.values(SECTION_SHORT_LABELS);
    expect(shown.filter((l) => l === 'Overview')).toHaveLength(1);
    expect(SECTION_SHORT_LABELS.paid).toBe('Paid overview');
  });

  it('says why a web section is off on an app-only site, and an app section on a website (J9)', () => {
    if (!isPro) return;
    const app = site({ domain: 'app.invalid', app_bundle_id: 'com.example.app' });
    for (const v of ['recordings', 'errors', 'content', 'seo', 'ai'] as View[]) expect(sectionState(app, v).setup?.short).toBe('Needs a website');
    for (const v of ['app', 'aso', 'appstore', 'asa'] as View[]) expect(sectionState(webOnly, v).setup?.short).toBe('Needs an app');
  });

  it('gives every page its own tab title (P6)', async () => {
    const { pageTitle } = await import('../src/dashboard/lib/title');
    expect(pageTitle('Content', 'ShipKit')).toBe('Content, ShipKit · FounderData');
    expect(pageTitle('Settings', undefined)).toBe('Settings · FounderData');
    expect(pageTitle()).toBe('FounderData');
  });

  it('titles a confirm dialog with its question (P16)', async () => {
    const { splitQuestion } = await import('../src/dashboard/components/ui/Confirm');
    expect(splitQuestion('Delete Pricing test? The visits keep their version.')).toEqual({ title: 'Delete Pricing test?', body: 'The visits keep their version.' });
    expect(splitQuestion('Discard this reply?')).toEqual({ title: 'Discard this reply?', body: '' });
    expect(splitQuestion('Hero runs on the same pages. Visitors will be in both. Start Pricing anyway?')).toEqual({
      title: 'Start Pricing anyway?',
      body: 'Hero runs on the same pages. Visitors will be in both.',
    });
    expect(splitQuestion('Nothing to ask here.')).toEqual({ title: null, body: 'Nothing to ask here.' });
  });

  it('says which Settings card a search found when the group name does not match (J11: "subs" found Imports)', async () => {
    const { matchedCard } = await import('../src/dashboard/components/CommandPalette');
    const imports = { label: 'Imports', cards: ['Import web traffic', 'Import subscription history', 'Import past Stripe payments'] };
    expect(matchedCard(imports, 'subs')).toBe('Import subscription history');
    expect(matchedCard(imports, 'imp')).toBeNull();
    expect(matchedCard(imports, 'zzz')).toBeNull();
  });

  it('labels the period More button (P7)', () => {
    const period = fs.readFileSync(path.join(ROOT, 'src/dashboard/components/shell/period.tsx'), 'utf8');
    expect(period).toContain("aria-label={onQuick ? 'More periods'");
  });

  it('skips the page cross-fade in a hidden tab and handles a dropped one (P9)', () => {
    const nav = fs.readFileSync(path.join(ROOT, 'src/dashboard/lib/nav.ts'), 'utf8');
    expect(nav).toMatch(/document\.hidden\) return send\(\)/);
    expect(nav).toContain('t?.ready?.catch(ignore)');
  });
});

// Design round 2, core lane: keyboard and error states.
describe('design round 2 fixes', () => {
  const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  it('the palette hint names only the kinds of row it has (Home lists no settings)', async () => {
    const { emptyHint } = await import('../src/dashboard/components/CommandPalette');
    expect(emptyHint([{ id: 'site-a' }, { id: 'p-7d' }, { id: 'go-home' }])).toBe('Try a site name or a period such as 7 days.');
    expect(emptyHint([{ id: 'sec-seo' }, { id: 'set-payments' }, { id: 'p-7d' }])).toBe('Try a site name, a section such as SEO, a setting such as API keys or a period such as 7 days.');
    expect(emptyHint([])).toBe('Try a site name.');
  });

  it('a link with a malformed token reaches its error card, not the loading skeleton', () => {
    const app = read('src/dashboard/App.tsx');
    // Anything after /share/ and /join/ goes to the page; the page decides the token is not one.
    expect(app).toContain('/^\\/share\\/(.*?)\\/*$/');
    expect(app).toContain('/^\\/join\\/(.*?)\\/*$/');
    expect(read('src/dashboard/pages/Join.tsx')).toContain('const TOKEN = /^[0-9a-f]{64}$/');
    expect(read('src/dashboard/pages/SharePage.tsx')).toContain('const malformed = !/^[\\w-]+$/.test(token)');
  });

  it('every Dropdown panel is a menu or a dialog, and its rows carry the matching roles', () => {
    const toolbar = read('src/dashboard/components/Toolbar.tsx');
    expect(toolbar).toContain('role={popup}');
    expect(toolbar).toContain("'aria-haspopup': popup");
    // The period panel is a menu of radio rows, or a dialog of pressed buttons when it holds the custom range form.
    const period = read('src/dashboard/components/shell/period.tsx');
    expect(period).toContain("role: 'menuitemradio'");
    expect(period).toContain("const popup = extra ? 'dialog' : 'menu'");
    expect(period).toContain("'aria-pressed': period === p.value");
    expect(read('src/dashboard/components/ui/menu.ts')).toContain("addEventListener('focusout'");
  });

  it('a dialog or the palette closed by a press on the backdrop keeps the press from taking focus', () => {
    expect(read('src/dashboard/components/Modal.tsx')).toMatch(/onMouseDown=\{\(e\) => \{\s*e\.preventDefault\(\);\s*onClose\(\);/);
    expect(read('src/dashboard/components/CommandPalette.tsx')).toMatch(/onMouseDown=\{\(e\) => \{\s*e\.preventDefault\(\);\s*setOpen\(false\);/);
  });
});

describe('the period arrows on a page without a product (All apps, the Brief)', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  it('has no next period when the period ends today', () => {
    for (const q of ['', '?period=7d', '?period=30d', '?period=90d']) expect(periodStep(q, 1, 'UTC', now)).toBeNull();
    expect(periodStep('?period=7d', 1, 'Asia/Bangkok', now)).toBeNull();
  });
  it('steps back by a whole period and forward again from there', () => {
    const back = periodStep('?period=30d', -1, 'UTC', now);
    expect(back).toMatchObject({ period: 'custom' });
    const q = `?period=custom&from=${back!.from}&to=${back!.to}`;
    expect(periodStep(q, 1, 'UTC', now)).not.toBeNull();
  });
});

describe('the Copy button of a code block', () => {
  it('says Copied only after the browser copied, and tells the person when it could not', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/dashboard/components/Code.tsx'), 'utf8');
    expect(src).toContain('if (!navigator.clipboard) return failed();');
    expect(src.indexOf('writeText(children).then(')).toBeLessThan(src.indexOf('setCopied(true)'));
    expect(src).toContain('Copying did not work in this browser');
  });
});
