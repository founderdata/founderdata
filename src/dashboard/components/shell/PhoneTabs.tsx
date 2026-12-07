import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { isViewer } from '../../lib/api';
import { ProSlot } from '../ProSlot';
import { CountBadge } from '../ui/CountBadge';
import type { ProductRow } from './health';
import { needsBadge, type NeedsCount } from './state';
import { BriefIcon, LiveIcon, PlusIcon, ProductsIcon, SettingsIcon } from './icons';
import { go, PhoneTab } from './nav';
import { onProductPlan } from './place';
import { withPeriod } from './period';
import { LiveBadge, liveLabel, ProductLink, ProductSkeleton } from './Sidebar';

/**
 * The phone's navigation under 768 px: a bottom bar with Brief, Products, then Pro's Plan and Inbox (slot
 * `sidebarPro`, part `tabs`). Products opens a sheet with Live, every product, Add product and Settings. The bar clears the
 * home indicator (safe-area inset) and every tab is a 56 px target.
 */
export function PhoneTabs({
  path,
  rows,
  needs,
  online = null,
  siteId,
  settingsSite,
  sheet,
  setSheet,
  onAdd,
}: {
  path: string;
  rows: ProductRow[] | null;
  needs: NeedsCount | null;
  online?: number | null;
  siteId: string | null;
  settingsSite: string | null;
  sheet: boolean;
  setSheet: (open: boolean) => void;
  onAdd: () => void;
}) {
  const badge = needsBadge(needs);
  const onProduct = /^\/site\//.test(path) && !onProductPlan(path);
  return (
    <>
      <nav aria-label="Main" className="fd-phone-tabs fixed inset-x-0 bottom-0 z-40 border-t border-stone-200/80 md:hidden">
        <div className="flex items-stretch gap-1 px-2 pt-1">
          <PhoneTab
            to={withPeriod('/')}
            label="Brief"
            icon={<BriefIcon size={22} />}
            current={path === '/' && !sheet}
            onClick={() => setSheet(false)}
            badge={badge ? <CountBadge count={badge.count} broken={badge.broken} label={badge.label} /> : undefined}
          />
          <button
            type="button"
            className="flex h-14 min-w-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-[12px] text-stone-500 transition-colors duration-fast active:bg-ink/[0.05] aria-[current=page]:text-ink aria-expanded:text-ink"
            aria-current={onProduct && !sheet ? 'page' : undefined}
            aria-expanded={sheet}
            aria-haspopup="dialog"
            onClick={() => setSheet(!sheet)}
          >
            <ProductsIcon size={22} />
            <span className="text-[11px] font-medium leading-none">Products</span>
          </button>
          <ProSlot name="sidebarPro" part="tabs" siteId={siteId} collapsed={false} path={path} />
        </div>
      </nav>
      {sheet && <ProductsSheet online={online} live={path === '/live'} rows={rows} siteId={siteId} settingsSite={settingsSite} onClose={() => setSheet(false)} onAdd={onAdd} />}
    </>
  );
}

/** The Products sheet: rises from the tab bar, closes on Escape, a press outside or a pick, and hands focus back. */
function ProductsSheet({ online, live, rows, siteId, settingsSite, onClose, onAdd }: { online: number | null; live: boolean; rows: ProductRow[] | null; siteId: string | null; settingsSite: string | null; onClose: () => void; onAdd: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, []);
  const viewer = isViewer();
  return createPortal(
    <div className="fixed inset-0 z-[39] md:hidden" onMouseDown={() => onClose()}>
      <div className="absolute inset-0 bg-stone-900/20 dark:bg-black/50" style={{ animation: 'fd-fade var(--dur-base) var(--ease-out) both' }} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Products"
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        className="fd-sheet absolute inset-x-0 flex max-h-[72vh] flex-col rounded-t-[22px] bg-raised shadow-overlay outline-none"
      >
        <div className="flex h-12 shrink-0 items-center justify-between px-5 pt-1">
          <h2 className="text-[15px] font-[540] tracking-[-0.01em]">Products</h2>
          {rows && <span className="text-[13px] text-stone-400">{rows.length}</span>}
        </div>
        <div className="fd-sheet-list flex min-h-0 flex-col gap-px overflow-y-auto px-2 pb-2">
          {/* Live first: the globe of who is on the products now and where they bought. */}
          <a href="/live" className="fd-side-row mb-1 flex h-11 items-center gap-2.5 rounded-full pl-3 pr-3.5" aria-current={live ? 'page' : undefined} aria-label={liveLabel(online)} onClick={go('/live', onClose)}>
            <span className="flex shrink-0 text-stone-500">
              <LiveIcon />
            </span>
            <span className="min-w-0 flex-1 truncate">Live</span>
            <LiveBadge online={online} collapsed={false} />
          </a>
          {rows ? rows.map((r) => <ProductLink key={r.id} row={r} current={r.id === siteId} collapsed={false} onPick={onClose} />) : <ProductSkeleton collapsed={false} />}
          {rows && rows.length === 0 && <p className="px-3 py-2 text-[13px] text-stone-500">No products yet. Add your first website or app.</p>}
        </div>
        <div className="flex shrink-0 gap-2 border-t border-stone-200/80 px-4 py-3">
          {!viewer && (
            <button
              type="button"
              className="btn h-11 flex-1"
              onClick={() => {
                onClose();
                onAdd();
              }}
            >
              <PlusIcon size={16} />
              Add product
            </button>
          )}
          {settingsSite && (
            <a href={withPeriod(`/site/${settingsSite}/settings`)} className="btn h-11 flex-1" onClick={go(withPeriod(`/site/${settingsSite}/settings`), onClose)}>
              <SettingsIcon size={16} />
              Settings
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
