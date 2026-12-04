import type { ReactNode } from 'react';
import { isViewer } from '../../lib/api';
import { AccountMenu } from '../AccountMenu';
import { LogoMark } from '../Logo';
import { ProSlot } from '../ProSlot';
import { ThemeToggle } from '../ThemeToggle';
import { CountBadge } from '../ui/CountBadge';
import { SiteIcon } from '../home/shared';
import { PERFORMANCE_DOT, type ProductRow } from './health';
import { withPeriod } from './period';
import { needsBadge, type NeedsCount } from './state';
import { BriefIcon, PlusIcon, SettingsIcon, SidebarIcon } from './icons';
import { go, SidebarLink, SidebarSection } from './nav';

/** The search a link to another page carries: the period, nothing page-specific (shell/period.tsx withPeriod). */
export const carried = () => {
  const to = withPeriod('/');
  return to.slice(1);
};

/**
 * Two letters for a product's rail tile: the first letters of its first two words ("Indie Notes" IN, "ShipKit" SK),
 * or its first two letters ("Habitly" HA), so two products that start alike stay apart.
 */
export function monogram(name: string): string {
  const words = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (!words.length) return '•';
  const two = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return two.toUpperCase();
}

/** The row's accessible name and tooltip: name, the dot's meaning, and the number. */
const rowName = (row: ProductRow) => `${row.name}. ${row.performanceText}${row.value ? `. ${row.valueText}: ${row.value}` : ''}`;

/**
 * One product: the health dot, the name and the short number. In the rail, a 40 px tile with the product's icon over
 * two letters, and the dot on its corner. Late data turns the dot red and its words are the freshness words.
 */
export function ProductLink({ row, current, collapsed, onPick }: { row: ProductRow; current: boolean; collapsed: boolean; onPick?: () => void }) {
  const to = withPeriod(`/site/${row.id}`);
  const name = rowName(row);
  const icon = { type: row.type as 'website', kind: row.app ? ('app' as const) : ('web' as const), domain: row.domain };
  if (collapsed)
    return (
      <a
        href={to}
        className="fd-side-row relative mx-auto flex h-11 w-10 flex-col items-center justify-center gap-[3px] rounded-[11px]"
        aria-current={current ? 'page' : undefined}
        aria-label={name}
        title={`${row.name}: ${row.performanceText}${row.value ? `, ${row.value}` : ''}`}
        onClick={go(to, onPick)}
      >
        <span className="flex" aria-hidden="true">
          <SiteIcon site={icon} size={14} />
        </span>
        <span className="text-[9.5px] font-semibold leading-none tracking-[0.02em] text-stone-500" aria-hidden="true">
          {monogram(row.name)}
        </span>
        <span className={`absolute right-[3px] top-[3px] h-[7px] w-[7px] rounded-full ring-2 ring-paper ${PERFORMANCE_DOT[row.performance]}`} aria-hidden="true" />
      </a>
    );
  return (
    <a href={to} className="fd-side-row flex h-8 items-center gap-2.5 rounded-[10px] pl-3 pr-2.5" aria-current={current ? 'page' : undefined} aria-label={name} title={row.performanceText} onClick={go(to, onPick)}>
      <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${PERFORMANCE_DOT[row.performance]}`} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{row.name}</span>
      {row.value && (
        <span className={`shrink-0 text-[12px] font-normal tabular-nums ${row.freshness ? 'text-stone-300 dark:text-stone-500' : 'text-stone-400'}`} title={row.freshness ?? row.valueText}>
          {row.value}
        </span>
      )}
    </a>
  );
}

/** The product list's stand-ins while /api/sites loads: three rows of the real height. */
export function ProductSkeleton({ collapsed }: { collapsed: boolean }) {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <span key={i} aria-hidden="true" className={collapsed ? 'mx-auto my-0.5 h-9 w-9 rounded-[11px] bg-ink/[0.05]' : 'mx-2.5 my-[9px] h-3.5 rounded-full bg-ink/[0.05]'} style={collapsed ? undefined : { width: `${70 - i * 12}%` }} />
      ))}
    </>
  );
}

/**
 * The left sidebar from 768 px up (docs/DESIGN.md, "Shell"): the logo and the toggle, Brief, Pro's Plan and Inbox,
 * the products, Pro's Views, then Settings, the theme and the account menu at the bottom. 232 px wide, or the 64 px
 * rail. It stays mounted across pages, so nothing in it moves or reloads on a page change.
 */
export function Sidebar({
  path,
  rows,
  needs,
  siteId,
  settingsSite,
  collapsed,
  onToggle,
  onAdd,
  skeleton = false,
}: {
  path: string;
  rows: ProductRow[] | null;
  /** The Brief's Needs you count (state.ts), for the badge. */
  needs: NeedsCount | null;
  siteId: string | null;
  settingsSite: string | null;
  collapsed: boolean;
  onToggle: () => void;
  onAdd: () => void;
  /** Draws the frame only, while the session check runs: no slot, no menu. */
  skeleton?: boolean;
}) {
  const viewer = isViewer();
  const badge = skeleton ? null : needsBadge(needs);
  const onSettings = /^\/site\/[\w-]+\/settings\/?$/.test(path);
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const toggle = (
    <button type="button" className="btn-ghost btn-icon h-9 w-9 rounded-[10px] text-stone-400 hover:text-ink" onClick={onToggle} aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed} aria-controls="fd-sidebar">
      <SidebarIcon />
    </button>
  );
  const slot = (part: 'nav' | 'views'): ReactNode => (skeleton ? null : <ProSlot name="sidebarPro" part={part} siteId={siteId} collapsed={collapsed} path={path} />);
  return (
    <aside id="fd-sidebar" aria-label="Sidebar" data-collapsed={collapsed || undefined} className="fd-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-stone-200/80 bg-paper md:flex">
      <div className={`flex h-[60px] shrink-0 items-center ${collapsed ? 'justify-center' : 'justify-between pl-[19px] pr-2.5'}`}>
        <a href="/" onClick={go('/')} className="fd-hit flex items-center gap-2.5 rounded-field" aria-label="FounderData: Brief" title={collapsed ? 'Brief' : undefined}>
          <LogoMark size={26} className="rounded-[22%] shadow-[0_0_0_1px_rgb(255_255_255/0.06)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.14)]" />
          {!collapsed && <span className="text-[15px] font-[560] tracking-[-0.02em]">FounderData</span>}
        </a>
        {!collapsed && toggle}
      </div>
      {collapsed && <div className="flex shrink-0 justify-center pb-1">{toggle}</div>}
      <nav aria-label="Main" className={`fd-side-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden pb-3 pt-2 ${collapsed ? 'px-3' : 'px-2.5'}`}>
        <div className="flex flex-col gap-px">
          <SidebarLink
            to={withPeriod('/')}
            label="Brief"
            icon={<BriefIcon />}
            current={path === '/'}
            collapsed={collapsed}
            badge={badge ? <CountBadge count={badge.count} broken={badge.broken} label={badge.label} /> : undefined}
          />
          {slot('nav')}
        </div>
        <SidebarSection
          title="Products"
          collapsed={collapsed}
          action={
            !viewer && !skeleton ? (
              <button type="button" className="btn-ghost btn-icon -mr-1.5 h-7 w-7 rounded-[8px] text-stone-400 hover:text-ink" onClick={onAdd} aria-label="Add product" title="Add product">
                <PlusIcon size={15} />
              </button>
            ) : undefined
          }
        >
          {rows ? rows.map((r) => <ProductLink key={r.id} row={r} current={r.id === siteId && !onSettings} collapsed={collapsed} />) : <ProductSkeleton collapsed={collapsed} />}
          {!viewer && !skeleton && (
            <button
              type="button"
              onClick={onAdd}
              className={collapsed ? 'fd-side-row mx-auto flex h-10 w-10 items-center justify-center rounded-[11px] text-stone-400' : 'fd-side-row flex h-8 items-center gap-2.5 rounded-[10px] pl-[9px] pr-2.5 text-stone-400'}
              aria-label={collapsed ? 'Add product' : undefined}
              title={collapsed ? 'Add product' : undefined}
            >
              <PlusIcon size={collapsed ? 18 : 14} />
              {!collapsed && <span>Add product</span>}
            </button>
          )}
        </SidebarSection>
        {slot('views')}
      </nav>
      <div className={`shrink-0 border-t border-stone-200/80 py-2 ${collapsed ? 'flex flex-col items-center gap-1 px-3' : 'px-2.5'}`}>
        {settingsSite && <SidebarLink to={withPeriod(`/site/${settingsSite}/settings`)} label="Settings" icon={<SettingsIcon />} current={onSettings} collapsed={collapsed} />}
        {!skeleton && (
          <div className={collapsed ? 'flex flex-col items-center gap-1' : 'mt-1 flex items-center justify-between gap-1 pl-0.5'}>
            <AccountMenu up align="left" />
            <ThemeToggle up align={collapsed ? 'left' : 'right'} />
          </div>
        )}
      </div>
    </aside>
  );
}
