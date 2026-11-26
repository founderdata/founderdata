import { warmQuery } from '../lib/prefetch';
import { cloneElement, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useMenu } from './ui/menu';
import { navigate } from '../App';
import type { Overview, Query, Site } from '../lib/api';
import { quarterOf, resolveRange } from '../../worker/lib/time';
import { dayInTz, fmtDayRange } from '../lib/format';
import { SiteIcon } from './Icons';
import { Header } from './Header';
import { Check } from './ThemeToggle';
import { LiveDot } from './ui/LiveDot';
import { SegTrack } from './ui/Segmented';
import { ScrollX } from './ui/ScrollX';
import { isPro } from '../lib/pro';
import { SECTION_GROUPS, SECTION_LABELS, SECTION_SHORT_LABELS, sectionState, sectionUrl, type View } from '../lib/sections';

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

/** "Q3 2026" for the first day of a quarter. */
const quarterName = (from: string) => `Q${Math.floor((Number(from.slice(5, 7)) - 1) / 3) + 1} ${from.slice(0, 4)}`;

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

/** The quick periods on the segmented control; the rest sit in its menu. */
const QUICK = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '12m', label: '12M' },
];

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
  sites,
  q,
  update,
  overview,
  view,
  hidePeriod = false,
}: {
  site: Site;
  sites: Site[];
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
  const label =
    q.period === 'custom' && quarter
      ? quarterName(quarter)
      : q.period === 'custom'
      ? fmtDayRange(q.from ?? today, q.to ?? today, today.slice(0, 4))
      : PERIODS.find((p) => p.value === q.period)?.label ?? 'Last 30 days';
  const quick = QUICK.some((p) => p.value === q.period);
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

  const switcher = (
    // A zero basis keeps a long site name from pushing the section row: the picker takes the room that is left and its
    // name truncates.
    <div className="flex min-w-0 grow basis-0 self-stretch">
      <Dropdown
        width="min-w-[240px]"
        label="Sites and apps"
        button={
          <button className="btn h-10 min-w-0 gap-2 pl-2 pr-3 sm:h-9" aria-label={`Site: ${site.name}. Switch site`}>
            <SiteIcon domain={site.domain} app={!!site.app_bundle_id} size={18} />
            <span className="min-w-0 max-w-[200px] truncate font-semibold">{site.name}</span>
            <Chevron />
          </button>
        }
      >
        {(close) => (
          <>
            <MenuLabel>Sites and apps</MenuLabel>
            {sites.map((s) => (
              <button
                key={s.id}
                role="menuitemradio"
                aria-checked={s.id === site.id}
                className={itemCls(s.id === site.id)}
                onClick={() => {
                  close();
                  navigate(`/site/${s.id}${window.location.search}`);
                }}
              >
                <SiteIcon domain={s.domain} app={!!s.app_bundle_id} size={16} />
                <span className="truncate">{s.name}</span>
                {s.id === site.id && <Check />}
              </button>
            ))}
            <MenuSep />
            <button role="menuitem" className={itemCls(false)} onClick={() => navigate('/')}>
              All sites and apps
            </button>
            <button role="menuitem" className={itemCls(false)} onClick={() => navigate(`/site/${site.id}/settings`)}>
              Settings and install
            </button>
          </>
        )}
      </Dropdown>
      <span className="ml-auto flex items-center lg:hidden">
        <OnlineChip count={overview?.online ?? null} />
      </span>
    </div>
  );

  const period = hidePeriod ? null : (
    <>
      {arrow(-1)}
      <SegTrack className="h-12 min-w-0 flex-1 justify-between sm:h-9 sm:flex-none" label="Period">
        {QUICK.map((p) => (
          <button key={p.value} aria-pressed={q.period === p.value} onMouseEnter={() => warmQuery({ period: p.value, granularity: undefined })} onFocus={() => warmQuery({ period: p.value, granularity: undefined })} onClick={() => update({ period: p.value, granularity: undefined, from: undefined, to: undefined })}>
            {p.label}
          </button>
        ))}
        <Dropdown
          align="right"
          width="w-[240px]"
          popup="dialog"
          label="Period"
          button={
            <button aria-pressed={!quick} aria-label={quick ? 'More periods' : undefined} className="flex h-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium text-stone-500 transition-colors duration-fast hover:text-ink aria-pressed:text-ink">
              {quick ? 'More' : label}
              <Chevron />
            </button>
          }
        >
          {(close) => (
            <>
              <MenuLabel>Period</MenuLabel>
              {PERIODS.filter((p) => !QUICK.some((x) => x.value === p.value)).map((p) => (
                <button
                  key={p.value}
                  aria-current={q.period === p.value || undefined}
                  className={itemCls(q.period === p.value)}
                  onClick={() => {
                    close();
                    update({ period: p.value, granularity: undefined });
                  }}
                >
                  {p.label}
                  {q.period === p.value && <Check />}
                </button>
              ))}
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
          )}
        </Dropdown>
      </SegTrack>
      {arrow(1)}
    </>
  );

  // The shared header (Header.tsx): the period in the bar's controls slot, the site switcher, the section row and the
  // online count in the page row under it. The page row keeps its place and height on every site page.
  return <Header controls={period} context={switcher} tabs={<SectionNav site={site} view={view} />} aside={<OnlineChip count={overview?.online ?? null} />} />;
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
      <div className="text-micro uppercase text-stone-400">Custom range</div>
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

/** A section's tab in the row: its short label, a hollow dot when it is not set up, and the Pro mark in core. */
function SectionTab({ v, site, on, className = '' }: { v: View; site: Site; on: boolean; className?: string }) {
  const { muted, setup } = sectionState(site, v);
  const why = (setup?.short ?? 'Not set up').toLowerCase();
  const href = sectionUrl(site.id, v);
  const full = SECTION_LABELS[v];
  const short = SECTION_SHORT_LABELS[v];
  return (
    <a
      href={href}
      data-v={v}
      aria-current={on ? 'page' : undefined}
      title={muted ? `${full}: ${why}. Click for the setup step.` : short !== full ? full : undefined}
      className={`tab flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 lg:min-h-[32px] ${on ? 'tab-active' : muted ? 'text-stone-400' : 'text-stone-500'} ${className}`}
      onClick={(e) => {
        // A new tab or window keeps the browser's own behavior.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate(href);
      }}
    >
      {muted && <span className="h-1.5 w-1.5 shrink-0 rounded-full border border-stone-400" aria-hidden="true" />}
      {short === full ? (
        full
      ) : (
        <>
          <span aria-hidden="true">{short}</span>
          <span className="sr-only">{full}</span>
        </>
      )}
      {!isPro && v !== 'overview' && <ProMark />}
      {muted && <span className="sr-only"> ({why})</span>}
    </a>
  );
}

const ProMark = () => <span className="rounded border border-stone-200 px-[3px] text-[9px] font-medium uppercase leading-[14px] tracking-wide text-stone-400">Pro</span>;

/** Space between two groups in the row: the margin, the hairline and the padding of `GROUP_GAP`. */
const GROUP_GAP = 'ml-1.5 border-l border-stone-200 pl-1.5';
const GROUP_GAP_PX = 13;

interface NavFit {
  /** The sections in the row; null draws all of them (the first paint, and when the row has room for every tab). */
  shown: View[] | null;
  /** Group names in front of each group, when the row has room for them too (FounderData Pro only). */
  labels: boolean;
}

/**
 * Which sections the row has room for. Every tab goes in when they all fit, with the group names when those fit as
 * well. Otherwise the open section goes in first, then the set-up sections in row order, then the ones not set up,
 * until the next one would not fit next to the More button; the rest go into More. `w` holds each tab's width, `labels`
 * each group name's, `more` the More button's, all measured.
 */
export function fitSections(site: Site, view: View | null, room: number, w: Record<string, number>, labels: Record<string, number>, more: number, withLabels: boolean): NavFit {
  const groups = SECTION_GROUPS.map((g) => ({ id: g.id, views: g.views }));
  const width = (set: Set<View>, named: boolean, menu: boolean) => {
    let total = 0;
    let n = 0;
    for (const g of groups) {
      const vs = g.views.filter((v) => set.has(v));
      if (!vs.length) continue;
      if (n++) total += GROUP_GAP_PX;
      if (named) total += labels[g.id] ?? 0;
      total += vs.reduce((t, v) => t + (w[v] ?? 0), 0) + (vs.length - 1);
    }
    return total + (menu ? GROUP_GAP_PX + more : 0);
  };
  const all = new Set(groups.flatMap((g) => g.views));
  if (withLabels && width(all, true, false) <= room) return { shown: null, labels: true };
  if (width(all, false, false) <= room) return { shown: null, labels: false };
  // The row is the same on every section of the site: it is fitted without the open section, leaving room for the
  // widest tab and a group gap. An open section that lives in More then takes that room at its place in the row, so
  // no tab leaves the row and the More button never moves (it sits at the row's right end).
  const order: View[] = [...[...all].filter((v) => !sectionState(site, v).muted), ...[...all].filter((v) => sectionState(site, v).muted)];
  const reserve = Math.max(0, ...[...all].map((v) => w[v] ?? 0)) + 1 + GROUP_GAP_PX;
  const set = new Set<View>();
  for (const v of order) {
    const next = new Set(set).add(v);
    if (width(next, false, true) + reserve > room) break;
    set.add(v);
  }
  if (view) set.add(view);
  return { shown: [...all].filter((v) => set.has(v)), labels: false };
}

/**
 * Every section of the site, grouped as Agent, Analytics, Organic, Paid and Revenue. When the row has room, all of them
 * sit in it (with the group names in Pro). When it does not, the row keeps the open section and as many set-up
 * sections as fit, and a More menu at its end lists the rest under their group names, so every section stays one
 * click away at any width and no label is cut. A section the site cannot use yet (no app, no website, no Meta account)
 * is muted with a hollow dot, opens its setup step, and is the first to move into More. In core every section after
 * the Overview is the Pro card: those tabs carry a small Pro mark.
 */
export function SectionNav({ site, view }: { site: Site; view: View | null }) {
  // Below lg (phones, tablets) the row is a sideways strip of every section with faded edges, the open one scrolled
  // into view: a thumb swipe reaches any section, where a More menu hid most of them behind a second tap.
  const strip = useStrip();
  if (strip) return <SectionStrip site={site} view={view} />;
  return <SectionRow site={site} view={view} />;
}

const STRIP_QUERY = '(max-width: 1023px)';
function useStrip() {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(STRIP_QUERY).matches);
  useEffect(() => {
    const m = window.matchMedia(STRIP_QUERY);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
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

function SectionStrip({ site, view }: { site: Site; view: View | null }) {
  const row = useRef<HTMLDivElement>(null);
  // Bring the open section into view without moving the page: the strip scrolls, the window does not. The open tab
  // ends up clear of the arrows and their fade (stripScrollFor).
  useLayoutEffect(() => {
    const box = row.current;
    const scroller = box?.closest<HTMLElement>('.fd-scroll');
    const on = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!scroller || !on) return;
    const next = stripScrollFor(scroller.scrollLeft, scroller.clientWidth, scroller.scrollWidth, on.offsetLeft - box!.offsetLeft, on.offsetWidth);
    if (next !== scroller.scrollLeft) scroller.scrollLeft = next;
  }, [view]);
  return (
    <nav aria-label="Sections" className="fd-subnav relative w-full min-w-0">
      <ScrollX focusable={false} className="min-w-0 max-w-full" label="Sections">
        <div ref={row} className="flex w-max items-center">
          {SECTION_GROUPS.map((g, i) => (
            <div key={g.id} role="group" aria-label={g.label} className={`flex shrink-0 items-center gap-px ${i ? GROUP_GAP : ''}`}>
              {g.views.map((v) => (
                <SectionTab key={v} v={v} site={site} on={v === view} />
              ))}
            </div>
          ))}
        </div>
      </ScrollX>
    </nav>
  );
}

function SectionRow({ site, view }: { site: Site; view: View | null }) {
  const box = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<NavFit>({ shown: null, labels: false });
  const measure = () => {
    const row = box.current;
    const r = ruler.current;
    if (!row || !r) return;
    const room = row.clientWidth;
    if (!room) return;
    const w: Record<string, number> = {};
    const labels: Record<string, number> = {};
    let more = 0;
    for (const el of Array.from(r.children) as HTMLElement[]) {
      const width = el.getBoundingClientRect().width;
      if (el.dataset.v) w[el.dataset.v] = width;
      else if (el.dataset.label) labels[el.dataset.label] = width;
      else if (el.dataset.more !== undefined) more = width;
    }
    const next = fitSections(site, view, room, w, labels, more, isPro);
    setFit((f) => (f.labels === next.labels && String(f.shown) === String(next.shown) ? f : next));
  };
  useLayoutEffect(measure, [site, view]);
  useEffect(() => {
    const row = box.current;
    if (!row) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(row);
    // Labels change width when the web font arrives.
    document.fonts?.ready.then(() => measure());
    return () => ro.disconnect();
  }, [site, view]);

  const shown = fit.shown ? new Set(fit.shown) : null;
  const hidden = shown ? SECTION_GROUPS.map((g) => ({ ...g, views: g.views.filter((v) => !shown.has(v)) })).filter((g) => g.views.length) : [];
  const groups = SECTION_GROUPS.map((g) => ({ ...g, views: shown ? g.views.filter((v) => shown.has(v)) : g.views })).filter((g) => g.views.length);
  return (
    <nav aria-label="Sections" className="fd-subnav relative w-full min-w-0">
      <div ref={box} className="flex min-w-0 items-center">
        {groups.map((g, i) => (
          <div key={g.id} role="group" aria-label={g.label} className={`flex shrink-0 items-center gap-px ${i ? GROUP_GAP : ''}`}>
            {fit.labels && (
              <span className="px-1.5 text-micro uppercase text-stone-400" aria-hidden="true">
                {g.label}
              </span>
            )}
            {g.views.map((v) => (
              <SectionTab key={v} v={v} site={site} on={v === view} />
            ))}
          </div>
        ))}
        {hidden.length > 0 && (
          <div className={`ml-auto flex shrink-0 items-center border-l border-stone-200 pl-1.5`}>
            <Dropdown
              align="right"
              width="w-[272px]"
              label="More sections"
              button={
                <button type="button" className="tab flex min-h-[40px] items-center gap-1 whitespace-nowrap px-2.5 text-stone-500 lg:min-h-[32px]" aria-label="More sections" title={`${hidden.reduce((n, g) => n + g.views.length, 0)} more sections`}>
                  More
                  <Chevron />
                </button>
              }
            >
              {(close) => (
                <div>
                  {hidden.map((g) => (
                    <div key={g.id} role="group" aria-label={g.label}>
                      <MenuLabel>{g.label}</MenuLabel>
                      {g.views.map((v) => {
                        const { muted, setup } = sectionState(site, v);
                        const href = sectionUrl(site.id, v);
                        return (
                          <a
                            key={v}
                            role="menuitem"
                            href={href}
                            className={`${itemCls(false)} ${muted ? '!text-stone-400' : ''}`}
                            onClick={(e) => {
                              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                              e.preventDefault();
                              close();
                              navigate(href);
                            }}
                          >
                            {muted && <span className="h-1.5 w-1.5 shrink-0 rounded-full border border-stone-400" aria-hidden="true" />}
                            {SECTION_LABELS[v]}
                            {!isPro && v !== 'overview' && <ProMark />}
                            {muted && <span className="ml-auto whitespace-nowrap pl-2 text-[12px] text-stone-400">{setup?.short ?? 'Not set up'}</span>}
                          </a>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </Dropdown>
          </div>
        )}
      </div>
      {/* The ruler: every tab, group name and the More button at their real widths, out of sight, for fitSections. */}
      <div aria-hidden="true" className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden">
      <div ref={ruler} className="flex w-max">
        {SECTION_GROUPS.flatMap((g) => [
          <span key={`l-${g.id}`} data-label={g.id} className="shrink-0 px-1.5 text-micro uppercase">
            {g.label}
          </span>,
          ...g.views.map((v) => <RulerTab key={v} v={v} site={site} on={v === view} />),
        ])}
        <span data-more="" className="tab flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5">
          More
          <Chevron />
        </span>
      </div>
      </div>
    </nav>
  );
}

/** A tab's twin in the ruler: the same classes and content as SectionTab, but no link, so nothing can focus it. */
function RulerTab({ v, site, on }: { v: View; site: Site; on: boolean }) {
  const muted = sectionState(site, v).muted;
  return (
    <span data-v={v} className={`tab flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 ${on ? 'tab-active' : ''}`}>
      {muted && <span className="h-1.5 w-1.5 shrink-0 rounded-full border" />}
      {SECTION_SHORT_LABELS[v]}
      {!isPro && v !== 'overview' && <ProMark />}
    </span>
  );
}
