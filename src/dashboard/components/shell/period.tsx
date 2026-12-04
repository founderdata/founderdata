import { useCallback, useState, type ReactNode } from 'react';
import { fmtDayRange } from '../../lib/format';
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
