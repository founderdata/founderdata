import { useEffect, useRef, type RefObject } from 'react';

/**
 * Keyboard and pointer behavior for a menu that opens from a trigger inside `root` (the trigger carries
 * `aria-haspopup`; the panel is `role="menu"` or `.menu`). While it is open:
 *
 * - ArrowDown and ArrowUp move between its items (`role="menuitem…"`, else its links and buttons), from the trigger
 *   into the first or last item; Home and End jump to the ends. Inside a field (a date in the period menu) the arrows
 *   stay the field's.
 * - Escape closes it and puts focus back on the trigger, wherever focus was.
 * - Opening moves focus into it: onto the chosen item (`aria-checked`, `aria-pressed` or `aria-current`), else the first.
 * - Tab walks its items in page order. The menu closes when focus leaves it (Tab past the last item, Shift+Tab before
 *   the trigger), so a form inside a menu (the custom range) stays reachable.
 * - A press outside closes it and leaves focus where the press put it.
 *
 * `close()` from the returned helpers also puts focus back on the trigger when focus was inside the menu, before the
 * item's own action runs. So a dialog an item opens (a confirm) remembers the trigger and gives focus back to it.
 */
export function useMenu(open: boolean, setOpen: (open: boolean) => void, root: RefObject<HTMLElement | null>) {
  const set = useRef(setOpen);
  set.current = setOpen;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && set.current(false);
    const onKey = (e: KeyboardEvent) => {
      const el = root.current;
      if (!el) return;
      if (e.key === 'Escape') {
        set.current(false);
        menuTrigger(el)?.focus();
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      if (!active || !el.contains(active)) return;
      if (active.tagName === 'INPUT' || active.tagName === 'SELECT' || active.tagName === 'TEXTAREA') return;
      const list = menuItems(el);
      if (!list.length) return;
      const at = list.indexOf(active);
      const n = list.length;
      const next =
        e.key === 'ArrowDown' ? (at < 0 ? 0 : (at + 1) % n) : e.key === 'ArrowUp' ? (at < 0 ? n - 1 : (at - 1 + n) % n) : e.key === 'Home' && at >= 0 ? 0 : e.key === 'End' && at >= 0 ? n - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      list[next].focus();
    };
    const onOut = (e: FocusEvent) => {
      const el = root.current;
      const to = e.relatedTarget;
      if (el && to instanceof Node && !el.contains(to)) set.current(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    root.current?.addEventListener('focusout', onOut);
    // Focus goes in once the panel is drawn, unless something inside already took it (a field with autoFocus).
    const el = root.current;
    if (el) {
      const active = document.activeElement;
      if (!active || !el.contains(active) || active === menuTrigger(el)) {
        const list = menuItems(el);
        (list.find((x) => x.getAttribute('aria-checked') === 'true' || x.getAttribute('aria-pressed') === 'true' || x.hasAttribute('aria-current')) ?? list[0])?.focus({ preventScroll: true });
      }
    }
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      el?.removeEventListener('focusout', onOut);
    };
  }, [open, root]);
  return {
    /** Close the menu; when focus was inside it, focus goes back to the trigger first. */
    close: () => {
      const el = root.current;
      if (el && el.contains(document.activeElement) && document.activeElement !== menuTrigger(el)) menuTrigger(el)?.focus({ preventScroll: true });
      setOpen(false);
    },
  };
}

function menuTrigger(root: HTMLElement) {
  return root.querySelector<HTMLElement>('[aria-haspopup]') ?? root.querySelector<HTMLElement>('button');
}

function menuItems(root: HTMLElement): HTMLElement[] {
  const panel = root.querySelector<HTMLElement>('[role="menu"], .menu');
  if (!panel) return [];
  const roled = Array.from(panel.querySelectorAll<HTMLElement>('[role^="menuitem"]')).filter((x) => !x.hasAttribute('disabled'));
  if (roled.length) return roled;
  return Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
}
