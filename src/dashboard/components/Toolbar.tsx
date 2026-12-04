import { cloneElement, isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import { useMenu } from './ui/menu';
import type { Overview, Query, Site } from '../lib/api';
import { quarterOf, resolveRange } from '../../worker/lib/time';
import { dayInTz } from '../lib/format';
import { Header } from './Header';
import { LiveDot } from './ui/LiveDot';
import type { View } from '../lib/sections';
import { LensNav, ProductHeader } from './product/ProductHeader';
import { PeriodControl } from './shell/period';

export const PERIODS: { value: string; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '24h', label: 'Last 24 hours' },
  { value: '48h', label: 'Last 2 days' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'thisquarter', label: 'This quarter' },
  { value: 'lastquarter', label: 'Last quarter' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
];

/**
 * The first day of the calendar quarter the query shows, or null when it shows something else. A custom range counts
 * when it runs from a quarter's first day to its last day, or to today inside the current quarter.
 */
function shownQuarter(q: Query, today: string): string | null {
  if (q.period === 'thisquarter') return quarterOf(today).from;
  if (q.period === 'lastquarter') return quarterOf(today, -1).from;
  if (q.period !== 'custom' || !q.from || !q.to) return null;
  const quarter = quarterOf(q.from);
  if (q.from !== quarter.from) return null;
  return q.to === quarter.to || (q.to === today && today < quarter.to) ? quarter.from : null;
}

const GRANULARITIES = [
  { value: 'hour', label: 'Hourly', short: 'Hour' },
  { value: 'day', label: 'Daily', short: 'Day' },
  { value: 'week', label: 'Weekly', short: 'Week' },
  { value: 'month', label: 'Monthly', short: 'Month' },
];

/**
 * A trigger and the panel under it. By default the panel is a menu: `role="menu"`, and its rows are `role="menuitem"`
 * (`menuitemradio` with `aria-checked` for a choice among rows). A panel that holds a form (the custom range) is not a
 * menu, so it passes `popup="dialog"` and names itself with `label`; its rows are plain buttons.
 */
export function Dropdown({
  button,
  children,
  align = 'left',
  width = 'min-w-[200px]',
  popup = 'menu',
  label,
}: {
  button: ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  width?: string;
  popup?: 'menu' | 'dialog';
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Focus into the first or chosen row, arrow keys, Tab, Escape back to the trigger, a press outside (ui/menu.ts).
  const { close } = useMenu(open, setOpen, ref);
  const trigger = isValidElement<Record<string, unknown>>(button) ? cloneElement(button, { 'aria-haspopup': popup, 'aria-expanded': open }) : button;
  return (
    <div className="relative flex self-stretch" ref={ref}>
      <div className="flex items-stretch" onClick={() => setOpen((o) => !o)}>
        {trigger}
      </div>
      {open && (
        <div role={popup} aria-label={label} className={`menu pop-in absolute top-full z-40 mt-1.5 max-h-[70vh] overflow-y-auto ${width} ${align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'}`}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

export const Chevron = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-stone-400" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export function itemCls(active: boolean) {
  // The shared .menu-item (styles.css): 44 px tall below lg, 36 px with a mouse. The current row reads in ink.
  return `menu-item ${active ? '!text-ink bg-ink/[0.06]' : ''}`;
}

export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <div className="menu-label" role="presentation">
    {children}
  </div>
);
const MenuSep = () => <div className="menu-sep" role="separator" />;

/** A square icon button in a page header: 40 px on a phone, where a finger taps it, and 36 px from sm up. */
export const HEADER_ICON = 'h-10 w-10 sm:h-9 sm:w-9';

/** Opens the command palette (CommandPalette.tsx listens for it). */
export const openPalette = () => window.dispatchEvent(new Event('fd:palette'));

/** The search box from md up, an icon below. `wideFrom="lg"` keeps the icon to lg, for a header with a long nav. */
export function SearchButton({ wideFrom = 'md' }: { wideFrom?: 'md' | 'lg' | 'never' }) {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  if (wideFrom === 'never')
    // The shared header's icon: the same size on every page, the shortcut in its tooltip.
    return (
      <button className={`btn ${HEADER_ICON} rounded-full px-0 text-stone-500 hover:text-ink`} onClick={openPalette} aria-label="Search" title={`Search (${mac ? '⌘K' : 'Ctrl K'})`} aria-keyshortcuts="Meta+K Control+K">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>
    );
  const lg = wideFrom === 'lg';
  return (
    <button
      className={`btn ${HEADER_ICON} px-0 text-stone-400 hover:text-ink ${lg ? 'lg:w-auto lg:min-w-[150px] lg:justify-between lg:gap-6 lg:px-3' : 'md:w-auto md:min-w-[150px] md:justify-between md:gap-6 md:px-3'}`}
      onClick={openPalette}
      aria-label="Search"
      aria-keyshortcuts="Meta+K Control+K"
    >
      <span className="flex items-center gap-2">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className={`hidden font-normal ${lg ? 'lg:inline' : 'md:inline'}`}>Search</span>
      </span>
      <span className={`kbd hidden ${lg ? 'lg:inline-flex' : 'md:inline-flex'}`}>{mac ? '⌘K' : 'Ctrl K'}</span>
    </button>
  );
}

/** Visitors on the site in the last 5 minutes. Green and pulsing only above 0, or it reads like a live status. */
export function OnlineChip({ count }: { count: number | null }) {
  if (count === null) return null;
  return (
    <span className="hidden h-9 items-center gap-2 px-1.5 text-[13px] text-stone-500 sm:inline-flex" title="Visitors in the last 5 minutes">
      <LiveDot on={count > 0} />
      <span className="tabular-nums"><span className={count > 0 ? 'font-medium text-ink' : ''}>{count}</span> online</span>
    </span>
  );
}

export function Toolbar({
  site,
  q,
  update,
  overview,
  view,
  hidePeriod = false,
}: {
  site: Site;
  /** Unused since products switch in the sidebar; kept so callers need not change. */
  sites?: Site[];
  q: Query;
  update: (p: Partial<Query>) => void;
  overview: Overview | null;
  /** The open section, or null on a page no section owns (an address under /site/<id>/ that has no page). */
  view: View | null;
  /** The SEO tab has its own window (Search Console runs two days behind), so the period and step controls go. */
  hidePeriod?: boolean;
}) {
  const [from, setFrom] = useState(q.from ?? '');
  const [to, setTo] = useState(q.to ?? '');
  // The window the page shows, worked out here the way the server does it, so the arrows work on every section,
  // also the ones that never load the overview.
  const range = overview?.range ?? resolveRange(q, site.timezone, site.created_at);

  const today = dayInTz(Date.now(), site.timezone);
  const quarter = shownQuarter(q, today);
  const granularity = q.granularity ?? range.granularity;

  function shift(dir: -1 | 1) {
    // A quarter steps by a calendar quarter; any other range by its own length.
    if (quarter) {
      const next = quarterOf(quarter, dir);
      if (next.from > today) return;
      if (next.from === quarterOf(today).from) update({ period: 'thisquarter' });
      else if (next.from === quarterOf(today, -1).from) update({ period: 'lastquarter' });
      else update({ period: 'custom', from: next.from, to: next.to });
      return;
    }
    const { from, to } = range;
    const span = Math.max(to - from, 86_400_000);
    const nf = from + dir * span;
    const nt = nf + span - 1;
    if (nf > Date.now()) return;
    update({ period: 'custom', from: dayInTz(nf, site.timezone), to: dayInTz(Math.min(nt, Date.now()), site.timezone) });
  }
  const canForward = range.to < Date.now() - 60_000;
  // The steppers name the period they open. The forward one stays focusable when there is nothing after today, so its
  // tooltip can say why it does nothing (a disabled button shows no tooltip).
  const unit = quarter ? 'quarter' : 'period';
  const arrow = (dir: -1 | 1) => {
    const off = dir === 1 && !canForward;
    const name = off ? `Next ${unit}: this one ends today` : dir === 1 ? `Next ${unit}` : `Previous ${unit}`;
    return (
    <button
      className="btn-ghost hidden w-9 rounded-full px-0 aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:bg-transparent sm:inline-flex"
      onClick={() => !off && shift(dir)}
      aria-disabled={off || undefined}
      aria-label={name}
      title={name}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={dir === 1 ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />
      </svg>
    </button>
    );
  };

  // The app's one period control (components/shell/period.tsx), with what only a product page adds in its More menu:
  // a custom range and the chart's grouping. The arrows beside it step a whole period back or forward.
  const extra = (close: () => void) => (
    <>
      <MenuSep />
      <RangeForm
        from={from}
        to={to}
        today={today}
        setFrom={setFrom}
        setTo={setTo}
        onApply={() => {
          close();
          update({ period: 'custom', from, to, granularity: undefined });
        }}
      />
      <MenuSep />
      <MenuLabel>Group by</MenuLabel>
      <div className="flex gap-1 px-1.5 pb-1.5">
        {GRANULARITIES.map((g) => (
          <button
            key={g.value}
            aria-pressed={granularity === g.value}
            className={`min-h-[40px] flex-1 rounded-full py-1 text-[12px] font-medium transition-colors duration-fast sm:min-h-0 ${granularity === g.value ? 'bg-ink/[0.06] text-ink' : 'text-stone-500 hover:text-ink'}`}
            onClick={() => {
              close();
              update({ granularity: g.value });
            }}
          >
            {g.short}
          </button>
        ))}
      </div>
    </>
  );
  const period = hidePeriod ? null : (
    <div className="flex items-center gap-0.5">
      {arrow(-1)}
      <PeriodControl extra={extra} />
      {arrow(1)}
    </div>
  );

  // The top bar (Header.tsx) holds the period: the shared control, with the extras above. A section with its own window
  // (SEO, the Plan, a setup step) passes hidePeriod and gets no period at all. Under the bar, the product header (name,
  // health, Plan and Settings) and the lens tabs: products switch in the sidebar, so there is no site switcher.
  // Below lg the bar has room for the shared control only (a page's own controls would take a row of their own), so a
  // phone or a tablet gets the shared control with the same range and grouping inside it; the arrows come with a wide
  // screen.
  const wide = useWide();
  return (
    <>
      <Header period={!hidePeriod && !wide} periodExtra={hidePeriod ? undefined : extra} controls={wide ? (period ?? undefined) : undefined} />
      <ProductHeader site={site} view={view} />
      <LensNav site={site} view={view} />
    </>
  );
}

const WIDE = '(min-width: 1024px)';
function useWide() {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}

/** The custom range in the period menu: labelled From and To fields, and Apply only once both make a range. */
function RangeForm({ from, to, today, setFrom, setTo, onApply }: { from: string; to: string; today: string; setFrom: (v: string) => void; setTo: (v: string) => void; onApply: () => void }) {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const backwards = day.test(from) && day.test(to) && to < from;
  const ready = day.test(from) && day.test(to) && !backwards;
  const field = 'grid grid-cols-[44px_minmax(0,1fr)] items-center gap-2';
  return (
    <form
      className="space-y-2 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onApply();
      }}
    >
      <div className="text-[12px] font-medium text-stone-400">Custom range</div>
      <label className={field}>
        <span className="text-[13px] text-stone-500">From</span>
        <input type="date" className="input min-h-[40px] py-1.5 sm:min-h-0" value={from} max={to && day.test(to) ? to : today} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label className={field}>
        <span className="text-[13px] text-stone-500">To</span>
        <input type="date" className="input min-h-[40px] py-1.5 sm:min-h-0" value={to} min={from || undefined} max={today} aria-invalid={backwards || undefined} onChange={(e) => setTo(e.target.value)} />
      </label>
      {!ready && (
        <p className="text-[12px] leading-4 text-stone-400" role={backwards ? 'alert' : undefined}>
          {backwards ? 'The end is before the start.' : 'Pick both dates to apply.'}
        </p>
      )}
      <button className="btn-dark min-h-[40px] w-full sm:min-h-0" disabled={!ready}>
        Apply
      </button>
    </form>
  );
}

/**
 * Width at each end of a tab strip that its arrow and fade cover (styles.css: clear to 28 px, solid at 68 px), plus a
 * margin. A tab must sit between the two to read in full.
 */
export const STRIP_FADE = 72;

/**
 * The scroll position that shows the tab at `left` (width `width`) in full, clear of the arrows. The tab stays where it
 * is when it already is; otherwise it moves to `STRIP_FADE` px from the left edge, or to the strip's start or end when
 * there is no arrow on that side.
 */
export function stripScrollFor(scrollLeft: number, clientWidth: number, scrollWidth: number, left: number, width: number): number {
  const max = Math.max(0, scrollWidth - clientWidth);
  const lo = scrollLeft > 1 ? scrollLeft + STRIP_FADE : scrollLeft;
  const hi = scrollLeft < max - 1 ? scrollLeft + clientWidth - STRIP_FADE : scrollLeft + clientWidth;
  if (left >= lo && left + width <= hi) return scrollLeft;
  return Math.min(max, Math.max(0, left - STRIP_FADE));
}
