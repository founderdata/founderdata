import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SITE_FRAME } from '../../lib/layout';
import { navigate } from '../../lib/nav';
import { LogoMark } from '../Logo';
import { AskIcon } from '../shell/icons';
import { CONTENT_ID } from './StickyBar';

/**
 * The top bar of the content area on every signed-in page (components/Header.tsx wraps it with the real controls; the
 * loading skeleton, RouteFallback, renders it with stand-ins of the same size). docs/DESIGN.md, "Header", is the
 * contract. The sidebar (components/shell) holds the navigation, so the bar holds no nav:
 *
 * - The bar row is 56 px below lg and 60 px from lg up. Left to right: the logo on a phone only (the sidebar has it
 *   from md up), the ask-or-jump bar, the `controls` slot (the period) and the right cluster (Live, and on a phone the
 *   account menu). `data-header="ask|right"` mark the parts layout checks measure.
 * - `controls` takes the room between the ask bar and the right cluster and aligns right. A page's own controls move to
 *   a row of their own below lg; the shared period control (compact on a phone) stays in the bar.
 * - The page row under the bar is 48 px tall and holds `context`, `tabs` and `aside` (a product's lens row). A page
 *   without them has no page row.
 * - Scrolling changes the backing and the hairline only: the bar stays at the top at every width.
 */

export type NavKey = 'sites' | 'needsYou' | 'dashboards' | 'apps' | 'mail' | 'live';

/** A square icon button in the bar: 40 px on a phone, 36 px from sm up. */
export const BAR_ICON = 'h-10 w-10 sm:h-9 sm:w-9';

/** Opens the command palette (App.tsx loads it on the first open). */
export const openPalette = () => window.dispatchEvent(new Event('fd:palette'));

/**
 * The ask-or-jump bar: a field-shaped button that opens the command palette, with its shortcut. On a phone it is a
 * round icon button.
 */
export function AskBar({ skeleton = false }: { skeleton?: boolean }) {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  if (skeleton) return <span data-header="ask" className="h-10 w-10 shrink-0 rounded-full bg-ink/[0.05] sm:h-[38px] sm:w-full sm:max-w-[420px] sm:flex-1" aria-hidden="true" />;
  return (
    <button
      type="button"
      data-header="ask"
      onClick={openPalette}
      aria-label="Ask or jump to a page"
      aria-keyshortcuts="Meta+K Control+K"
      title={`Ask or jump to a page (${mac ? '⌘K' : 'Ctrl K'})`}
      className="fd-ask group/ask flex h-10 w-10 shrink-0 sm:min-w-[180px] sm:shrink items-center justify-center gap-2.5 rounded-full text-stone-500 transition-[background-color,border-color,color] duration-fast hover:text-ink sm:h-[38px] sm:w-full sm:max-w-[420px] sm:flex-1 sm:justify-start sm:pl-4 sm:pr-2"
    >
      <AskIcon size={16} />
      <span className="hidden min-w-0 flex-1 truncate text-left text-[13px] font-normal text-stone-400 group-hover/ask:text-stone-500 sm:block">Ask or jump to a page</span>
      <span className="kbd hidden sm:inline-flex">{mac ? '⌘K' : 'Ctrl K'}</span>
    </button>
  );
}

/** The mark: on a phone, the way to the Brief; on a share link, at every width. */
function BarLogo({ link, always }: { link: boolean; always: boolean }) {
  const cls = `fd-hit h-10 shrink-0 items-center gap-2 rounded-field ${always ? 'flex' : 'flex md:hidden'}`;
  const mark = <LogoMark size={28} className="rounded-[22%] shadow-[0_0_0_1px_rgb(255_255_255/0.06)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.14)]" />;
  if (!link)
    return (
      <span data-header="logo" className={cls}>
        {mark}
        {always && <span className="hidden text-[16px] font-[540] tracking-[-0.02em] sm:inline">FounderData</span>}
      </span>
    );
  return (
    <a
      data-header="logo"
      href="/"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate('/');
      }}
      className={cls}
      aria-label="FounderData: Brief"
    >
      {mark}
    </a>
  );
}

/** The right cluster's stand-ins while a page's code loads. */
export function RightSkeleton() {
  return <span className="h-9 w-10 rounded-full bg-ink/[0.05] sm:w-[92px]" aria-hidden="true" />;
}

export function AppBar({
  right,
  controls,
  period,
  context,
  tabs,
  aside,
  nav = true,
  skeleton = false,
}: {
  /** The right cluster: Live, and on a phone the account menu (components/Header.tsx). */
  right: ReactNode;
  /** A page's own controls. Below lg they move to a row of their own under the bar. */
  controls?: ReactNode;
  /** The shared period control: in the bar at every width (it is compact on a phone). */
  period?: ReactNode;
  /** The page row's left part: a site switcher or a breadcrumb. */
  context?: ReactNode;
  /** The page row's tabs: a site's section row. */
  tabs?: ReactNode;
  /** The page row's right end from lg up: a small status (online now). */
  aside?: ReactNode;
  /** Kept for the pages that still pass it; the sidebar marks the current page now. */
  current?: NavKey | null;
  /** False on a page for people without a session (a share link): no ask bar, and the logo is not a link. */
  nav?: boolean;
  /** Draws the loading skeleton's bar: the same boxes, nothing that loads code. */
  skeleton?: boolean;
}) {
  const [stuck, setStuck] = useState(false);
  const [barH, setBarH] = useState(0);
  const head = useRef<HTMLElement>(null);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setStuck(window.scrollY > 4));
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', on);
    };
  }, []);
  useEffect(() => {
    const el = head.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const row = !!(context || tabs || aside);
  return (
    <>
      <header
        ref={head}
        data-appbar=""
        data-stuck={stuck || undefined}
        data-split={row && tabs ? '' : undefined}
        className="group/bar fd-bleed sticky top-0 z-30 px-4 sm:px-6"
      >
        <div aria-hidden="true" className="fd-bar-backing pointer-events-none absolute inset-0 border-b border-transparent bg-paper transition-[border-color,background-color] duration-base" />
        <div className={`relative mx-auto flex h-14 items-center gap-2 lg:h-[60px] lg:gap-3 ${SITE_FRAME}`}>
          <BarLogo link={nav} always={!nav} />
          {nav && <AskBar skeleton={skeleton} />}
          {/* The controls slot: the room between the ask bar and the right cluster, reserved whether or not it is used. */}
          <div data-slot="controls" className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:min-w-max">
            {controls ? <div className="hidden min-w-0 items-center justify-end gap-1.5 lg:flex">{controls}</div> : period}
          </div>
          <div data-header="right" className="flex shrink-0 items-center gap-1">
            {right}
          </div>
        </div>
      </header>
      {(row || controls) && (
        <div
          data-pagerow=""
          data-stuck={stuck || undefined}
          data-pin={tabs ? '' : undefined}
          className={`fd-pagerow fd-bleed relative z-20 px-4 sm:px-6 ${row ? '' : 'lg:hidden'}`}
          style={barH ? ({ '--fd-bar-h': `${barH}px` } as CSSProperties) : undefined}
        >
          <div aria-hidden="true" className="fd-pagerow-backing pointer-events-none absolute inset-0 border-b border-transparent bg-paper transition-[border-color,background-color] duration-base" />
          <div className={`fd-pagerow-grid relative mx-auto ${SITE_FRAME}`}>
            {/* From lg the context and the aside have fixed widths when there is a section row, so it starts and ends in
                the same place on every site page, whatever the site's name or whether the online count shows. Without
                tabs (Settings, a share link) the context takes the room it needs. */}
            {context && <div className={`fd-area-context flex h-12 min-w-0 items-center gap-2 ${tabs ? 'lg:w-[240px]' : ''}`}>{context}</div>}
            {controls && <div className="fd-area-controls flex h-14 min-w-0 items-center gap-1.5 lg:hidden">{controls}</div>}
            {tabs && <div className="fd-area-tabs flex h-12 min-w-0 items-center">{tabs}</div>}
            {(aside || tabs) && <div className="fd-area-aside hidden h-12 items-center justify-end lg:flex lg:w-[104px]">{aside}</div>}
          </div>
        </div>
      )}
      <div id={CONTENT_ID} tabIndex={-1} className="scroll-mt-40 outline-none" />
    </>
  );
}
