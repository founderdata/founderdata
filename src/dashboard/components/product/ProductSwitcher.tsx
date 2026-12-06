import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { navigate } from '../../lib/nav';
import { SiteIcon } from '../home/shared';
import { PERFORMANCE_DOT, type ProductRow } from '../shell/health';
import { placeTarget, samePlaceFor } from '../shell/place';
import { filterProducts, isSwitcherShortcut, startAt, switcherKey } from './switcher';

const PHONE = '(max-width: 767px)';

const icon = (r: ProductRow) => ({ type: r.type as 'website', kind: r.app ? ('app' as const) : ('web' as const), domain: r.domain });

/**
 * The product name in the product header, as a button that opens the switcher (docs/DESIGN.md, "Product page"): a
 * filter field, every product with its icon, health dot and number in the sidebar's order, the open one checked.
 * Arrow keys move, Enter opens, Escape closes and puts focus back on the name. Picking a product keeps your place
 * (shell/place.ts). P opens it from anywhere on a product page. On a phone it opens as a sheet.
 */
export function ProductSwitcher({ siteId, name, rows }: { siteId: string; name: string; rows: ProductRow[] | null }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (open || !isSwitcherShortcut(e)) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  };
  const pick = (id: string) => {
    const row = rows?.find((r) => r.id === id);
    if (!row || id === siteId) return close();
    setOpen(false);
    navigate(samePlaceFor(placeTarget(row), window.location.pathname, window.location.search, window.location.hash));
  };
  return (
    <div className="relative min-w-0">
      {/* -mx-1.5 lines the name up with the line under it. The parent sizes to the button minus those 12 px, so the cap
          gives them back: max-w-full would cut every name that is wider than the line under it. */}
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${name}. Switch product`}
        title={`Switch product (P)`}
        onClick={() => (open ? close() : setOpen(true))}
        className="group -mx-1.5 flex min-w-0 max-w-[calc(100%+0.75rem)] items-center gap-1.5 rounded-[10px] px-1.5 text-left transition-colors duration-fast hover:bg-ink/[0.045] aria-expanded:bg-ink/[0.06]"
      >
        <span className="truncate text-[26px] font-[480] leading-8 tracking-[-0.035em] text-ink">{name}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-stone-400 transition-colors duration-fast group-hover:text-ink" aria-hidden="true">
          <path d="m7 9 5-5 5 5M7 15l5 5 5-5" />
        </svg>
      </button>
      {open && <SwitcherPanel listId={listId} siteId={siteId} rows={rows} onPick={pick} onClose={close} trigger={trigger} />}
    </div>
  );
}

function usePhone() {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE).matches);
  useEffect(() => {
    const m = window.matchMedia(PHONE);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}

function SwitcherPanel({
  listId,
  siteId,
  rows,
  onPick,
  onClose,
  trigger,
}: {
  listId: string;
  siteId: string;
  rows: ProductRow[] | null;
  onPick: (id: string) => void;
  onClose: (refocus?: boolean) => void;
  trigger: React.RefObject<HTMLButtonElement | null>;
}) {
  const phone = usePhone();
  const [text, setText] = useState('');
  const all = rows ?? [];
  const shown = useMemo(() => filterProducts(all, text), [all, text]);
  const [at, setAt] = useState(() => startAt(all, siteId));
  const pickAt = Math.min(at, Math.max(0, shown.length - 1));
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    // A phone gets the sheet with focus on it, not in the field: the keyboard would cover the list.
    if (!phone) input.current?.focus({ preventScroll: true });
    // Escape closes it wherever focus is inside (the sheet's Close button too); the field handles its own.
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && close.current();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  // A press outside closes it, and focus stays where the press put it (on a phone the sheet's backdrop takes the press).
  useEffect(() => {
    if (phone) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || trigger.current?.contains(t)) return;
      close.current(false);
    };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [phone, trigger]);
  useEffect(() => {
    const ul = list.current;
    const el = ul?.querySelector<HTMLElement>('[data-active="true"]');
    if (!ul || !el) return;
    if (el.offsetTop < ul.scrollTop) ul.scrollTop = el.offsetTop - 6;
    else if (el.offsetTop + el.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = el.offsetTop + el.offsetHeight - ul.clientHeight + 6;
  }, [pickAt]);
  const optionId = (id: string) => `${listId}-${id}`;
  const body = (
    <>
      <div className="flex items-center gap-2.5 border-b border-stone-200/70 px-3.5">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" className="shrink-0 text-stone-400" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={shown[pickAt] ? optionId(shown[pickAt].id) : undefined}
          aria-label="Find a product"
          placeholder="Find a product"
          className={`w-full bg-transparent outline-none placeholder:text-stone-400 ${phone ? 'h-12 text-[16px]' : 'h-11 text-[14px]'}`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && !phone) return onClose(false);
            const r = switcherKey({ at: pickAt }, e.key, shown);
            if (!r.handled) return;
            e.preventDefault();
            e.stopPropagation();
            if (r.close) return onClose();
            if (r.pick) return onPick(r.pick);
            setAt(r.at);
          }}
        />
      </div>
      <ul ref={list} id={listId} role="listbox" aria-label="Products" className={`overflow-y-auto overscroll-contain p-1.5 ${phone ? 'min-h-0 flex-1' : 'max-h-[min(56vh,420px)]'}`}>
        {!rows && <li className="px-3 py-2.5 text-[13px] text-stone-500">Loading products</li>}
        {rows && shown.length === 0 && <li className="px-3 py-2.5 text-[13px] text-stone-500">No product matches "{text.trim()}"</li>}
        {shown.map((r, n) => (
          <SwitcherRow key={r.id} id={optionId(r.id)} row={r} current={r.id === siteId} active={n === pickAt} phone={phone} onHover={() => n !== pickAt && setAt(n)} onPick={() => onPick(r.id)} />
        ))}
      </ul>
      {!phone && (
        <div className="flex items-center gap-3 border-t border-stone-200/70 bg-stone-50/60 px-3.5 py-2 text-[12px] text-stone-400 [@media(pointer:coarse)]:hidden">
          <span className="flex items-center gap-1">
            <span className="kbd">↑</span>
            <span className="kbd">↓</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="kbd">↵</span> opens
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <span className="kbd">P</span> opens this list
          </span>
        </div>
      )}
    </>
  );
  if (phone) return <SwitcherSheet onClose={() => onClose()}>{body}</SwitcherSheet>;
  return (
    <div ref={box} className="pop pop-in absolute left-[-6px] top-full z-40 mt-1.5 flex w-[min(340px,calc(100vw-32px))] origin-top-left flex-col overflow-hidden" role="dialog" aria-label="Switch product">
      {body}
    </div>
  );
}

function SwitcherRow({ id, row, current, active, phone, onHover, onPick }: { id: string; row: ProductRow; current: boolean; active: boolean; phone: boolean; onHover: () => void; onPick: () => void }) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      aria-current={current ? 'page' : undefined}
      data-active={active}
      onMouseMove={onHover}
      // The field keeps focus: a press on a row must not blur it before the pick runs.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
      title={row.value ? `${row.performanceText}. ${row.valueText}: ${row.value}` : row.performanceText}
      className={`flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 text-stone-600 transition-colors duration-fast data-[active=true]:bg-ink/[0.06] data-[active=true]:text-ink ${phone ? 'min-h-12 text-[15px]' : 'min-h-9 text-[13.5px]'} ${current ? 'font-medium text-ink' : ''}`}
    >
      <span className="relative flex shrink-0" aria-hidden="true">
        <SiteIcon site={icon(row)} size={16} />
        <span className={`absolute -bottom-[3px] -right-[3px] h-[7px] w-[7px] rounded-full ring-2 ring-raised ${PERFORMANCE_DOT[row.performance]}`} />
      </span>
      <span className="min-w-0 flex-1 truncate">
        {row.name}
        <span className="sr-only">
          . {row.performanceText}
          {row.value ? `. ${row.valueText}: ${row.value}` : ''}
          {current ? '. Open now' : ''}
        </span>
      </span>
      {row.value && (
        <span className="shrink-0 text-[12px] tabular-nums text-stone-400" aria-hidden="true">
          {row.value}
        </span>
      )}
      <span className="flex w-4 shrink-0 justify-center text-stone-500" aria-hidden="true">
        {current && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
    </li>
  );
}

/** The phone's version: a sheet from the bottom, like the Products sheet, with the same list. */
function SwitcherSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[45]" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-stone-900/20 dark:bg-black/50" style={{ animation: 'fd-fade var(--dur-base) var(--ease-out) both' }} aria-hidden="true" />
      <div
        ref={(el) => {
          if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Switch product"
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute inset-x-0 bottom-0 flex max-h-[78vh] outline-none flex-col overflow-hidden rounded-t-[22px] bg-raised pb-[env(safe-area-inset-bottom)] shadow-overlay"
        style={{ animation: 'fd-sheet-in var(--dur-slow) var(--ease-out) both' }}
      >
        <div className="flex h-11 shrink-0 items-center justify-between px-5 pt-1">
          <h2 className="text-[15px] font-[540] tracking-[-0.01em]">Switch product</h2>
          <button type="button" className="btn-ghost btn-sm -mr-2 h-9 px-3 text-stone-500" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
