import type { MouseEvent, ReactNode } from 'react';
import { navigate } from '../../lib/nav';
import { warmRoute } from '../../lib/routes';

/**
 * The rows of the sidebar and the phone's tab bar. Core draws Brief, Products and Settings with them; FounderData Pro
 * draws Plan, Inbox and Views with the same components through the slot `sidebarPro`, so every row matches.
 *
 * Slot contract (pro/dashboard/index.ts `slots.sidebarPro`), rendered three times by the shell:
 * - `part: 'nav'`: rows under Brief (Plan, Inbox), as <SidebarLink>.
 * - `part: 'views'`: the Views group after Products, as <SidebarSection title="Views"> with <SidebarLink> rows.
 * - `part: 'tabs'`: the phone's tabs after Products (Plan, Inbox), as <PhoneTab>.
 * Props for every part: `siteId` (the open product, or null), `collapsed` (the sidebar is the 64 px rail),
 * `path` (window.location.pathname). Core renders nothing for the slot.
 */
export interface SidebarSlotProps {
  part: 'nav' | 'views' | 'tabs';
  siteId: string | null;
  collapsed: boolean;
  path: string;
}

/** A click that opens in the app; a new tab or window keeps the browser's own behavior. */
export const go = (to: string, after?: () => void) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  after?.();
  navigate(to);
};

const warm = (to: string) => () => {
  const [path, search = ''] = to.split('?');
  warmRoute(path, search ? `?${search}` : '', true);
};

/**
 * One sidebar row: an 18 px icon, the label and an optional badge (a CountBadge) at the right. In the rail the row is
 * a 40 px square with the icon alone, the label in its tooltip and accessible name, and the badge on the icon's top
 * right edge, inside the rail so it never clips. `hideInRail` drops a row from the rail (Pro's "New view", whose plus
 * would sit right under Add product's).
 */
export function SidebarLink({
  to,
  label,
  icon,
  current = false,
  badge,
  collapsed,
  onClick,
  hideInRail = false,
  name,
}: {
  to: string;
  label: string;
  /** The accessible name when it should say more than the label (Live's "Live, 3 online now"). */
  name?: string;
  icon: ReactNode;
  current?: boolean;
  badge?: ReactNode;
  collapsed: boolean;
  onClick?: (e: MouseEvent) => void;
  hideInRail?: boolean;
}) {
  if (collapsed && hideInRail) return null;
  const cls = collapsed
    ? 'fd-side-row relative mx-auto flex h-10 w-10 items-center justify-center rounded-[11px]'
    : 'fd-side-row flex h-9 items-center gap-2.5 rounded-full px-3';
  return (
    <a
      href={to}
      className={cls}
      aria-current={current ? 'page' : undefined}
      aria-label={collapsed ? (name ?? label) : name}
      title={collapsed ? (name ?? label) : undefined}
      onClick={onClick ?? go(to)}
      onMouseEnter={warm(to)}
      onFocus={warm(to)}
    >
      <span className="flex shrink-0 text-stone-500">{icon}</span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {badge && <span className={collapsed ? 'fd-rail-badge absolute left-[21px] top-[3px] flex' : 'flex'}>{badge}</span>}
    </a>
  );
}

/** A group of rows under a small sentence-case title (Products, Views). In the rail a hairline stands for the title. */
export function SidebarSection({ title, collapsed, children, action }: { title: string; collapsed: boolean; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-label={title} className="mt-5 first:mt-0">
      {collapsed ? (
        <div className="mx-auto mb-2 h-px w-6 bg-stone-200" aria-hidden="true" />
      ) : (
        <div className="mb-1 flex h-7 items-center justify-between pl-3.5 pr-2.5">
          <h2 className="text-[12px] font-medium tracking-normal text-stone-400">{title}</h2>
          {action}
        </div>
      )}
      <div className="flex flex-col gap-px">{children}</div>
    </section>
  );
}

/** One tab of the phone's bottom bar: icon over a short label, 56 px tall, a 48 px wide target at least. */
export function PhoneTab({
  label,
  icon,
  current = false,
  badge,
  to,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  current?: boolean;
  badge?: ReactNode;
  /** A link; without it the tab is a button that calls onClick (Products opens its sheet). */
  to?: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="relative flex">
        {icon}
        {badge && <span className="fd-rail-badge absolute left-[calc(100%-5px)] top-[-6px] flex">{badge}</span>}
      </span>
      <span className="text-[11px] font-medium leading-none">{label}</span>
    </>
  );
  const cls =
    'flex h-14 min-w-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-[12px] text-stone-500 transition-colors duration-fast active:bg-ink/[0.05] aria-[current=page]:text-ink aria-expanded:text-ink';
  if (to)
    return (
      <a href={to} className={cls} aria-current={current ? 'page' : undefined} onClick={go(to, onClick)}>
        {inner}
      </a>
    );
  return (
    <button type="button" className={cls} aria-current={current ? 'page' : undefined} onClick={onClick}>
      {inner}
    </button>
  );
}
