import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge } from '../ui/Badge';
import { useDash } from '../../lib/context';
import { changeView } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { InfoTip } from '../InfoTip';
import { NoComparison, changeTone } from '../ui/ChangeBadge';
import { EmptyIcons, EmptyState } from '../ui/EmptyState';
import { ErrorGlyph, ErrorState, RetryGlyph } from '../ui/ErrorState';
import { MeterBar } from '../ui/MeterBar';
import { Breakable } from '../ui/Breakable';
import { ScrollX } from '../ui/ScrollX';
import { Skeleton } from '../ui/Skeleton';
import { CardTitle } from '../ui/Heading';

/**
 * The site dashboard's building blocks: the card frame, its tables, the change chip, and the loading, empty and error
 * states every section shares. docs/DESIGN.md sets the look; these keep the sections from each inventing their own.
 */

/** useApi plus a retry: the inline error's button asks again without reloading the page. */
export function useSiteApi<T>(url: string | null, extraKey = 0) {
  const { reloadKey } = useDash();
  const [tries, setTries] = useState(0);
  const r = useApi<T>(url, reloadKey * 1000 + extraKey * 37 + tries);
  return { ...r, retry: () => setTries((t) => t + 1) };
}

/**
 * The change against the period before as a chip, with the same numbers changeView gives everywhere else: "32%", or the
 * absolute change from a zero. A missing comparison is quiet: in a table cell (`variant="cell"`, the default) it shows
 * nothing and keeps "no data before" for screen readers; in a stat tile (`variant="tile"`) it shows a muted dash with
 * a title. No change is a muted "0%". Green is good; `invert` where lower is better.
 */
export function Delta({ cur, prev, invert = false, noData = false, fmt, before = 'before', size = 'sm', variant = 'cell', points = false, warn = false }: { cur: number; prev: number; invert?: boolean; noData?: boolean; fmt: (n: number) => string; before?: string; size?: 'xs' | 'sm'; variant?: 'cell' | 'tile'; points?: boolean; warn?: boolean }) {
  // A rate moves in points, never in percent of itself: 4.2% to 3.9% is "0.3 pts", not "7%".
  const v = points && !noData && Number.isFinite(cur) && Number.isFinite(prev) && cur !== prev ? { kind: 'abs' as const, up: cur > prev, text: fmt(Math.abs(cur - prev)) } : changeView(cur, prev, { noData, fmt });
  if (v.kind === 'noData') return variant === 'tile' ? <NoComparison /> : <span className="sr-only">{v.text}</span>;
  const box = `inline-flex shrink-0 items-center gap-0.5 rounded-full font-medium tabular-nums ${size === 'xs' ? 'h-[18px] px-1.5 text-[11px]' : 'h-5 px-2 text-xs'}`;
  if (v.kind === 'none') {
    return (
      <span className={`inline-flex shrink-0 items-center font-medium tabular-nums text-stone-400 ${size === 'xs' ? 'h-[18px] text-[11px]' : 'h-5 text-xs'}`} title={`${fmt(prev)} ${before}`}>
        <span className="sr-only">{v.text}</span>
        <span aria-hidden="true">0%</span>
      </span>
    );
  }
  const good = invert ? !v.up : v.up;
  const text = v.text.replace(/\s*[↑↓]$/, '');
  return (
    <span className={`${box} ${changeTone(good, warn)}`} title={`${fmt(prev)} ${before}`}>
      <Arrow up={!!v.up} />
      <span className="sr-only">{v.up ? 'Up' : 'Down'} </span>
      {text}
    </span>
  );
}

export function Arrow({ up }: { up: boolean }) {
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true" className={up ? '' : 'rotate-180'}>
      <path d="M6 9.5V2.5M2.75 5.75 6 2.5l3.25 3.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * A dashboard card. `info` is the card's fine print, behind an (i) next to the title; `sub` is one muted line under
 * it. `note` is the older footnote under the card, kept for the tabs that still use it. The header lines up with
 * ui/CardHeader: the title sits 20 px from the left and 28 px from the top, the body starts at 52 px.
 */
export function Card({ title, right, children, note, info, infoLabel, sub, className = '' }: { title: ReactNode; right?: ReactNode; children: ReactNode; note?: ReactNode; info?: ReactNode; infoLabel?: string; sub?: ReactNode; className?: string }) {
  return (
    <section className={`panel flex min-w-0 flex-col p-3 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 pb-2">
        <div className="min-w-0">
          <div className="flex min-h-8 min-w-0 items-center gap-1.5">
            {typeof title === 'string' ? <CardTitle className="truncate px-2 text-[15px] font-[520] tracking-[-0.015em] text-ink">{title}</CardTitle> : <div className="tabs">{title}</div>}
            {info && <InfoTip label={infoLabel ?? (typeof title === 'string' ? `How ${title} is counted` : 'How this card is counted')}>{info}</InfoTip>}
          </div>
          {sub && <div className="-mt-1 px-2 pb-1 text-[13px] text-stone-500">{sub}</div>}
        </div>
        {right && <div className="-my-0.5 flex min-h-8 items-center gap-2">{right}</div>}
      </div>
      <ScrollX className="min-w-0 flex-1" label={typeof title === 'string' ? title : 'Card'}>
        {children}
      </ScrollX>
      {note && <p className="px-3 pt-3 text-xs text-stone-500">{note}</p>}
    </section>
  );
}

/** Column alignment a Table hands to its Rows, the header cells, and the columns that stack on a phone. */
type Align = 'left' | 'right';
interface TableShape {
  align: Align[] | null;
  head: ReactNode[];
  stack: number[];
  stackTablet: number[];
}
const TableContext = createContext<TableShape | null>(null);
const alignOf = (align: Align[] | null | undefined, i: number): Align => align?.[i] ?? (i ? 'right' : 'left');

/**
 * A table whose first column is the label and the rest right-aligned numbers (`align` overrides a column). The header
 * is 12 px medium stone-400 and 36 px tall, rows are 40 px with a hairline between them. `head` entries are nodes:
 * a plain string is enough.
 *
 * On a phone (under 640 px) a wide table keeps its answer columns and moves the rest under the row's label: list
 * those columns' indexes in `stack`, and each row shows them as "Header value" pairs on a second line. Whatever
 * still does not fit scrolls sideways with the first column pinned and the hidden edge faded (ui/ScrollX). `label`
 * names the table for screen readers when it scrolls. `stackTablet` does the same from 640 to 1023 px, for a table
 * too wide for a tablet: list the columns that move to the second line there (a phone still uses `stack`).
 */
export function Table({
  head,
  children,
  align,
  stack = [],
  stackTablet = [],
  label,
  sorted,
}: {
  head: ReactNode[];
  children: ReactNode;
  align?: Align[];
  stack?: number[];
  stackTablet?: number[];
  label?: string;
  /** The column the rows are sorted by, for its header's aria-sort. */
  sorted?: { col: number; dir: 'ascending' | 'descending' };
}) {
  return (
    <TableContext.Provider value={{ align: align ?? null, head, stack, stackTablet }}>
      <ScrollX sticky label={label ?? (typeof head[0] === 'string' && head[0] ? `${head[0]} table` : 'Table')}>
        <table className="fd-table w-full text-[13px]">
          <thead>
            <tr className="text-left text-xs text-stone-400">
              {head.map((h, i) => {
                const cls = `h-9 whitespace-nowrap font-medium ${alignOf(align, i) === 'right' ? 'pl-3 pr-2 text-right' : i ? 'px-3' : 'pl-2'} ${stack.includes(i) ? 'max-sm:hidden' : ''} ${stackTablet.includes(i) ? 'sm:max-lg:hidden' : ''}`;
                // A column without a heading gets a plain cell: an empty <th> names nothing for a screen reader.
                return h === '' ? (
                  <td key={i} className={cls} />
                ) : (
                  <th key={i} aria-sort={sorted?.col === i ? sorted.dir : undefined} className={cls}>
                    {h}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </ScrollX>
    </TableContext.Provider>
  );
}

/**
 * The second line a phone shows under a row's label: each stacked column as its header and value. Columns whose
 * cell is `false` are left out, and an empty cell shows a dash, as in the table.
 */
export function StackedCells({ head, cells, stack, tablet = false }: { head: ReactNode[]; cells: ReactNode[]; stack: number[]; tablet?: boolean }) {
  const shown = stack.filter((i) => i < cells.length && cells[i] !== false);
  if (!shown.length) return null;
  return (
    <div className={`mt-0.5 grid-cols-2 gap-x-3 gap-y-0.5 whitespace-normal text-xs font-normal text-stone-500 ${tablet ? 'hidden sm:max-lg:grid' : 'grid sm:hidden'}`}>
      {shown.map((i) => {
        const c = cells[i];
        const empty = c === null || c === undefined || c === '';
        // A pair wraps between words when the column is narrow, so a long value never widens the pinned column. A
        // no-break space ties the value's first word to its header, so a lone dash never ends up on a line of its own.
        return (
          <span key={i} className="min-w-0 [overflow-wrap:break-word]">
            <span className="text-stone-400">{head[i]}</span>{'\u00a0'}<span className="tabular-nums text-stone-600">{empty ? <NoValue /> : c}</span>
          </span>
        );
      })}
    </div>
  );
}

/** A table cell with nothing to show: a stone dash with a title. `Row` uses it for null, undefined and "" cells. */
export function NoValue({ title = 'No value' }: { title?: string }) {
  return (
    <span className="text-stone-300" title={title}>
      <span aria-hidden="true">–</span>
      <span className="sr-only">{title}</span>
    </span>
  );
}

/** A count in a table cell: ink when there is something, stone-400 for zero, a dash for null. */
export function Num({ value, format = (n: number) => n.toLocaleString('en'), title }: { value: number | null | undefined; format?: (n: number) => string; title?: string }) {
  if (value === null || value === undefined) return <NoValue title={title} />;
  return <span className={value === 0 ? 'text-stone-400' : undefined}>{format(value)}</span>;
}

/**
 * A table row: 40 px, a hairline above, a hover wash, and Enter to click when it filters. A cell that is the number 0
 * or "0" is muted to stone-400, and a cell that is null, undefined or "" shows a stone dash; `false` renders nothing,
 * so `cond && <X />` still works. Alignment follows the Table's `align`.
 */
/** The row that last opened another page (Row `opens`), so Back can give it focus again. */
let opened: { url: string; key: string } | null = null;
const here = () => window.location.pathname + window.location.search;

/**
 * `opens`: the row opens a page of its own (a page's detail), named by this key. After Back the same row has focus
 * again, so a keyboard does not start over from the top of the page.
 */
export function Row({ cells, onClick, title, className = '', opens }: { cells: ReactNode[]; onClick?: () => void; title?: string; className?: string; opens?: string }) {
  const shape = useContext(TableContext);
  const stack = shape?.stack ?? [];
  const stackTablet = shape?.stackTablet ?? [];
  const ref = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    if (!opens || !opened || opened.key !== opens || opened.url !== here()) return;
    opened = null;
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: 'center' });
  }, [opens]);
  const activate = onClick && (() => {
    if (opens) opened = { url: here(), key: opens };
    onClick();
  });
  return (
    <tr
      ref={ref}
      className={`border-t border-stone-200/60 transition-colors duration-fast hover:bg-stone-50 ${onClick ? 'cursor-pointer focus-visible:bg-stone-50' : ''} ${className}`}
      onClick={activate}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={activate ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), activate()) : undefined}
      title={title ?? (onClick ? 'Click to filter' : undefined)}
    >
      {cells.map((c, i) => {
        const empty = c === null || c === undefined || c === '';
        const zero = c === 0 || c === '0';
        const right = alignOf(shape?.align, i) === 'right';
        const hide = `${stack.includes(i) ? 'max-sm:hidden' : ''} ${stackTablet.includes(i) ? 'sm:max-lg:hidden' : ''}`;
        if (i === 0) {
          // The label truncates at 280 px on a wide screen. On a phone it wraps between words, and a path or id wraps
          // after "/" or "_" (ui/Breakable), so a long step or source name stays readable and never splits a word.
          return (
            <td key={i} className={`h-10 py-1.5 pl-2 ${zero ? 'text-stone-400' : ''}`}>
              <div className="max-w-[280px] max-sm:max-w-[var(--fd-label-max,60vw)] max-sm:[overflow-wrap:break-word] sm:truncate">{empty ? <NoValue /> : typeof c === 'string' ? <Breakable text={c} /> : c}</div>
              {shape && <StackedCells head={shape.head} cells={cells} stack={stack} />}
              {shape && <StackedCells head={shape.head} cells={cells} stack={stackTablet} tablet />}
            </td>
          );
        }
        return (
          <td key={i} className={`h-10 py-1.5 ${right ? 'pl-3 pr-2 text-right tabular-nums max-sm:whitespace-nowrap' : 'px-3'} ${zero ? 'text-stone-400' : ''} ${hide}`}>
            {empty ? <NoValue /> : c}
          </td>
        );
      })}
    </tr>
  );
}

export const SmallSample = () => (
  <Badge tone="warn" className="ml-2" title="Fewer than 100 sessions. Compare the counts, not the rates.">
    small sample
  </Badge>
);

/** A share as a thin bar that grows by transform. The same bar as ui/MeterBar, kept under its old name. */
export function Bar({ share, tone = 'visitors' }: { share: number; tone?: 'visitors' | 'revenue' | 'muted' }) {
  return <MeterBar share={share} tone={tone} />;
}

/** A table's shape while it loads: a header line and rows of the real row height. */
export function SkeletonTable({ rows = 5, cols = 4, className = '' }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={className} role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      <div className="flex h-8 items-center gap-6 px-2">
        <Skeleton className="h-3 w-20" />
        <span className="flex-1" />
        {Array.from({ length: cols - 1 }, (_, i) => (
          <Skeleton key={i} className="h-3 w-12" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex h-10 items-center gap-6 border-t border-stone-200/60 px-2">
          <Skeleton className="h-3.5" style={{ width: `${34 - ((r * 7) % 16)}%` }} />
          <span className="flex-1" />
          {Array.from({ length: cols - 1 }, (_, i) => (
            <Skeleton key={i} className="h-3.5 w-12" />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * A muted "Not filtered" next to numbers that cannot follow the filter chips: Search Console data, page speed, the
 * Overview's recordings and errors cards. It shows only while a filter is on. `what` names those numbers in its title;
 * `label` replaces the visible words where "Not filtered" alone would not say which numbers.
 */
export function NotFiltered({ what, label = 'Not filtered', className = '' }: { what: string; label?: string; className?: string }) {
  const { q } = useDash();
  if (!Object.keys(q.filters).length) return null;
  return (
    <span className={`text-xs font-normal text-stone-500 ${className}`} title={`The filters above do not apply to ${what}.`}>
      {label}
    </span>
  );
}

/** The server's message next to the card it broke, and a button to ask again. */
export function ErrorLine({ error, retry, className = '' }: { error: string; retry?: () => void; className?: string }) {
  return (
    <div className={`err-box flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 text-[13px] ${className}`} role="alert">
      <span className="shrink-0 text-red-600">
        <ErrorGlyph size={15} />
      </span>
      <span className="min-w-0 flex-1 break-words">{error}</span>
      {retry && (
        <button type="button" className="btn btn-sm shrink-0 text-red-700" onClick={retry}>
          <RetryGlyph />
          Try again
        </button>
      )}
    </div>
  );
}

/**
 * Loading, error and empty for a card's body. With old data on screen and new data loading, the old data stays and
 * dims, so a period change never blanks the card.
 */
export function State({
  loading,
  error,
  empty,
  retry,
  skeleton,
  emptyTitle = 'No app data for this period',
  emptyBody,
  children,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  retry?: () => void;
  skeleton?: ReactNode;
  emptyTitle?: ReactNode;
  emptyBody?: ReactNode;
  children: ReactNode;
}) {
  if (error && empty) return <ErrorState compact message={error} retry={retry} />;
  if (loading && empty) return <>{skeleton ?? <SkeletonTable />}</>;
  if (empty) return <EmptyState compact icon={EmptyIcons.chart} title={emptyTitle}>{emptyBody}</EmptyState>;
  return (
    <div className={`transition-opacity duration-base ${loading ? 'opacity-60' : ''}`}>
      {error && <ErrorLine error={error} retry={retry} className="mb-3" />}
      {children}
    </div>
  );
}

/** A series swatch and its name, for a chart's key. */
export function Key({ swatch, label }: { swatch: string; label: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className={swatch} aria-hidden="true" />
      {label}
    </span>
  );
}

/** Small target glyph for goals, in place of an emoji. */
export function GoalIcon({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" />
    </svg>
  );
}

/**
 * One heatmap cell's look: the visitors blue at an opacity that follows `v / max`. The darker half takes on-fill text,
 * because white on this blue is 3:1 at best in the light theme.
 * Both retention grids use it, so a shade means the same on every screen.
 */
export function heat(v: number | null, max = 1): { background?: string; text: string } {
  if (v === null) return { text: 'text-stone-400' };
  const a = Math.min(1, Math.max(0, v / max));
  // The fill stops at 70 %, where ink keeps 4.9:1 on it in dark and 7:1 in light. Dark text on a fuller fill fell under 3.5:1 in dark.
  return { background: `rgb(var(--visitors) / ${(0.06 + a * 0.64).toFixed(2)})`, text: 'text-ink' };
}

/** The scale under a heatmap, so a shade reads as a number. */
export function HeatScale({ max = 1, className = '' }: { max?: number; className?: string }) {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <div className={`flex items-center gap-2 text-[11px] tabular-nums text-stone-400 ${className}`} aria-hidden="true">
      <span>0%</span>
      <span className="flex h-2 w-32 overflow-hidden rounded-full">
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
          <span key={v} className="flex-1" style={{ background: heat(v).background }} />
        ))}
      </span>
      <span>{max >= 1 ? '100%' : `${pct(max)} or more`}</span>
    </div>
  );
}
