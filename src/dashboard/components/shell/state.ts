import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

/**
 * The sidebar's width. Under 1024 px it is a 64 px rail of icons and dots, from 1024 px the full 232 px sidebar, and
 * under 768 px there is none (the phone's bottom tabs take over). The toggle overrides the width rule at any size, and
 * the choice stays in localStorage. index.html reads the same key before first paint, so keep the two in step.
 */
export const SIDEBAR_KEY = 'fd-sidebar';
export type SidebarPref = 'rail' | 'full' | null;

export const WIDE_QUERY = '(min-width: 1024px)';
export const PHONE_QUERY = '(max-width: 767px)';

export function sidebarPref(): SidebarPref {
  try {
    const v = localStorage.getItem(SIDEBAR_KEY);
    return v === 'rail' || v === 'full' ? v : null;
  } catch {
    return null;
  }
}

function savePref(p: SidebarPref) {
  try {
    if (p) localStorage.setItem(SIDEBAR_KEY, p);
    else localStorage.removeItem(SIDEBAR_KEY);
  } catch {
    // Storage blocked: the choice holds until the tab closes.
  }
}

/** Whether the sidebar draws as a rail: the saved choice, else the window's width. */
export const isRail = (pref: SidebarPref, wide: boolean) => (pref ? pref === 'rail' : !wide);

function useMedia(query: string): boolean {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [on, setOn] = useState(get);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const change = () => setOn(m.matches);
    change();
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, [query]);
  return on;
}

/** The sidebar's state: rail or full, phone or not, and the toggle. Sets `data-side` on <html> for the CSS width. */
export function useSidebar() {
  const wide = useMedia(WIDE_QUERY);
  const phone = useMedia(PHONE_QUERY);
  const [pref, setPref] = useState<SidebarPref>(sidebarPref);
  const rail = isRail(pref, wide);
  useEffect(() => {
    document.documentElement.dataset.side = rail ? 'rail' : 'full';
  }, [rail]);
  const toggle = useCallback(() => {
    const next: SidebarPref = rail ? 'full' : 'rail';
    // A choice that matches the width rule is no choice: forget it, so the rule applies again.
    const stored = next === (wide ? 'full' : 'rail') ? null : next;
    savePref(stored);
    setPref(stored);
  }, [rail, wide]);
  return { rail, phone, toggle };
}

// ---------------------------------------------------------------------------------------------------------------------
// The Needs you count

/** What waits on the owner: rows that are broken, and the rest. The Brief's headline says the same two numbers. */
export interface NeedsCount {
  broken: number;
  waiting: number;
}

let shownNeeds: NeedsCount | null = null;
const needsListeners = new Set<() => void>();

/**
 * The Brief writes here the count its headline shows, whoever made the list: core's (needsCounts(coreNeedsYou(...)) in
 * components/home/brief.ts) or Pro's queue, which reports through the `briefNeedsYou` slot's `onCount`. The sidebar's
 * Brief badge and the phone's Brief tab read it with useShownNeeds(), so badge and headline never disagree.
 *
 * Hook for Pro: the `sidebarPro` slot calls setShownNeeds({ broken, waiting }) on every page, from the same queue the
 * Brief shows, and again whenever the queue changes (an item done, snoozed or handed off). The last value written wins
 * until the tab reloads. In a core build, until anything writes, the shell counts core's list from the cached Brief
 * answer (components/shell/data.ts). In a Pro build it waits for Pro's count and shows no badge until then, so the
 * badge never shows a number the Brief would not.
 */
export function setShownNeeds(c: NeedsCount | null): void {
  if (c === shownNeeds || (c && shownNeeds && c.broken === shownNeeds.broken && c.waiting === shownNeeds.waiting)) return;
  shownNeeds = c;
  for (const f of needsListeners) f();
}

/** The last count the Brief showed in this tab, or null before it showed one. */
export function useShownNeeds(): NeedsCount | null {
  return useSyncExternalStore(
    (cb) => {
      needsListeners.add(cb);
      return () => needsListeners.delete(cb);
    },
    () => shownNeeds,
    () => shownNeeds,
  );
}

/**
 * The Brief's badge (round 3, decision 6): every item in Needs you, which is everything that waits on the owner. Ink,
 * with a red dot when some of them are broken (CountBadge). `label` is its screen-reader words and its tooltip, and
 * says what the number counts, so it never reads as the Inbox's unread threads.
 */
export function needsBadge(c: NeedsCount | null): { count: number; broken: boolean; label: string } | null {
  if (!c) return null;
  const count = c.broken + c.waiting;
  if (!count) return null;
  const wait = `Needs you: ${count} ${count === 1 ? 'thing waits' : 'things wait'} on you`;
  const label = !c.broken ? wait : c.broken === count ? `${wait}, ${count === 1 ? 'and it is broken' : 'all broken'}` : `${wait}, ${c.broken} of them broken`;
  return { count, broken: c.broken > 0, label };
}
