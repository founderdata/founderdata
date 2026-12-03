import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { useMenu } from './menu';
import { isViewer } from '../../lib/api';
import { SITE_FRAME } from '../../lib/layout';
import { navigate } from '../../lib/nav';
import { isPro, proUi } from '../../lib/pro';
import { matchRoute, warmRoute } from '../../lib/routes';
import { LogoMark } from '../Logo';
import { ProSlot } from '../ProSlot';
import { CONTENT_ID } from './StickyBar';

/**
 * The one header every signed-in page renders (components/Header.tsx wraps it with the real buttons; the loading
 * skeleton, RouteFallback, renders it with stand-ins of the same size). docs/DESIGN.md, "Header", is the contract:
 *
 * - The bar row is 56 px below lg and 64 px from lg up, on every page. It holds, left to right, the logo, the nav, the
 *   `controls` slot and the right cluster. The logo, the nav and the right cluster never depend on the page, so they
 *   sit in the same place on every route (`data-header="logo|nav|right"`, which test scripts measure).
 * - `controls` (a period, a time window) takes the room between the nav and the right cluster and aligns right. A page
 *   without controls leaves the room empty; nothing else moves. Below lg the controls get a row of their own.
 * - The page row under the bar is 48 px tall and holds `context` (a site switcher, a breadcrumb; 240 px from lg),
 *   `tabs` (a site's section row) and `aside` (the online count; 104 px from lg, kept empty when there is none). A page
 *   without them has no page row. Below lg the rows stack as context, tabs, controls, so the section row sits right
 *   under the switcher whether or not the page has controls.
 * - Scrolling changes the backing and the hairline only: the bar stays at the top at every width.
 */

export type NavKey = 'sites' | 'needsYou' | 'dashboards' | 'apps' | 'mail' | 'live';

interface NavItem {
  key: NavKey;
  label: string;
  to: string;
}

/**
 * The nav, in its one order. It depends on the edition and the role only, never on the page, so it has the same width
 * on every route. Notifications lives in the account menu: it is a setting (where alerts go), not a place to read.
 */
export function navItems(viewer = isViewer()): NavItem[] {
  return [
    { key: 'sites', label: 'Sites', to: '/' },
    // Needs you (FounderData Pro): the owner's open cards. A core build has no such page.
    ...(isPro && !viewer && proUi?.slots.needsYouPage ? [{ key: 'needsYou' as const, label: 'Needs you', to: '/needs-you' }] : []),
    // Custom dashboards (FounderData Pro): first level, so a person finds them from any page in the same spot.
    ...(isPro ? [{ key: 'dashboards' as const, label: 'Dashboards', to: '/dashboards' }] : []),
    { key: 'apps', label: 'Apps', to: '/apps' },
    ...(isPro && !viewer ? [{ key: 'mail' as const, label: 'Mail', to: '/mail' }] : []),
    { key: 'live', label: 'Live', to: '/live' },
  ];
}

/** The nav entry a path belongs to: every site page counts as Sites. Notifications and share links mark none. */
export function navKeyOf(path: string): NavKey | null {
  if (/^\/(share|join)\//.test(path)) return null;
  const r = matchRoute(path);
  switch (r.page) {
    case 'home':
    case 'dashboard':
    case 'settings':
    case 'notFound':
      return 'sites';
    case 'apps':
      return 'apps';
    case 'mail':
      return 'mail';
    case 'needsYou':
      return 'needsYou';
    case 'dashboards':
      return 'dashboards';
    case 'live':
      return 'live';
    default:
      return null;
  }
}

const go = (to: string) => (e: MouseEvent) => {
  // A new tab or window keeps the browser's own behavior.
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigate(to);
};

/** A nav entry from lg up: a 36 px pill with a 40 px hit area, quiet until hovered, tinted when current. */
export const NAV_LINK =
  'fd-hit inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium text-stone-500 transition-colors duration-fast hover:bg-ink/[0.05] hover:text-ink aria-[current=page]:bg-ink/[0.06] aria-[current=page]:text-ink';
/** A count (Needs you's open cards, Mail's unread threads) sits on the pill's corner, so the pill is as wide with a count as without one. */
const COUNT_ON_CORNER = '[&>span]:absolute [&>span]:-right-1 [&>span]:-top-0.5';
/** Nav entries whose link is a Pro slot that adds a count (pro/dashboard/index.ts `slots`). */
const COUNTED: Partial<Record<NavKey, string>> = { needsYou: 'needsYouLink', mail: 'mailLink' };
/** A square icon button in the bar: 40 px on a phone, 36 px from sm up. */
export const BAR_ICON = 'h-10 w-10 sm:h-9 sm:w-9';

function LiveMark() {
  return <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand shadow-[0_0_0_3px_rgb(var(--brand)/0.18)]" aria-hidden="true" />;
}

function NavLinks({ current, skeleton }: { current: NavKey | null; skeleton: boolean }) {
  return (
    <>
      {navItems().map((n) => {
        const on = n.key === current;
        const slot = COUNTED[n.key];
        if (slot) {
          const cls = `${NAV_LINK} ${COUNT_ON_CORNER}`;
          const stand = (
            <a href={n.to} className={cls} aria-current={on ? 'page' : undefined} onClick={go(n.to)} onMouseEnter={() => warmRoute(n.to, '', true)} onFocus={() => warmRoute(n.to, '', true)}>
              {n.label}
            </a>
          );
          // Pro's link adds the count when its code and the count arrive; until then the plain link holds its place,
          // and without the slot (an older Pro) the plain link stays.
          return skeleton ? (
            <span key={n.key} className="contents">
              {stand}
            </span>
          ) : (
            <ProSlot key={n.key} name={slot} current={on} className={cls} loading={stand} fallback={stand} />
          );
        }
        return (
          <a
            key={n.key}
            href={n.to}
            className={NAV_LINK}
            aria-current={on ? 'page' : undefined}
            onClick={go(n.to)}
            onMouseEnter={() => warmRoute(n.to, '', true)}
            onFocus={() => warmRoute(n.to, '', true)}
          >
            {n.key === 'live' && <LiveMark />}
            {n.label}
          </a>
        );
      })}
    </>
  );
}

/** Below lg the nav is one button that opens the same list, in the same order. */
function NavMenu({ current }: { current: NavKey | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Arrow keys, Escape back to the button, a press outside closes (ui/menu.ts).
  const { close } = useMenu(open, setOpen, ref);
  const items = navItems();
  return (
    <div ref={ref} className="relative flex">
      <button
        type="button"
        className={`btn-ghost ${BAR_ICON} rounded-full px-0 text-stone-600`}
        aria-label="Pages"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Pages"
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
          <path d="M4 8h16M4 16h16" />
        </svg>
      </button>
      {open && (
        <div role="menu" aria-label="Pages" className="menu pop-in absolute left-0 top-full z-50 mt-2 w-60 origin-top-left">
          {items.map((n) => (
            <a
              key={n.key}
              role="menuitem"
              href={n.to}
              aria-current={n.key === current ? 'page' : undefined}
              className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-3 text-[15px] font-medium text-stone-600 outline-none transition-colors duration-fast hover:bg-ink/[0.05] hover:text-ink focus-visible:bg-ink/[0.05] aria-[current=page]:bg-ink/[0.06] aria-[current=page]:text-ink"
              onClick={(e) => {
                close();
                go(n.to)(e);
              }}
            >
              {n.key === 'live' && <LiveMark />}
              {n.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/** The mark, and from xl up the word mark: the way home from every page. */
function BarLogo({ link }: { link: boolean }) {
  const inner = (
    <>
      <LogoMark size={28} className="rounded-[22%] shadow-[0_0_0_1px_rgb(255_255_255/0.06)] transition-transform dark:shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_0_14px_-2px_rgb(var(--brand)/0.25)] duration-base ease-spring group-hover/home:scale-105" />
      <span className="hidden text-[16px] font-[560] tracking-[-0.02em] xl:inline">FounderData</span>
    </>
  );
  const cls = 'fd-hit group/home flex h-10 shrink-0 items-center gap-2 rounded-field';
  if (!link)
    return (
      <span data-header="logo" className={cls}>
        {inner}
      </span>
    );
  return (
    <a data-header="logo" href="/" onClick={go('/')} className={cls} aria-label="FounderData home: all sites and apps" title="All sites and apps">
      {inner}
    </a>
  );
}

/** The right cluster's stand-ins while a page's code loads: three buttons of the real size. */
export function RightSkeleton() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <span key={i} className={`${BAR_ICON} rounded-full bg-ink/[0.05]`} aria-hidden="true" />
      ))}
    </>
  );
}

export function AppBar({
  right,
  controls,
  context,
  tabs,
  aside,
  current,
  nav = true,
  skeleton = false,
}: {
  /** The right cluster: Search, Theme and the account menu (components/Header.tsx). */
  right: ReactNode;
  /** Page controls in the bar (a period). Below lg they move to a row of their own under the bar. */
  controls?: ReactNode;
  /** The page row's left part: a site switcher or a breadcrumb. */
  context?: ReactNode;
  /** The page row's tabs: a site's section row. */
  tabs?: ReactNode;
  /** The page row's right end from lg up: a small status (online now). */
  aside?: ReactNode;
  /** The nav entry to mark; by default the one the address belongs to. */
  current?: NavKey | null;
  /** False on a page for people without a session (a share link): no nav, and the logo is not a link. */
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
  const mark = current === undefined ? navKeyOf(typeof window === 'undefined' ? '/' : window.location.pathname) : current;
  const row = !!(context || tabs || aside);
  return (
    <>
      <header
        ref={head}
        data-appbar=""
        data-stuck={stuck || undefined}
        data-split={row && tabs ? '' : undefined}
        className="group/bar sticky top-0 z-40 mx-[calc(50%-50vw)] px-4 sm:px-6"
      >
        <div aria-hidden="true" className="fd-bar-backing pointer-events-none absolute inset-0 border-b border-transparent bg-paper transition-[border-color,background-color] duration-base" />
        <div className={`relative mx-auto flex h-14 items-center gap-1.5 lg:h-16 lg:gap-3 ${SITE_FRAME}`}>
          <BarLogo link={nav} />
          {nav && (
            <>
              <nav data-header="nav" aria-label="Main" className="hidden shrink-0 items-center gap-0.5 lg:ml-3 lg:flex">
                <NavLinks current={mark} skeleton={skeleton} />
              </nav>
              <div data-header="nav" className="flex shrink-0 lg:hidden">
                {skeleton ? <span className={`${BAR_ICON} rounded-full`} aria-hidden="true" /> : <NavMenu current={mark} />}
              </div>
            </>
          )}
          {/* The controls slot: the room between the nav and the right cluster, reserved whether or not it is used. */}
          <div data-slot="controls" className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
            {controls && <div className="hidden min-w-0 items-center justify-end gap-1.5 lg:flex">{controls}</div>}
          </div>
          <div data-header="right" className="flex shrink-0 items-center gap-1.5">
            {right}
          </div>
        </div>
      </header>
      {(row || controls) && (
        <div
          data-pagerow=""
          data-stuck={stuck || undefined}
          data-pin={tabs ? '' : undefined}
          className={`fd-pagerow relative z-30 mx-[calc(50%-50vw)] px-4 sm:px-6 ${row ? '' : 'lg:hidden'}`}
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
