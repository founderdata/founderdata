import { useCallback, useEffect, useState } from 'react';

/**
 * The sidebar's width. Under 1280 px it is a 64 px rail of icons and dots, from 1280 px the full 232 px sidebar, and
 * under 768 px there is none (the phone's bottom tabs take over). The toggle overrides the width rule at any size, and
 * the choice stays in localStorage. index.html reads the same key before first paint, so keep the two in step.
 */
export const SIDEBAR_KEY = 'fd-sidebar';
export type SidebarPref = 'rail' | 'full' | null;

export const WIDE_QUERY = '(min-width: 1280px)';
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
