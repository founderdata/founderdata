import type { ReactNode } from 'react';
import type React from 'react';
import { matchRoute } from '../lib/routes';
import { AccountMenu, logout } from './AccountMenu';
import { useProducts } from './shell/data';
import { PeriodWithArrows } from './shell/period';
import { AppBar, type NavKey } from './ui/AppBar';
import { LiveDot } from './ui/LiveDot';
import { navigate } from '../lib/nav';

/** Pages whose numbers follow the app's period, so the top bar shows the shared control on them by default. */
function periodByDefault(path: string): boolean {
  // The portfolio Plan (/plan, App.tsx) lists the agent's work, not numbers of a period.
  if (/^\/plan\/?$/.test(path)) return false;
  const r = matchRoute(path);
  return r.page === 'home' || r.page === 'dashboard' || r.page === 'notFound' || r.page === 'apps';
}

/**
 * Live: who is on any product in the last 5 minutes, and a link to /live. With someone online, a pulsing dot and
 * "3 online". With nobody, muted words on a wide screen ("Nobody online", no dot that could read as a status light)
 * and nothing at all on a phone, where the top bar has no room for a zero.
 */
export function LivePulse({ count }: { count: number | null }) {
  const n = count ?? 0;
  if (count === null) return <span className="hidden h-3 w-16 shrink-0 rounded-full bg-ink/[0.05] sm:inline-block" aria-hidden="true" />;
  const open = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate('/live');
  };
  if (n === 0)
    return (
      <a href="/live" onClick={open} className="fd-hit hidden h-9 shrink-0 items-center rounded-full px-2.5 text-[13px] text-stone-400 transition-colors duration-fast hover:bg-ink/[0.05] hover:text-ink lg:flex" title="Nobody on your products in the last 5 minutes. Open Live">
        Nobody online
      </a>
    );
  return (
    <a
      href="/live"
      onClick={open}
      className="fd-hit flex h-10 shrink-0 items-center gap-2 rounded-full px-2.5 text-[13px] text-stone-500 transition-colors duration-fast hover:bg-ink/[0.05] hover:text-ink sm:h-9"
      aria-label={`${n} online now. Open Live`}
      title="People on your products in the last 5 minutes"
    >
      {/* People are counted in the visitors' blue: mint is FounderData's own color, not a count. */}
      <LiveDot on tone="visitors" size={8} />
      <span className="tabular-nums">
        <span className="font-medium text-ink">{n}</span> online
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
  const { online, tz } = useProducts(path);
  const showPeriod = period ?? periodByDefault(path);
  return (
    <AppBar
      current={current}
      controls={controls}
      period={showPeriod ? <PeriodWithArrows tz={tz} extra={periodExtra} /> : undefined}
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
