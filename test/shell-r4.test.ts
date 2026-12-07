import fs from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BreakableWords } from '../src/dashboard/components/ui/Breakable';
import { AuthNotice } from '../src/dashboard/components/ui/AuthShell';
import { EmptyState } from '../src/dashboard/components/ui/EmptyState';
import { NameCount, SITE_NAME_MAX } from '../src/dashboard/components/setup/kit';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// UX round 4, lane A: dialogs, forms, the shell and tap targets.
describe('round 4 dialogs, forms and shell', () => {
  it('renders every dialog into document.body, so a transformed card cannot clip it (M1, P5)', () => {
    const modal = read('src/dashboard/components/Modal.tsx');
    expect(modal).toContain('createPortal(');
    expect(modal).toContain('document.body,');
    // A confirm over a dialog answers Escape alone: only the newest dialog handles keys.
    expect(modal).toContain('if (stack[stack.length - 1] !== me) return;');
  });

  it('asks before deleting a chart note and waits while one is added (M2, M3)', () => {
    const notes = read('src/dashboard/components/ChartNotes.tsx');
    expect(notes).toContain('await confirmDialog(`Delete the note');
    expect(notes).toMatch(/disabled=\{!text\.trim\(\) \|\| !when \|\| adding\}/);
    // While it saves, the button shows a spinner and the verb (docs/DESIGN.md, States every control has).
    expect(notes).toMatch(/\{adding \? \(\s*<>\s*<Spinner \/> Adding\s*<\/>\s*\) : \(\s*'Add note'\s*\)\}/);
  });

  it('keeps a command whole between spaces (J14)', () => {
    const html = renderToStaticMarkup(h('code', null, h(BreakableWords, { text: 'node scripts/wrangler.mjs secret put CLOUDFLARE_API_TOKEN' })));
    // Five words, each an inline block, with the spaces between them as text.
    expect(html.match(/<span class="inline-block max-w-full">/g)).toHaveLength(5);
    expect(html).toContain('</span> <span');
    expect(read('src/dashboard/components/Code.tsx')).toContain('<BreakableWords text={children} />');
    expect(read('src/dashboard/components/setup/kit.tsx')).toContain('<BreakableWords text={value} />');
  });

  it('shows the site name limit as the name nears it (J8)', () => {
    expect(SITE_NAME_MAX).toBe(100);
    expect(renderToStaticMarkup(h(NameCount, { length: 40 }))).toBe('');
    expect(renderToStaticMarkup(h(NameCount, { length: 95 }))).toContain('95 of 100 characters');
    // The Worker keeps the first 100 characters on create and on edit.
    expect(read('src/worker/index.ts').match(/\.slice\(0, 100\)/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps the product header buttons on the first row with a long product name (J8)', () => {
    // The name block takes the room that is left and truncates the name; Plan and Settings never shrink.
    const header = read('src/dashboard/components/product/ProductHeader.tsx');
    expect(header).toContain('<div className="flex min-w-0 flex-1 items-center gap-3">');
    expect(header).toContain('<ProductSwitcher siteId={site.id} name={site.name} rows={rows} />');
    // The name is the switcher's button: it can shrink, and the name inside it truncates.
    const switcher = read('src/dashboard/components/product/ProductSwitcher.tsx');
    // The cap gives back the 12 px of its -mx-1.5, or every name wider than the line under it cuts off.
    expect(switcher).toContain('-mx-1.5 flex min-w-0 max-w-[calc(100%+0.75rem)] items-center');
    expect(switcher).toContain('<span className="truncate text-[26px]');
    expect(header).toContain('<div className="flex shrink-0 items-center gap-1">');
  });

  it('gives the revoked share page an h1 (P10)', () => {
    // The revoked page uses the sign-in frame's notice, whose title is the page's h1.
    expect(renderToStaticMarkup(h(EmptyState, { title: 'This share link does not work', heading: 'h1' }))).toContain('<h1');
    expect(renderToStaticMarkup(h(AuthNotice, { icon: null, title: 'This share link does not work' }))).toContain('<h1');
    expect(read('src/dashboard/pages/SharePage.tsx')).toContain('<AuthNotice icon={BrokenLinkGlyph} title="This share link does not work">');
  });

  it('names every Revoke button after what it revokes (M14)', () => {
    for (const f of ['src/dashboard/components/ApiKeys.tsx', 'src/dashboard/components/setup/Sections.tsx', 'src/dashboard/components/ShareSection.tsx']) {
      const src = read(f);
      const visible = src.match(/^\s*Revoke$/gm)?.length ?? 0;
      const named = src.match(/aria-label=\{[^}]*Revoke/g)?.length ?? 0;
      expect(named, f).toBe(visible);
    }
  });

  it('gives a tab row one Tab stop and arrow keys (P16)', () => {
    const tabs = read('src/dashboard/components/ui/Tabs.tsx');
    expect(tabs).toContain('t.tabIndex = t === on ? 0 : -1');
    expect(tabs).toMatch(/'Home' \? 0 : e\.key === 'End'/);
  });

  it('keeps what was typed while the palette loads (M9)', () => {
    expect(read('src/dashboard/App.tsx')).toContain("new CustomEvent('fd:palette', { detail: typed() })");
    // No reset in a later effect that would wipe the first letters.
    expect(read('src/dashboard/components/CommandPalette.tsx')).not.toMatch(/if \(open\) \{\s*setText\(''\)/);
  });

  it('makes fields 40 px below lg and theme menu rows 40 px on a phone (J4, J6)', () => {
    expect(read('src/dashboard/styles.css')).toMatch(/@media \(max-width: 1023px\) \{\s*\.input \{ min-height: 40px; \}/);
    // Theme rows are the shared .menu-item, which is 44 px tall below lg.
    expect(read('src/dashboard/components/ThemeToggle.tsx')).toContain('className="menu-item"');
    expect(read('src/dashboard/styles.css')).toMatch(/@media \(max-width: 1023px\) \{ \.menu-item \{ min-height: 44px; \} \}/);
  });
});
