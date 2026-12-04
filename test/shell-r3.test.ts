import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fmtDayRange } from '../src/dashboard/lib/format';
import { ACCOUNT_PAGE, PAGE_COLUMN, SITE_FRAME, SITE_PAGE } from '../src/dashboard/lib/layout';
import { SECTION_SHORT_LABELS } from '../src/dashboard/lib/sections';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// UX round 3, lane A: the shell, the light theme and tap targets.
describe('round 3 shell', () => {
  it('labels a custom range like the chart axis, not in ISO (M8)', () => {
    expect(fmtDayRange('2026-11-10', '2026-11-16', '2026')).toBe('Nov 10 to 16');
    expect(fmtDayRange('2026-10-28', '2026-11-03', '2026')).toBe('Oct 28 to Nov 3');
    expect(fmtDayRange('2026-11-10', '2026-11-10', '2026')).toBe('Nov 10');
    expect(fmtDayRange('2025-12-28', '2026-01-03', '2026')).toBe('Dec 28, 2025 to Jan 3, 2026');
    expect(fmtDayRange('2025-03-01', '2025-03-07', '2026')).toBe('Mar 1, 2025 to Mar 7, 2025');
  });

  it('names Meta ads and Apple Search Ads in full in the section row (M15)', () => {
    expect(SECTION_SHORT_LABELS.ads).toBe('Meta ads');
    expect(SECTION_SHORT_LABELS.asa).toBe('Apple Search Ads');
  });

  it('gives every page one column, so the header and the logo do not move between pages (M10, J9)', () => {
    expect(SITE_PAGE.startsWith(PAGE_COLUMN)).toBe(true);
    expect(ACCOUNT_PAGE.startsWith(PAGE_COLUMN)).toBe(true);
    // Every header is the shared bar, and the bar lines its contents up with the page column.
    for (const f of ['src/dashboard/components/home/HomeHeader.tsx', 'src/dashboard/components/home/PageBar.tsx', 'src/dashboard/pages/Settings.tsx', 'src/dashboard/components/Toolbar.tsx']) {
      expect(read(f)).toMatch(/<Header\b/);
    }
    expect(read('src/dashboard/components/ui/AppBar.tsx')).toContain('${SITE_FRAME}');
    expect(SITE_FRAME).toContain('max-w-[1192px]');
    // The Pro pages are checked when pro/ is there (a core checkout has none).
    const pages = ['src/dashboard/pages/Home.tsx', 'src/dashboard/pages/Notifications.tsx', 'pro/dashboard/pages/Mail.tsx', 'pro/dashboard/pages/NeedsYou.tsx', 'pro/dashboard/pages/Apps.tsx', 'pro/dashboard/pages/Dashboards.tsx'];
    for (const f of pages.filter((f) => fs.existsSync(path.resolve(__dirname, '..', f)))) {
      expect(read(f)).not.toMatch(/mx-auto max-w-(6xl|7xl)/);
    }
  });

  it('has one h1 on Settings (M7)', () => {
    expect(read('src/dashboard/pages/Settings.tsx').match(/<h1\b/g)).toHaveLength(1);
  });

  it('names the tab strip arrows (M4)', () => {
    const src = read('src/dashboard/components/ui/ScrollX.tsx');
    expect(src).toContain("'Scroll tabs left'");
    expect(src).toContain("'Scroll tabs right'");
  });

  it('gives buttons, tabs, segments and fd-hit controls a 40 px hit area (J4)', () => {
    const css = read('src/dashboard/styles.css');
    expect(css).toMatch(/\.fd-hit::after, \.btn::after, \.btn-dark::after, \.btn-ghost::after, \.btn-xs::after, \.tab::after, \.seg button::after \{[^}]*width: max\(100%, 40px\);\s*height: max\(100%, 40px\);/);
    for (const f of ['src/dashboard/components/ExportButton.tsx', 'src/dashboard/components/InfoTip.tsx', 'src/dashboard/components/Panel.tsx']) expect(read(f)).toMatch(/fd-hit|btn-xs/);
  });

  it('keeps series text at 4.5:1 in both themes: text-revenue and text-visitors use the text shades (P1)', () => {
    const tw = read('tailwind.config.js');
    expect(tw).toContain("textColor: { revenue: v('revenue-text'), visitors: v('visitors-text'), agent: v('agent-text') }");
    const css = read('src/dashboard/styles.css');
    expect(css.match(/--visitors-text: /g)).toHaveLength(2);
  });
});
