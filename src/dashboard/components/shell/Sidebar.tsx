import type { ReactNode } from 'react';
import { isViewer } from '../../lib/api';
import { carriedSearch } from '../../lib/sections';
import { AccountMenu } from '../AccountMenu';
import { LogoMark } from '../Logo';
import { ProSlot } from '../ProSlot';
import { ThemeToggle } from '../ThemeToggle';
import { CountBadge } from '../ui/CountBadge';
import { briefCount, type Health, type ProductRow } from './health';
import { BriefIcon, PlusIcon, SettingsIcon, SidebarIcon } from './icons';
import { go, SidebarLink, SidebarSection } from './nav';

/** The health dot's color. Its meaning is always in words too (the row's tooltip and accessible name). */
export const HEALTH_DOT: Record<Health, string> = {
  good: 'bg-emerald-500',
  quiet: 'bg-amber-500',
  broken: 'bg-red-500',
  unknown: 'bg-stone-300',
};

/** The search a link to another page carries: the period and filters, nothing page-specific. */
export const carried = () => carriedSearch(typeof window === 'undefined' ? '' : window.location.search);

/** The first letter or digit of a product's name, for its tile in the rail. */
const initial = (name: string) => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? '•');

/** One product: the health dot, the name and the short number. In the rail, a letter tile with the dot on its corner. */
export function ProductLink({ row, current, collapsed, onPick }: { row: ProductRow; current: boolean; collapsed: boolean; onPick?: () => void }) {
  const to = `/site/${row.id}${carried()}`;
  const name = `${row.name}. ${row.healthText}${row.value ? `. ${row.valueText}: ${row.value}` : ''}`;
  if (collapsed)
    return (
      <a
        href={to}
        className="fd-side-row relative mx-auto flex h-10 w-10 items-center justify-center rounded-[11px]"
        aria-current={current ? 'page' : undefined}
        aria-label={name}
        title={`${row.name}: ${row.healthText}${row.value ? `, ${row.value}` : ''}`}
        onClick={go(to, onPick)}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-ink/[0.06] text-[11px] font-semibold uppercase text-stone-600" aria-hidden="true">
          {initial(row.name)}
        </span>
        <span className={`absolute bottom-[6px] right-[6px] h-2 w-2 rounded-full ring-2 ring-paper ${HEALTH_DOT[row.health]}`} aria-hidden="true" />
      </a>
    );
  return (
    <a href={to} className="fd-side-row flex h-8 items-center gap-2.5 rounded-[10px] pl-3 pr-2.5" aria-current={current ? 'page' : undefined} aria-label={name} title={row.healthText} onClick={go(to, onPick)}>
      <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${HEALTH_DOT[row.health]}`} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{row.name}</span>
      {row.value && (
        <span className="shrink-0 text-[12px] font-normal tabular-nums text-stone-400" title={row.valueText}>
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
  siteId,
  settingsSite,
  collapsed,
  onToggle,
  onAdd,
  skeleton = false,
}: {
  path: string;
  rows: ProductRow[] | null;
  siteId: string | null;
  settingsSite: string | null;
  collapsed: boolean;
  onToggle: () => void;
  onAdd: () => void;
  /** Draws the frame only, while the session check runs: no slot, no menu. */
  skeleton?: boolean;
}) {
  const viewer = isViewer();
  const brief = rows ? briefCount(rows) : { count: 0, broken: false };
  const briefLabel = brief.count ? `${brief.count} ${brief.count === 1 ? 'product needs' : 'products need'} a look` : undefined;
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
            to={`/${carried()}`}
            label="Brief"
            icon={<BriefIcon />}
            current={path === '/'}
            collapsed={collapsed}
            badge={brief.count ? <CountBadge count={brief.count} broken={brief.broken} label={briefLabel} /> : undefined}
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
        {settingsSite && <SidebarLink to={`/site/${settingsSite}/settings`} label="Settings" icon={<SettingsIcon />} current={onSettings} collapsed={collapsed} />}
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
