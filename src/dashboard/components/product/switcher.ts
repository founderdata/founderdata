import type { ProductRow } from '../shell/health';

/**
 * The product switcher's list logic (ProductSwitcher.tsx), kept apart from React so the tests can drive it: which rows a
 * filter leaves, and what a key does to the highlighted row.
 */

/** Rows whose name or domain holds the text: names that start with it first, then the rest, each in sidebar order. */
export function filterProducts(rows: ProductRow[], text: string): ProductRow[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return rows;
  const hit = (r: ProductRow) => r.name.toLowerCase().includes(needle) || (!r.domain.endsWith('.invalid') && r.domain.toLowerCase().includes(needle));
  const starts = (r: ProductRow) => r.name.toLowerCase().startsWith(needle) || r.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(needle));
  const found = rows.filter(hit);
  return [...found.filter(starts), ...found.filter((r) => !starts(r))];
}

export interface SwitcherState {
  /** The highlighted row in the filtered list. */
  at: number;
}

/** What a key in the filter field does: move the highlight, pick the row (`pick` is its id) or close. */
export function switcherKey(state: SwitcherState, key: string, shown: ProductRow[]): SwitcherState & { pick?: string; close?: boolean; handled: boolean } {
  const n = shown.length;
  switch (key) {
    case 'ArrowDown':
      return { at: n ? (state.at + 1) % n : 0, handled: true };
    case 'ArrowUp':
      return { at: n ? (state.at - 1 + n) % n : 0, handled: true };
    case 'Home':
      return { at: 0, handled: true };
    case 'End':
      return { at: Math.max(0, n - 1), handled: true };
    case 'Enter':
      return { ...state, pick: shown[Math.min(state.at, n - 1)]?.id, handled: true };
    case 'Escape':
      return { ...state, close: true, handled: true };
    default:
      return { ...state, handled: false };
  }
}

/** Where the highlight starts: on the open product, so one arrow press reaches its neighbour. */
export const startAt = (rows: ProductRow[], current: string) => Math.max(0, rows.findIndex((r) => r.id === current));

/**
 * The shortcut opens the switcher: P with no modifier, not while typing in a field, and not while a dialog (the ask
 * bar, a modal, a sheet) holds the page.
 */
export function isSwitcherShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'defaultPrevented'> & { target: EventTarget | null }, doc: Pick<Document, 'querySelector'> | null = typeof document === 'undefined' ? null : document): boolean {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.key !== 'p' && e.key !== 'P') return false;
  const t = e.target as (HTMLElement & { isContentEditable?: boolean }) | null;
  const tag = t && typeof t === 'object' && 'tagName' in t ? String(t.tagName).toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return false;
  if (doc?.querySelector('[aria-modal="true"]')) return false;
  return true;
}
