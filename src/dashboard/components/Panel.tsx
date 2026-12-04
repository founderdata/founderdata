import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMenu } from './ui/menu';
import type { BreakdownTab } from '../../shared/dashboard-tabs';
import { qs, type BreakdownRow } from '../lib/api';
import { ASA_DIMS } from '../lib/asaDims';
import { clickNetworkSource } from '../../shared/sources';
import { useDash } from '../lib/context';
import { countryName, fmtNumber, fmtPct, languageName } from '../lib/format';
import { navigate } from '../lib/nav';
import { rowActions, type RowAction } from '../lib/rowActions';
import { useViewApi } from '../lib/useApi';
import { useUrlTab } from '../lib/urlState';
import { BrowserIcon, ChannelIcon, DeviceIcon, Favicon, Flag, Glyph, OSIcon, PlatformIcon, SourceIcon } from './Icons';
import { AsaName } from './AsaNameSlot';
import { ExportButton } from './ExportButton';
import { InfoTip } from './InfoTip';
import { Modal } from './Modal';
import { ErrorLine, Num, Row, Table } from './site/primitives';
import { ErrorState } from './ui/ErrorState';
import { EmptyIcons, EmptyState } from './ui/EmptyState';
import { SkeletonRows } from './ui/Skeleton';
import { TabRow } from './ui/Tabs';
import { isPro } from '../lib/pro';
import { DEFAULT_LABELS } from '../../shared/surveys';

/** A breakdown tab: its label, dimension and the session filter a row click adds (src/shared/dashboard-tabs.ts). */
export type TabDef = BreakdownTab;

/** Dimensions the server also answers by first touch (src/worker/stats.ts FIRST_TOUCH_DIMS, docs/GUIDE.md "First touch"). */
const FIRST_TOUCH_DIMS = new Set(['channel', 'source', 'campaign', 'referrer_domain', 'entry_page']);
type Model = 'last' | 'first';

/** Last or first touch, for the panels whose tab has both. */
function ModelToggle({ model, onChange }: { model: Model; onChange: (m: Model) => void }) {
  const opt = (m: Model, label: string, title: string) => (
    <button
      type="button"
      aria-pressed={model === m}
      title={title}
      className="btn-xs"
      onClick={() => onChange(m)}
    >
      {label}
    </button>
  );
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Credit revenue to">
      {opt('last', 'Last touch', 'Credits the visit each payment came from.')}
      {opt('first', 'First touch', "Credits the visitor's first visit. Rows don't filter in this view.")}
    </div>
  );
}

/** How each dimension's label and icon are shown. */
export function renderLabel(dim: string, row: Pick<BreakdownRow, 'label' | 'extra'> & { name?: string | null }): ReactNode {
  const l = row.label;
  const text = (s: ReactNode) => <span className="truncate">{s}</span>;
  switch (dim) {
    case 'channel':
      return (
        <>
          <ChannelIcon channel={l} />
          {text(l)}
        </>
      );
    case 'source':
      return (
        <>
          <SourceIcon source={l} domain={row.extra} />
          {text(l ?? 'Direct/None')}
        </>
      );
    case 'country':
      return (
        <>
          <Flag cc={l} />
          {text(countryName(l))}
        </>
      );
    case 'language':
      return text(languageName(l));
    case 'click_network':
      return (
        <>
          <SourceIcon source={clickNetworkSource(l) ?? null} domain={null} />
          {text(clickNetworkSource(l) ?? l ?? 'None')}
        </>
      );
    case 'region':
    case 'city':
      return (
        <>
          <Flag cc={row.extra ?? null} />
          {text(l ?? 'Unknown')}
        </>
      );
    case 'browser':
      return (
        <>
          <BrowserIcon name={l} />
          {text(l)}
        </>
      );
    case 'os':
      return (
        <>
          <OSIcon name={l} />
          {text(l)}
        </>
      );
    case 'device':
      return (
        <>
          <DeviceIcon name={l} />
          {text(l)}
        </>
      );
    case 'hostname':
      return (
        <>
          {l?.startsWith('ios:') ? <PlatformIcon name="iOS" /> : <Favicon domain={l} />}
          {text(l)}
        </>
      );
    case 'platform':
      return (
        <>
          <PlatformIcon name={l} />
          {text(l)}
        </>
      );
    case 'exit_link': {
      let host: string | null = null;
      try {
        host = l ? new URL(l).hostname : null;
      } catch {}
      return (
        <>
          <Favicon domain={host} />
          {text(l?.replace(/^https?:\/\/(www\.)?/, ''))}
        </>
      );
    }
    // Apple Search Ads ids show as their names once imported (pro/worker/asa.ts); other values as they are.
    case 'campaign':
    case 'keyword':
    case 'utm_content':
      return l ? text(<AsaName kind={ASA_DIMS[dim]} id={l} name={row.name} />) : text(<span className="text-stone-400">(none)</span>);
    // How did you hear about us: the answer as the site words it, then the channels those people arrived by, with how
    // many came by each (src/worker/surveys.ts heardAboutAnswer).
    case 'heard_about': {
      const tracked = (row as { tracked?: { channel: string; visitors: number }[] }).tracked ?? [];
      const by = tracked.map((t) => `${t.channel === 'Other' ? 'other channels' : t.channel} ${fmtNumber(t.visitors)}`).join(', ');
      return (
        <>
          {/* The answer keeps its width; the channels truncate first. */}
          <span className="min-w-0 truncate sm:max-w-[60%] sm:shrink-0">{row.name ?? DEFAULT_LABELS.heard_about[l ?? ''] ?? l}</span>
          {tracked.length > 0 && (
            <span className="hidden min-w-0 shrink truncate text-xs text-stone-400 sm:inline" title={`The channel each of them first arrived by: ${by}`}>
              Tracked as {by}
            </span>
          )}
        </>
      );
    }
    default:
      return text(l ?? <span className="text-stone-400">(none)</span>);
  }
}

/** The Heard about tab without answers: where to turn the question on (Pro) or how to send answers (core). */
function NoAnswers({ siteId }: { siteId: string }) {
  return (
    <EmptyState compact icon={EmptyIcons.chart} title="No answers yet">
      Ask new customers where they heard about you.{' '}
      {isPro ? (
        <a className="underline underline-offset-2 hover:text-ink" href={`/site/${siteId}/settings#surveys`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); navigate(`/site/${siteId}/settings#surveys`); }}>
          Turn on the question
        </a>
      ) : (
        <a className="underline underline-offset-2 hover:text-ink" href="https://github.com/founderdata/founderdata/blob/main/docs/API.md#survey-answers" target="_blank" rel="noreferrer">
          Send answers with founderdata('answer')
        </a>
      )}
    </EmptyState>
  );
}

/**
 * The Heard about tab's head: how many people answered in the period (the rows' sum, each person once) and what a dot
 * means. Settings > Surveys counts the same people.
 */
function AnswersLine({ rows }: { rows: BreakdownRow[] }) {
  const n = rows.reduce((sum, r) => sum + r.visitors, 0);
  const few = rows.some((r) => r.visitors < FEW_ANSWERS);
  return (
    <p className="px-2.5 pb-1.5 text-xs text-stone-500">
      {fmtNumber(n)} {n === 1 ? 'answer' : 'answers'} in this period, one per person.
      {few && (
        <span className="ml-1 inline-flex items-center gap-1 text-stone-400">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
          Fewer than {FEW_ANSWERS} answers.
        </span>
      )}
    </p>
  );
}

type Sort = 'visitors' | 'customers' | 'conversion' | 'revenue' | 'perVisitor';

/**
 * The number columns of a panel: their header and each row use the same widths, so the numbers line up. Each width
 * holds its label with the sort arrow's slot and leaves at least 7 px before the label to its left.
 */
const COL = { visitors: 'w-[68px]', customers: 'w-[82px]', conversion: 'w-[86px]', revenue: 'w-[82px]', perVisitor: 'w-[78px]' } as const;
/**
 * Tabs that answer "which source brings paying customers": they add Customers, Conversion and Per visitor columns.
 * Customers and Conversion show from 1280 px wide and Per visitor from 1536, so a label such as "Organic Search" keeps
 * its width; narrower, only the column the rows are sorted by stays. The hover card and "Show all" list every column.
 */
const PAYING_DIMS = new Set(['channel', 'source', 'campaign', 'utm_source', 'utm_medium', 'keyword']);
/**
 * The tabs whose rows include "No source" and "App Store, no source" (the worker's ATTRIBUTION_DIMS), so their revenue
 * adds up to the Overview's. Any other tab (Browser, Country, Device) splits only the revenue a visit explains.
 */
const ATTRIBUTION_DIMS = new Set(['channel', 'source', 'campaign', 'keyword', 'utm_source', 'utm_medium', 'utm_content', 'ref', 'referrer', 'referrer_domain', 'click_network']);
/** Under a Browser, Country or Device tab of an app: the Overview's revenue holds App Store sales this tab cannot split. */
export const APP_STORE_LEFT_OUT = "Leaves out App Store sales with no linked visit, so this revenue adds up to less than the Overview's.";
const EXTRA_COLS: ReadonlySet<Sort> = new Set(['customers', 'conversion']);
/** The columns a breakdown tab shows: visitors always, then the money columns when payments are connected. */
export function panelColumns(dim: string, noPay: boolean): Sort[] {
  if (noPay) return ['visitors'];
  if (dim === 'entry_page') return ['visitors', 'revenue', 'perVisitor'];
  if (PAYING_DIMS.has(dim)) return ['visitors', 'customers', 'conversion', 'revenue', 'perVisitor'];
  return ['visitors', 'revenue'];
}
/** A column that only fits on a wide card: hidden under 1280 px (Per visitor under 1536) unless the rows are sorted by it. */
const narrowHide = (c: Sort, cols: Sort[], sort: Sort) =>
  cols.length <= 3 || c === sort ? '' : EXTRA_COLS.has(c) ? 'max-xl:hidden' : c === 'perVisitor' ? 'max-2xl:hidden' : '';
/** The Heard about tab counts people who answered, under a wider header. Rows keep COL: both align on the right. */
const colW = (c: Sort, dim: string) => (c === 'visitors' && dim === 'heard_about' ? 'w-[136px]' : COL[c]);
/** Under this many answers a row's share moves a lot with one more answer (the dot beside its count). */
const FEW_ANSWERS = 20;

/** Under the Page tab: why page revenue adds up to more than the site's revenue. */
export const PAGE_REVENUE_NOTE = 'A customer counts on every page they viewed, so the pages add up to more than total revenue.';

/** What the Revenue column counts on each tab. A page view isn't a session, so pages count customers who viewed them. */
function revenueHint(dim: string): string {
  if (dim === 'page') return 'Revenue from customers who viewed this page in the period. A customer who viewed 3 pages counts on each of them.';
  if (dim === 'exit_link') return 'Exit links have no revenue.';
  return 'Revenue from payments linked to these visits. The teal line under each row is its revenue against the top row.';
}

const perVisitor = (r: BreakdownRow) => (r.visitors ? r.revenue / r.visitors : 0);
const conversion = (r: BreakdownRow) => (r.visitors ? (r.customers ?? 0) / r.visitors : 0);

/** Column headers on the right of the panel: Visitors, Revenue and, for entry pages, revenue per visitor. Click to sort. */
function Columns({ cols, sort, onSort, dim, earns, ownLine }: { cols: Sort[]; sort: Sort; onSort?: (s: Sort) => void; dim: string; earns: boolean; ownLine: boolean }) {
  // The swatches look like the marks in the rows: a soft blue block for visitors, a thin teal line for revenue.
  const meta: Record<Sort, { label: string; swatch?: string; title: string }> = {
    visitors:
      dim === 'heard_about'
        ? { label: 'People who answered', swatch: 'h-2 w-2 rounded-[3px] bg-visitors', title: 'People who answered in this period and visited in it. Each person counts once, by their latest answer.' }
        : { label: 'Visitors', swatch: 'h-2 w-2 rounded-[3px] bg-visitors', title: 'Unique visitors. The blue bar behind each row is its visitors against the top row.' },
    customers: { label: 'Customers', title: 'Visitors who paid for the first time in this period, credited to this row.' },
    conversion: { label: 'Conversion', title: 'New customers divided by visitors.' },
    revenue: { label: 'Revenue', swatch: 'h-2 w-2 rounded-[3px] bg-revenue', title: revenueHint(dim) },
    perVisitor: { label: 'Per visitor', title: dim === 'entry_page' ? 'Revenue divided by visitors. The page that brings the most money per visit.' : 'Revenue divided by visitors.' },
  };
  return (
    // On a line of its own the row sits at the right edge, so each label stands over its own column of numbers (the
    // rows end the same 10 px from the edge, at the same column widths). Beside the tabs it only centers vertically.
    <div className={`flex shrink-0 items-center justify-end self-end pr-2.5 text-xs font-medium text-stone-400 ${ownLine ? '' : 'sm:self-auto lg:self-end xl:self-auto'}`}>
      {cols.map((c) => {
        const m = meta[c];
        // Nothing earned in this view: the money columns dim, and keep their sort button.
        const quiet = !earns && c !== 'visitors';
        const body = (
          <>
            {m.swatch && <span className={`shrink-0 ${m.swatch} ${quiet ? 'opacity-40' : ''}`} aria-hidden="true" />}
            <span className={sort === c ? 'text-ink' : quiet ? 'text-stone-300' : ''}>{m.label}</span>
            {/* Every sortable label keeps the arrow's slot, so the label that gains the arrow does not grow into its neighbour. */}
            {onSort && (
              <span className={`-ml-0.5 w-2.5 text-center ${sort === c ? 'text-ink' : 'invisible'}`} aria-hidden="true">
                ↓
              </span>
            )}
          </>
        );
        return onSort ? (
          <button key={c} className={`fd-hit max-lg:min-h-10 ${colW(c, dim)} flex items-center justify-end gap-1 whitespace-nowrap hover:text-ink ${narrowHide(c, cols, sort)}`} onClick={() => onSort(c)} title={`${m.title} Click to sort.`} aria-pressed={sort === c}>
            {body}
          </button>
        ) : (
          <span key={c} className={`${colW(c, dim)} flex items-center justify-end gap-1 whitespace-nowrap ${narrowHide(c, cols, sort)}`} title={m.title}>
            {body}
          </span>
        );
      })}
    </div>
  );
}

function Bars({ rows, dim, tab, sort, cols, limit, onPick, earns }: { rows: BreakdownRow[]; dim: string; tab: TabDef; sort: Sort; cols: Sort[]; limit?: number; onPick?: (r: BreakdownRow) => void; earns: boolean }) {
  const { money, site } = useDash();
  // The row whose menu is open: its hover card stays hidden so the two never overlap.
  const [menuFor, setMenuFor] = useState<number | null>(null);
  // No payments connected (home.ts paymentsConnected): the tooltip leaves out revenue, customers and conversion.
  const noPay = site.payments_connected === false;
  const value = (r: BreakdownRow) => (sort === 'perVisitor' ? perVisitor(r) : sort === 'conversion' ? conversion(r) : (r[sort] ?? 0));
  // The App Store and "No source" rows show a dash in every column but Revenue, so under any other sort they go last.
  const dashed = (r: BreakdownRow) => sort !== 'revenue' && !!(r.appStore || r.noVisit);
  const sorted = useMemo(
    () => [...rows].sort((a, b) => Number(dashed(a)) - Number(dashed(b)) || value(b) - value(a) || b.visitors - a.visitors),
    [rows, sort],
  );
  const shown = limit ? sorted.slice(0, limit) : sorted;
  const maxV = Math.max(1, ...rows.map((r) => r.visitors));
  const maxR = Math.max(1, ...rows.map((r) => r.revenue));
  const hasRevenue = earns;
  const dash = <span className="text-stone-300">–</span>;
  // Bars grow from the left on first paint, then glide to new widths. They move by transform only: each bar is as wide
  // as its row and slides in from the left edge, so its rounded end keeps its shape at every width.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const slide = (pct: number, i: number) => ({
    transform: `translateX(calc(${grown ? `max(${pct.toFixed(2)}%, 4px)` : '0px'} - 100%))`,
    transition: `transform var(--dur-slower) var(--ease-out) ${grown ? 0 : i * 24}ms`,
  });

  return (
    <div className="space-y-0.5">
      {shown.map((r, i) => {
        // Visitors fill the row from the left; revenue is a thin teal line along its bottom, each on its own scale,
        // so the two never share an edge or blend into one color.
        const vw = (r.visitors / maxV) * 100;
        const rw = hasRevenue ? (Math.max(0, r.revenue) / maxR) * 100 : 0;
        const special = r.appStore || r.noVisit;
        const filters = !!tab.filter && !special;
        // The row is a group, not a button: the filter is a button laid over the whole row, and the arrow menu sits
        // beside it, so neither control is nested in the other and screen readers reach both.
        return (
          <div key={`${r.label}-${i}`} className="group relative flex h-9 items-center rounded-lg max-sm:h-10">
            <div className="absolute inset-0 overflow-hidden rounded-lg">
              {r.visitors > 0 && <div className="h-full w-full rounded-lg bg-visitorsSoft" style={slide(vw, i)} />}
              {rw > 0 && <div className="absolute bottom-[3px] left-0 h-[2px] w-full rounded-full bg-revenue/90" style={slide(rw, i)} />}
            </div>
            <div className="absolute inset-0 rounded-lg bg-stone-900/[0.035] opacity-0 transition-opacity duration-fast group-hover:opacity-100 dark:bg-white/[0.04]" />
            {filters && (
              <button
                type="button"
                aria-label={`Filter by ${r.name ?? r.label ?? '(none)'}`}
                className="absolute inset-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
                onClick={() => onPick?.(r)}
              />
            )}
            <div className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-2.5 px-2.5 text-sm">
              {special ? <span className="truncate">{r.label}</span> : renderLabel(dim, r)}
            </div>
            <div className="pointer-events-none relative flex shrink-0 items-center pr-2.5 text-sm tabular-nums">
              {!special && (
                <span className="pointer-events-auto">
                  <RowMenu
                    label={r.name ?? r.label ?? ''}
                    actions={rowActions(site, dim, r, window.location.search)}
                    onFilter={tab.filter ? () => onPick?.(r) : undefined}
                    onOpenChange={(o) => setMenuFor(o ? i : null)}
                  />
                </span>
              )}
              {cols.map((c) => (
                <span key={c} className={`${COL[c]} text-right ${c === 'visitors' ? 'font-medium' : 'text-stone-500'} ${narrowHide(c, cols, sort)}`}>
                  {c === 'customers' || c === 'conversion' ? (
                    r.appStore || !earns || (r.noVisit && (c === 'conversion' || !r.customers)) ? (
                      dash
                    ) : !r.customers ? (
                      <span className="text-stone-400">{c === 'customers' ? '0' : '0%'}</span>
                    ) : c === 'customers' ? (
                      fmtNumber(r.customers)
                    ) : (
                      fmtPct(conversion(r), 1)
                    )
                  ) : c === 'visitors' ? (
                    special ? (
                      dash
                    ) : dim === 'heard_about' && r.visitors < FEW_ANSWERS ? (
                      <span className="inline-flex items-center gap-1.5" title={`${fmtNumber(r.visitors)} answers, fewer than ${FEW_ANSWERS}: one more answer moves this row a lot. Compare the counts.`}>
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                        <span className="sr-only">Small sample, </span>
                        {fmtNumber(r.visitors)}
                      </span>
                    ) : (
                      fmtNumber(r.visitors)
                    )
                  ) : !earns ? null : c === 'revenue' ? (
                    r.revenue ? (
                      money(r.revenue, true)
                    ) : dim === 'heard_about' ? (
                      <span title="No payments from these people in this period">{dash}</span>
                    ) : (
                      dash
                    )
                  ) : r.visitors && r.revenue ? (
                    money(perVisitor(r))
                  ) : (
                    dash
                  )}
                </span>
              ))}
            </div>
            <div className={`pop pointer-events-none invisible absolute left-1/2 top-full z-30 mt-1 w-60 -translate-x-1/2 translate-y-[-2px] space-y-0.5 px-3 py-2.5 text-xs text-stone-700 opacity-0 transition-[opacity,transform,visibility] duration-fast ${menuFor === i ? '' : 'group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-hover:delay-150'}`}>
              <div className="mb-1 truncate font-medium">{r.name ? `${r.name} (${r.label})` : (r.label ?? '(none)')}</div>
              <div className="flex justify-between"><span className="text-stone-400">{dim === 'heard_about' ? 'People who answered' : 'Visitors'}</span>{fmtNumber(r.visitors)}</div>
              {r.pageviews !== undefined && dim === 'page' && <div className="flex justify-between"><span className="text-stone-400">Pageviews</span>{fmtNumber(r.pageviews)}</div>}
              {!noPay && (
                <>
                  <div className="flex justify-between"><span className="text-stone-400">Revenue</span>{money(r.revenue)}</div>
                  <div className="flex justify-between"><span className="text-stone-400">New customers</span>{r.customers}</div>
                  <div className="flex justify-between"><span className="text-stone-400">Conversion</span>{r.visitors ? fmtPct(r.customers / r.visitors, 1) : '–'}</div>
                  <div className="flex justify-between"><span className="text-stone-400">Revenue per visitor</span>{r.visitors ? money(perVisitor(r)) : '–'}</div>
                </>
              )}
              {!noPay && r.importedRevenue ? (
                <div className="flex justify-between"><span className="text-stone-400">Imported revenue</span>{money(r.importedRevenue)}</div>
              ) : null}
              {!noPay && r.importedRevenue ? <div className="text-stone-400">From the DataFast import, {r.importedPayments ?? 0} payments on the imported days. Not in the revenue above.</div> : null}
              {r.appStore && <div className="mt-1 text-stone-400">App Store sales from Apple's report that no payment linked to a visit explains.</div>}
              {r.noVisit && <div className="mt-1 text-stone-400">Stripe and other payments with no linked visit. App Store sales have their own row.</div>}
              {tab.filter && !special && <div className="mt-1 text-stone-400">{rowActions(site, dim, r, '').length ? 'Click to filter, or use the arrow for more' : 'Click to filter'}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const MENU_ITEM = 'menu-item';

/**
 * A breakdown row's arrow: a menu with "Filter by this" and the deeper screens the row opens (lib/rowActions.ts).
 * It shows on hover or focus, and always on a touch screen. A row with nothing deeper has no arrow; its click filters.
 */
export function RowMenu({ label, actions, onFilter, onOpenChange }: { label: string; actions: RowAction[]; onFilter?: () => void; onOpenChange?: (open: boolean) => void }) {
  const [open, setOpenState] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const setOpen = (o: boolean) => {
    setOpenState(o);
    onOpenChange?.(o);
  };
  // Arrow keys, Escape back to the button, a press outside closes (ui/menu.ts).
  const { close } = useMenu(open, setOpen, ref);
  if (!actions.length) return null;
  return (
    // Clicks and keys inside stay here: in the "Show all" table the row around it filters on click.
    <div ref={ref} className="relative mr-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => !['Escape', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) && e.stopPropagation()}>
      <button
        type="button"
        aria-label={`Open ${label || 'this row'} in another view`}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`fd-hit flex h-7 w-7 items-center justify-center rounded-md text-stone-400 transition-[opacity,background-color,color] duration-fast hover:bg-stone-100 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 ${open ? 'bg-stone-100 text-ink opacity-100' : 'opacity-0'}`}
        onClick={() => setOpen(!open)}
      >
        <Glyph name="referral" size={14} />
      </button>
      {open && (
        <div role="menu" aria-label={label} className="menu pop-in absolute right-0 top-full z-40 mt-1 min-w-[200px] origin-top-right text-left font-normal">
          {onFilter && (
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                close();
                onFilter();
              }}
            >
              <span className="text-stone-400">
                <Glyph name="filter" size={14} />
              </span>
              Filter by this
            </button>
          )}
          {actions.map((a) => (
            <a
              key={a.id}
              role="menuitem"
              href={a.href}
              className={MENU_ITEM}
              onClick={(e) => {
                // A new tab or window keeps the browser's own behavior.
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setOpen(false);
                navigate(a.href);
              }}
            >
              <span className="text-stone-400">
                <Glyph name="referral" size={14} />
              </span>
              {a.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Under a source tab: why its rows add up to more than the totals above the card. A visitor who came by two routes
 * counts in each row; a customer with two first payments counts twice. Null when the rows match, or on a tab that
 * is not split by visit.
 */
export function sumsNote(dim: string, rows: BreakdownRow[], totals: { visitors: number; customers: number } | undefined, money: boolean): string | null {
  if (!totals || !PAYING_DIMS.has(dim) || !rows.length) return null;
  const visitors = rows.reduce((n, r) => n + (r.appStore || r.noVisit ? 0 : r.visitors), 0);
  const customers = rows.reduce((n, r) => n + (r.appStore ? 0 : (r.customers ?? 0)), 0);
  const parts: string[] = [];
  if (visitors > totals.visitors) parts.push(`A visitor who came by more than one route counts in each row, so the rows add up to ${fmtNumber(visitors)} visitors, not ${fmtNumber(totals.visitors)}.`);
  if (money && customers > totals.customers) parts.push(`Customers add up to ${fmtNumber(customers)}, not ${fmtNumber(totals.customers)}, because a person with two first payments in the period can count twice.`);
  return parts.length ? parts.join(' ') : null;
}

/** One row or none, or one row with over 90% of the visitors: a card that tells nothing a sentence would not. */
export function isSparse(rows: BreakdownRow[]): boolean {
  const real = rows.filter((r) => !r.noVisit && !r.appStore);
  if (real.length <= 1) return true;
  const total = real.reduce((n, r) => n + r.visitors, 0);
  return total > 0 && Math.max(...real.map((r) => r.visitors)) / total > 0.9;
}

export function Panel({ tabs, totals, hideSparse = false }: { tabs: TabDef[]; totals?: { visitors: number; customers: number }; hideSparse?: boolean }) {
  const { site, q, reloadKey, addFilter, money } = useDash();
  // No payments connected: no revenue sort and no money columns.
  const noPay = site.payments_connected === false;
  // The open tab lives in ?tab=, so a refresh, Back or a shared link (an agent's dashboard_url) opens the same one.
  const [active, setActive] = useUrlTab(tabs.map((t) => t.dim));
  const [sortBy, setSort] = useState<Sort>('visitors');
  const [details, setDetails] = useState(false);
  const [search, setSearch] = useState('');
  const [modelPick, setModel] = useState<Model>('last');
  const tab = tabs.find((t) => t.dim === active) ?? tabs[0];
  // First touch only on the source tabs, and only where there is revenue to credit.
  const hasModel = !noPay && FIRST_TOUCH_DIMS.has(tab.dim);
  const model: Model = hasModel ? modelPick : 'last';
  const params = { dim: tab.dim, ...(model === 'first' ? { model } : {}) };
  // A tab switch shows skeleton rows until its answer lands, never the previous tab's rows under this tab's name.
  const [retries, setRetries] = useState(0);
  const { data, loading, error } = useViewApi<BreakdownRow[]>(`/api/sites/${site.id}/breakdown?${qs(q, params)}`, `${tab.dim}:${model}`, reloadKey + retries);
  // Revenue per visitor answers "which page brings money" on entry pages, where each visit has one.
  const cols = panelColumns(tab.dim, noPay);
  // Five columns need the card's full width: their headers sit on a line of their own under the tabs.
  const ownLine = tab.dim === 'heard_about' || cols.length > 3;
  const sort: Sort = cols.includes(sortBy) ? sortBy : 'visitors';

  // The filters match the visit itself, so a first-touch row has nothing to filter by.
  const filterKey = model === 'last' ? tab.filter : undefined;
  const filters = !!filterKey;
  const pick = (r: BreakdownRow) => {
    if (!filterKey || r.appStore || r.noVisit) return;
    setDetails(false);
    addFilter(filterKey, r.label ?? '');
  };

  // A view where no row earned anything shows no column of dashes.
  const earns = !noPay && (data ?? []).some((r) => r.revenue > 0);
  const sums = data && model === 'last' ? sumsNote(tab.dim, data, totals, earns) : null;
  const fine = [data && data.length > 0 && tab.dim === 'page' && earns ? PAGE_REVENUE_NOTE : null, sums].filter((t): t is string => !!t);
  const filtered = (data ?? []).filter((r) => !search || `${r.label ?? ''} ${r.name ?? ''}`.toLowerCase().includes(search.toLowerCase()));

  // An extension's or a newsletter's card with one row or none, or one row holding over 90%, says nothing ("Chrome 717",
  // "Mail relay 980"): it steps aside while its first tab is open, so the page shows what the product counts instead.
  if (hideSparse && tab === tabs[0] && !search && data && isSparse(data)) return null;

  return (
    // Loading and a failed load hold a full card's height (ten rows and the footer), so the answer, or a retry that
    // works, does not push the cards under it; an empty answer is the one short card.
    <div className={`panel flex min-w-0 flex-col p-3 ${data ? 'min-h-[220px]' : 'min-h-[220px] lg:min-h-[470px]'}`}>
      {/* Narrow screens: the column headers on a line of their own under the tabs. */}
      {/* The Heard about tab's wider column header sits under the tabs at every width. */}
      <div className={`flex flex-col gap-2 pb-2 ${ownLine ? '' : 'sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-stretch xl:flex-row xl:items-center'}`}>
        <TabRow activeKey={tab.dim} label="Breakdown">
          {tabs.map((t) => (
            <button key={t.dim} role="tab" aria-selected={t.dim === tab.dim} className={`tab whitespace-nowrap ${t.dim === tab.dim ? 'tab-active' : ''}`} onClick={() => setActive(t.dim)}>
              {t.label}
            </button>
          ))}
        </TabRow>
        <Columns cols={cols} sort={sort} onSort={noPay ? undefined : setSort} dim={tab.dim} earns={earns || !data} ownLine={ownLine} />
      </div>
      <div className={`flex-1 transition-opacity duration-base ${loading && data ? 'opacity-60' : ''} ${error && !data ? 'flex flex-col justify-center' : ''}`}>
        {error && !data && <ErrorState compact title="This breakdown did not load" message={error} retry={() => setRetries((n) => n + 1)} />}
        {error && data && <ErrorLine error={error} retry={() => setRetries((n) => n + 1)} className="mx-1 mb-2" />}
        {!data && !error && <SkeletonRows rows={10} />}
        {data && data.length === 0 && (tab.dim === 'heard_about' ? <NoAnswers siteId={site.id} /> : <EmptyState compact icon={EmptyIcons.chart} title="No visits in this period" />)}
        {data && data.length > 0 && tab.dim === 'heard_about' && <AnswersLine rows={data} />}
        {data && <Bars key={`${tab.dim}-${model}`} rows={data} dim={tab.dim} tab={filters ? tab : { ...tab, filter: undefined }} sort={sort} cols={cols} limit={10} onPick={pick} earns={earns} />}
        {data && data.length > 0 && earns && !noPay && !!site.app_bundle_id && !ATTRIBUTION_DIMS.has(tab.dim) && tab.dim !== 'heard_about' && (
          <p className="mx-1 mt-2 text-xs text-stone-500">{APP_STORE_LEFT_OUT}</p>
        )}
      </div>
      {data && data.length > 0 && (
        // One footer row in every card: the credit model on the left, the list actions on the right.
        <div className="mt-auto flex min-h-8 items-center justify-between gap-3 pt-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {hasModel && <ModelToggle model={model} onChange={setModel} />}
            {/* Why the rows add up to more than the totals: fine print behind an (i), not a paragraph over the rows. */}
            {fine.length > 0 && (
              <InfoTip label="Why the rows add up to more than the total">
                {fine.map((t) => (
                  <p key={t}>{t}</p>
                ))}
              </InfoTip>
            )}
          </div>
          <div className="flex items-center gap-1">
            {data.length > 10 && (
              <button className="btn-xs" onClick={() => setDetails(true)}>
                Show all {fmtNumber(data.length)}
              </button>
            )}
            <ExportButton url={`/api/sites/${site.id}/breakdown?${qs(q, { ...params, format: 'csv' })}`} />
          </div>
        </div>
      )}
      <Modal open={details} onClose={() => setDetails(false)} title={tab.label} width="max-w-3xl">
        <input className="input mb-4" placeholder="Search" aria-label={`Search ${tab.label.toLowerCase()}`} value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
        <Table
          label={tab.label}
          stack={noPay ? [] : [2, 3, 5]}
          head={[tab.label, tab.dim === 'heard_about' ? 'People who answered' : 'Visitors', ...(noPay ? [] : ['Customers', 'Conversion', 'Revenue', 'Per visitor'])]}
        >
          {filtered.map((r, i) => (
            <Row
              key={i}
              onClick={filters && !r.appStore && !r.noVisit ? () => pick(r) : undefined}
              cells={[
                <div className="flex min-w-0 items-center gap-2">
                  {renderLabel(tab.dim, r)}
                  {!r.appStore && !r.noVisit && (
                    <span className="ml-auto">
                      <RowMenu label={r.name ?? r.label ?? ''} actions={rowActions(site, tab.dim, r, window.location.search)} onFilter={filters ? () => pick(r) : undefined} />
                    </span>
                  )}
                </div>,
                <Num value={r.visitors} />,
                ...(noPay
                  ? []
                  : [
                      <Num value={r.customers ?? 0} />,
                      r.visitors ? fmtPct(conversion(r), 1) : null,
                      <Num value={r.revenue} format={(n) => money(n)} />,
                      r.visitors ? <Num value={r.revenue / r.visitors} format={(n) => money(n)} /> : null,
                    ]),
              ]}
            />
          ))}
        </Table>
      </Modal>
    </div>
  );
}
