import { warmQuery } from '../../lib/prefetch';
import { Header } from '../Header';
import { Check } from '../ThemeToggle';
import { Chevron, Dropdown, itemCls, MenuLabel } from '../Toolbar';
import { SegTrack } from '../ui';
import { PERIODS } from './shared';

/** The periods on the track; the rest sit in its More menu. */
const QUICK = ['today', '7d', '30d', '90d', '12m'];

export type PeriodOption = { value: string; label: string; short: string };

/**
 * The period as a sliding segmented control, the same one the site dashboard has: `quick` periods on the track, the
 * rest of `periods` in its More menu. Home's list by default; All apps passes its own.
 */
export function PeriodControl({
  period,
  onChange,
  className = '',
  periods = PERIODS,
  quick: quickList = QUICK,
}: {
  period: string;
  onChange: (p: string) => void;
  className?: string;
  periods?: PeriodOption[];
  quick?: string[];
}) {
  const QUICK = quickList;
  const PERIODS = periods;
  const quick = QUICK.includes(period);
  const label = PERIODS.find((p) => p.value === period)?.label ?? 'Last 30 days';
  return (
    <SegTrack className={`min-w-0 ${className}`} label="Period">
      {PERIODS.filter((p) => QUICK.includes(p.value)).map((p) => (
        <button key={p.value} aria-pressed={period === p.value} title={p.label} onMouseEnter={() => warmQuery({ period: p.value })} onFocus={() => warmQuery({ period: p.value })} onClick={() => onChange(p.value)}>
          {p.short}
        </button>
      ))}
      <Dropdown
        align="right"
        width="w-[200px]"
        label="Period"
        button={
          <button aria-pressed={!quick} className="flex h-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium text-stone-500 transition-colors duration-fast hover:text-ink aria-pressed:text-ink">
            {quick ? 'More' : label.replace('Last ', '')}
            <Chevron />
          </button>
        }
      >
        {(close) => (
          <>
            <MenuLabel>Period</MenuLabel>
            {PERIODS.filter((p) => !QUICK.includes(p.value)).map((p) => (
              <button
                key={p.value}
                role="menuitemradio"
                aria-checked={period === p.value}
                className={itemCls(period === p.value)}
                onClick={() => {
                  close();
                  onChange(p.value);
                }}
              >
                {p.label}
                {period === p.value && <Check />}
              </button>
            ))}
          </>
        )}
      </Dropdown>
    </SegTrack>
  );
}

/** The Needs you button on phones, where the nav links sit in the account menu. Kept for pages that still use it. */
export const phoneLink = 'btn h-10 gap-1.5 px-3 sm:h-9 md:hidden';

/**
 * Home's header: the shared bar (Header.tsx) with the period in its controls slot. `hasApps` and `viewer` no longer
 * change the bar: the nav is the same on every page. The period shows once the page knows there is something to count.
 */
export function HomeHeader({
  period,
  onPeriod,
  showPeriod,
  onLogout,
}: {
  period: string;
  onPeriod: (p: string) => void;
  hasApps: boolean;
  viewer: boolean;
  showPeriod: boolean;
  onLogout: () => void;
}) {
  return (
    <Header
      onLogout={onLogout}
      controls={showPeriod ? <PeriodControl period={period} onChange={onPeriod} className="h-12 w-full justify-between sm:h-9 sm:w-auto sm:justify-start max-sm:[&>*]:flex-1 max-sm:[&>button]:px-1" /> : undefined}
    />
  );
}
