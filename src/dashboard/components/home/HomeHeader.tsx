import { navigate } from '../../App';
import { warmQuery } from '../../lib/prefetch';
import { isPro } from '../../lib/pro';
import { HomeLink } from '../Logo';
import { ProSlot } from '../ProSlot';
import { AccountMenu } from '../AccountMenu';
import { Check, ThemeToggle } from '../ThemeToggle';
import { Chevron, Dropdown, itemCls, MenuLabel, SearchButton } from '../Toolbar';
import { SegTrack, StickyBar } from '../ui';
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
        button={
          <button aria-pressed={!quick} className="flex h-full items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 text-[13px] font-medium text-stone-500 transition-colors duration-fast hover:text-ink aria-pressed:text-ink">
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

/** The Needs you button on phones, where the nav links sit in the account menu. */
export const phoneLink = 'btn gap-1.5 px-3 md:hidden';

const navLink = 'hidden h-9 items-center rounded-[10px] px-3 text-[13px] font-medium text-stone-500 transition-colors duration-fast hover:bg-stone-100 hover:text-ink md:inline-flex';

/**
 * The bar on top: logo and the two other pages on the left, the period and the account on the right. It stays on top
 * from sm up (StickyBar), so the period can change from anywhere down the page. A phone gets the period on its own row.
 */
export function HomeHeader({
  period,
  onPeriod,
  hasApps,
  viewer,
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
    // Lined up with Home's column (max-w-7xl, px-4 sm:px-6 in pages/Home.tsx).
    <StickyBar frame="max-w-[1232px]" pad="px-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-3">
        {isPro && !viewer ? (
          // Pro's Needs you button needs the room on phones, so the logo drops its wordmark there.
          <>
            <span className="md:hidden">
              <HomeLink compact />
            </span>
            <span className="hidden md:contents">
              <HomeLink />
            </span>
          </>
        ) : (
          <HomeLink />
        )}
        <nav className="ml-3 hidden items-center gap-0.5 md:flex" aria-label="Main">
          {/* Needs you (FounderData Pro): the owner's open cards with their count. Core draws nothing here. */}
          {!viewer && <ProSlot name="needsYouLink" className={navLink} />}
          {hasApps && (
            <button className={navLink} onClick={() => navigate('/apps')}>
              All apps
            </button>
          )}
          {isPro && (
            <button className={navLink} onClick={() => navigate('/dashboards')}>
              Dashboards
            </button>
          )}
          {!viewer && isPro && (
            <button className={navLink} onClick={() => navigate('/mail')}>
              Mail
            </button>
          )}
          {!viewer && (
            <button className={navLink} onClick={() => navigate('/notifications')}>
              Notifications
            </button>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          {/* Phones keep the other pages in the account menu, so Needs you gets a button of its own. */}
          {!viewer && <ProSlot name="needsYouLink" className={phoneLink} />}
          {showPeriod && <PeriodControl period={period} onChange={onPeriod} className="hidden lg:inline-flex" />}
          <SearchButton />
          <ThemeToggle small />
          <AccountMenu hasApps={hasApps} pagesFrom="md" home onLogout={onLogout} />
        </div>
        {showPeriod && <PeriodControl period={period} onChange={onPeriod} className="h-12 w-full justify-between sm:h-9 lg:hidden [&>*]:flex-1 [&>button]:px-1" />}
      </div>
    </StickyBar>
  );
}
