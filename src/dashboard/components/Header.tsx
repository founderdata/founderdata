import type { ReactNode } from 'react';
import { matchRoute } from '../lib/routes';
import { AccountMenu, logout } from './AccountMenu';
import { useProducts } from './shell/data';
import { PeriodControl } from './shell/period';
import { AppBar, type NavKey } from './ui/AppBar';
import { LiveDot } from './ui/LiveDot';
import { navigate } from '../lib/nav';

/** Pages whose numbers follow the app's period, so the top bar shows the shared control on them by default. */
function periodByDefault(path: string): boolean {
  const r = matchRoute(path);
  return r.page === 'home' || r.page === 'dashboard' || r.page === 'notFound' || r.page === 'apps';
}

/**
 * Live: a pulse dot and the number of people on any product in the last 5 minutes. It opens /live. Mint and pulsing
 * only above 0; a gray dot at 0, so it never reads like a status light that is on.
 */
export function LivePulse({ count }: { count: number | null }) {
  const n = count ?? 0;
  const label = count === null ? 'Live' : `${n} online now. Open Live`;
  return (
    <a
      href="/live"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigate('/live');
      }}
      className="fd-hit flex h-10 shrink-0 items-center gap-2 rounded-full px-2.5 text-[13px] text-stone-500 transition-colors duration-fast hover:bg-ink/[0.05] hover:text-ink sm:h-9"
      aria-label={label}
      title="People on your products in the last 5 minutes"
    >
      <LiveDot on={n > 0} size={8} />
      <span className="hidden tabular-nums sm:inline">
        {count === null ? <span className="inline-block h-3 w-12 rounded-full bg-ink/[0.05] align-middle" /> : <><span className={n > 0 ? 'font-medium text-ink' : ''}>{n}</span> online</>}
      </span>
    </a>
  );
}

/**
 * The top bar of every signed-in page: the ask-or-jump bar, the one period control and Live (ui/AppBar). On a phone the
 * account menu sits at its right too, with the theme, since the phone has no sidebar. Pages pass their own controls
 * through `controls` (they then replace the shared period), and a product page its lens row through `tabs`;
 * docs/DESIGN.md, "Header". `period` forces the shared control on or off; by default it shows on the Brief, product
 * pages and All apps.
 */
export function Header({
  controls,
  context,
  tabs,
  aside,
  current,
  period,
  periodExtra,
  onLogout = logout,
}: {
  controls?: ReactNode;
  context?: ReactNode;
  tabs?: ReactNode;
  aside?: ReactNode;
  current?: NavKey | null;
  period?: boolean;
  /**
   * What a page adds under the shared period list (a product page's custom range and Group by). It reaches every width,
   * so a phone and a tablet get it too; the panel then opens as a dialog.
   */
  periodExtra?: (close: () => void) => ReactNode;
  onLogout?: () => void;
}) {
  const path = typeof window === 'undefined' ? '/' : window.location.pathname;
  const { online } = useProducts(path);
  const showPeriod = period ?? periodByDefault(path);
  return (
    <AppBar
      current={current}
      controls={controls}
      period={showPeriod ? <PeriodControl extra={periodExtra} /> : undefined}
      context={context}
      tabs={tabs}
      aside={aside}
      right={
        <>
          <LivePulse count={online} />
          <span className="flex md:hidden">
            <AccountMenu onLogout={onLogout} theme />
          </span>
        </>
      }
    />
  );
}
