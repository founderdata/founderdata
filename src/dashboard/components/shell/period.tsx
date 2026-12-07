import { useCallback, useState, type ReactNode } from 'react';
import { quarterOf, resolveRange } from '../../../worker/lib/time';
import { dayInTz, fmtDayRange } from '../../lib/format';
import { warmQuery } from '../../lib/prefetch';
import { useUrlChange, writeSearch } from '../../lib/urlState';
import { Check } from '../ThemeToggle';
import { Chevron, Dropdown, itemCls, MenuLabel } from '../Toolbar';
import { SegTrack } from '../ui/Segmented';

/**
 * The one period of the whole app. It lives in the URL as `?period=` (30 days when absent), so a link, a reload and
 * every page read the same window, and moving between Brief and a product keeps it. The shell's top bar draws the
 * control (components/Header.tsx); pages read the value with usePeriod() and never draw their own.
 */

export interface PeriodOption {
  value: string;
  label: string;
  short: string;
}

/** Every period both the Brief (/api/home) and a product page (/api/sites/:id/overview) answer. */
export const PERIOD_OPTIONS: PeriodOption[] = [
  { value: 'today', label: 'Today', short: 'Today' },
  { value: 'yesterday', label: 'Yesterday', short: 'Yesterday' },
  { value: '24h', label: 'Last 24 hours', short: '24h' },
  { value: '7d', label: 'Last 7 days', short: '7D' },
  { value: '30d', label: 'Last 30 days', short: '30D' },
  { value: '90d', label: 'Last 90 days', short: '90D' },
  { value: 'thisquarter', label: 'This quarter', short: 'This quarter' },
  { value: 'lastquarter', label: 'Last quarter', short: 'Last quarter' },
  { value: '12m', label: 'Last 12 months', short: '12M' },
  { value: 'all', label: 'All time', short: 'All time' },
];

/** The periods on the track; the rest sit in its More menu. */
export const QUICK_PERIODS = ['today', '7d', '30d', '90d', '12m'];

export const DEFAULT_PERIOD = '30d';

/** The period a search string asks for: `?period=`, else `custom` for a from and to, else 30 days. */
export function readPeriod(search: string = typeof window === 'undefined' ? '' : window.location.search): string {
  const p = new URLSearchParams(search);
  const v = p.get('period');
  if (v) return v;
  return p.get('from') && p.get('to') ? 'custom' : DEFAULT_PERIOD;
}

/** The query patch for a new period: 30 days leaves the URL clean, and a preset drops a custom range and its grouping. */
export function periodPatch(period: string): Record<string, string | null> {
  return { period: period === DEFAULT_PERIOD ? null : period, from: null, to: null, granularity: null };
}

/**
 * Sets the app's period in the URL, replacing the history entry. Hooks that read the URL hear it: URL_EVENT for
 * useQueryState and useSearchParam, popstate for pages that listen to that alone.
 */
export function setPeriod(period: string): void {
  writeSearch(periodPatch(period), 'replace');
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** The app's period and its setter. Re-reads on back, forward and every URL write. */
export function usePeriod(): [string, (p: string) => void] {
  const [period, set] = useState(() => readPeriod());
  useUrlChange(useCallback(() => set(readPeriod()), []));
  return [period, setPeriod];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The query a period sends to the server: `period=7d`, or `period=custom&from=…&to=…` for a custom range. The Brief
 * (GET /api/home) and the shell's cache read share it, so both hit one cache entry.
 */
export function periodQuery(period: string, search: string = typeof window === 'undefined' ? '' : window.location.search): string {
  if (period === 'custom') {
    const p = new URLSearchParams(search);
    const from = p.get('from');
    const to = p.get('to');
    if (from && to && DAY.test(from) && DAY.test(to) && from <= to) return `period=custom&from=${from}&to=${to}`;
    return `period=${DEFAULT_PERIOD}`;
  }
  return `period=${encodeURIComponent(period)}`;
}

/**
 * An in-app link that keeps the period on screen (decision 10): `withPeriod('/site/abc')` on a 7-day Brief is
 * `/site/abc?period=7d`. It carries `period`, or `from` and `to` for a custom range, and nothing else: filters belong to
 * one product. A link that names its own period keeps it, 30 days leaves the URL clean, and a #hash stays at the end.
 * The sidebar, the phone tabs, the Products sheet, every Brief link and the product links use it.
 */
export function withPeriod(href: string, search: string = typeof window === 'undefined' ? '' : window.location.search): string {
  if (!href.startsWith('/')) return href;
  const hashAt = href.indexOf('#');
  const hash = hashAt >= 0 ? href.slice(hashAt) : '';
  const base = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const qAt = base.indexOf('?');
  const path = qAt >= 0 ? base.slice(0, qAt) : base;
  const own = new URLSearchParams(qAt >= 0 ? base.slice(qAt + 1) : '');
  if (own.has('period') || own.has('from') || own.has('to')) return href;
  const here = new URLSearchParams(search);
  const period = readPeriod(search);
  if (period === 'custom') {
    const from = here.get('from');
    const to = here.get('to');
    if (from && to && DAY.test(from) && DAY.test(to)) {
      own.set('from', from);
      own.set('to', to);
    }
  } else if (period !== DEFAULT_PERIOD) own.set('period', period);
  const q = own.toString();
  return `${path}${q ? `?${q}` : ''}${hash}`;
}

/** The Brief's request for a period. */
export const homeUrl = (period: string, search?: string) => `/api/home?${periodQuery(period, search)}`;

/** "Last 30 days", or "Mar 3 to 9" for a custom range. */
export function periodLabel(period: string, search: string = typeof window === 'undefined' ? '' : window.location.search): string {
  if (period === 'custom') {
    const p = new URLSearchParams(search);
    const from = p.get('from');
    const to = p.get('to');
    return from && to ? fmtDayRange(from, to) : 'Custom range';
  }
  return PERIOD_OPTIONS.find((o) => o.value === period)?.label ?? 'Last 30 days';
}

const TRIGGER =
  'flex h-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium text-stone-500 transition-colors duration-fast hover:text-ink aria-pressed:text-ink';

/**
 * The period control. From sm up a sliding track of the quick periods with a More panel; on a phone one compact button
 * that opens the whole list. `value` and `onChange` default to the URL's period; `extra` adds rows under the list (a
 * product page's custom range and Group by), given the panel's close function. With `extra` the panel holds a form, so
 * it opens as a dialog named "Period" with plain buttons (`aria-pressed`), not as a menu.
 */
export function PeriodControl({
  value,
  onChange,
  periods = PERIOD_OPTIONS,
  quick = QUICK_PERIODS,
  extra,
  className = '',
}: {
  value?: string;
  onChange?: (p: string) => void;
  periods?: PeriodOption[];
  quick?: string[];
  extra?: (close: () => void) => ReactNode;
  className?: string;
}) {
  const [urlPeriod, setUrlPeriod] = usePeriod();
  const period = value ?? urlPeriod;
  const change = onChange ?? setUrlPeriod;
  const onQuick = quick.includes(period);
  const label = periodLabel(period);
  const warm = (p: string) => () => warmQuery({ period: p, granularity: undefined });
  const popup = extra ? 'dialog' : 'menu';
  const list = (close: () => void, rows: PeriodOption[]) => (
    <>
      <MenuLabel>Period</MenuLabel>
      {rows.map((p) => (
        <button
          key={p.value}
          type="button"
          {...(extra ? { 'aria-pressed': period === p.value } : { role: 'menuitemradio', 'aria-checked': period === p.value })}
          className={itemCls(period === p.value)}
          onMouseEnter={warm(p.value)}
          onClick={() => {
            close();
            change(p.value);
          }}
        >
          {p.label}
          {period === p.value && <Check />}
        </button>
      ))}
      {extra?.(close)}
    </>
  );
  return (
    <>
      {/* A phone: one button with the period's short name. */}
      <div className={`flex sm:hidden ${className}`}>
        <Dropdown
          align="right"
          width={extra ? 'w-[260px]' : 'w-[220px]'}
          label="Period"
          popup={popup}
          button={
            <button className="btn h-10 gap-1.5 px-3" aria-label={`Period: ${label}`}>
              <span className="max-w-[96px] truncate">{periods.find((p) => p.value === period)?.short ?? label}</span>
              <Chevron />
            </button>
          }
        >
          {(close) => list(close, periods)}
        </Dropdown>
      </div>
      <SegTrack className={`hidden min-w-0 sm:inline-flex ${className}`} label="Period">
        {periods
          .filter((p) => quick.includes(p.value))
          .map((p) => (
            <button key={p.value} aria-pressed={period === p.value} title={p.label} onMouseEnter={warm(p.value)} onFocus={warm(p.value)} onClick={() => change(p.value)}>
              {p.short}
            </button>
          ))}
        <Dropdown
          align="right"
          width={extra ? 'w-[260px]' : 'w-[240px]'}
          label="Period"
          popup={popup}
          button={
            <button aria-pressed={!onQuick} aria-label={onQuick ? 'More periods' : `Period: ${label}. More periods`} className={TRIGGER}>
              {onQuick ? 'More' : label.replace(/^Last /, '')}
              <Chevron />
            </button>
          }
        >
          {(close) =>
            list(
              close,
              periods.filter((p) => !quick.includes(p.value)),
            )
          }
        </Dropdown>
      </SegTrack>
    </>
  );
}

/** The first day of the calendar quarter a period shows, or null when it shows something else. */
function quarterShown(period: string, from: string | null, to: string | null, today: string): string | null {
  if (period === 'thisquarter') return quarterOf(today).from;
  if (period === 'lastquarter') return quarterOf(today, -1).from;
  if (period !== 'custom' || !from || !to) return null;
  const q = quarterOf(from);
  if (from !== q.from) return null;
  return to === q.to || (to === today && today < q.to) ? q.from : null;
}

/**
 * The step a period arrow takes: the same span right before or after the one on screen, or the calendar quarter
 * before or after. Null when the step would start after today. A product page's toolbar and the top bar use the same
 * rule, so the arrows behave alike on every page.
 */
export function periodStep(search: string, dir: -1 | 1, tz: string, now = Date.now()): Record<string, string | null> | null {
  const p = new URLSearchParams(search);
  const period = readPeriod(search);
  const today = dayInTz(now, tz);
  const quarter = quarterShown(period, p.get('from'), p.get('to'), today);
  if (quarter) {
    const next = quarterOf(quarter, dir);
    if (next.from > today) return null;
    if (next.from === quarterOf(today).from) return periodPatch('thisquarter');
    if (next.from === quarterOf(today, -1).from) return periodPatch('lastquarter');
    return { period: 'custom', from: next.from, to: next.to, granularity: null };
  }
  const range = resolveRange({ period, from: p.get('from') ?? undefined, to: p.get('to') ?? undefined }, tz, now, now);
  // A period that ends today has no next one. The product page's toolbar tests the same (`canForward`).
  if (dir === 1 && range.to >= now - 60_000) return null;
  const span = Math.max(range.to - range.from, 86_400_000);
  const nf = range.from + dir * span;
  if (nf > now) return null;
  return { period: 'custom', from: dayInTz(nf, tz), to: dayInTz(Math.min(nf + span - 1, now), tz), granularity: null };
}

/**
 * The period control with its two arrows, for pages that draw the shared control in the top bar (the Brief, All apps).
 * The arrows step one whole period back or forward; the forward one says why it does nothing when the period ends today.
 * All time has no step, so it shows no arrows.
 */
export function PeriodWithArrows({ tz, extra }: { tz?: string; extra?: (close: () => void) => ReactNode }) {
  const [period] = usePeriod();
  const zone = tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const quarter = period === 'thisquarter' || period === 'lastquarter';
  const unit = quarter ? 'quarter' : 'period';
  const arrow = (dir: -1 | 1) => {
    const next = period === 'all' ? null : periodStep(search, dir, zone);
    const off = !next;
    const name = off && dir === 1 ? `Next ${unit}: this one ends today` : dir === 1 ? `Next ${unit}` : `Previous ${unit}`;
    return (
      <button
        type="button"
        className="btn-ghost hidden w-9 rounded-full px-0 aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:bg-transparent lg:inline-flex"
        onClick={() => {
          if (!next) return;
          writeSearch(next, 'replace');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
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
  if (period === 'all') return <PeriodControl extra={extra} />;
  return (
    <div className="flex items-center gap-0.5">
      {arrow(-1)}
      <PeriodControl extra={extra} />
      {arrow(1)}
    </div>
  );
}
