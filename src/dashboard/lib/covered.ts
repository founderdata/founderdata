// Problems another card on Home already shows, so "Worth a look" does not list them a second time. Pro's Needs you strip
// reports the Fix cards it holds (also the muted ones, which the owner asked not to see); core only filters.
import { useSyncExternalStore } from 'react';
import type { HomeData } from '../components/home/types';

type Item = HomeData['attention'][number];

/** The attention kinds that are also Fix cards on Needs you (pro/worker/today/fix.ts), under the same name. */
export const COVERABLE: ReadonlySet<Item['kind']> = new Set(['quiet', 'payments_stopped', 'webhook_refused']);

let covered: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

const keyOf = (kind: string, siteId: string) => `${kind}:${siteId}`;

/** Replace what is covered: one `[fix kind, site id]` pair per card. An empty list uncovers everything. */
export function setCovered(pairs: readonly (readonly [string, string])[]): void {
  const next = new Set(pairs.filter(([k]) => COVERABLE.has(k as Item['kind'])).map(([k, s]) => keyOf(k, s)));
  if (next.size === covered.size && [...next].every((k) => covered.has(k))) return;
  covered = next;
  listeners.forEach((l) => l());
}

// Whether Pro's strip has answered (a list or an error). Home holds "Worth a look" until then, so the card does not show
// an item and drop it a moment later when Needs you turns out to list it. Core and viewers have no strip: no wait.
let loaded = false;

/** The strip has its answer. Stays true for the tab, as the list does (the strip reads it through the tab's cache). */
export function setCoverLoaded(): void {
  if (loaded) return;
  loaded = true;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The items that no other Home card shows. */
export function withoutCovered<T extends Pick<Item, 'kind' | 'siteId'>>(items: T[], cover: ReadonlySet<string>): T[] {
  return cover.size ? items.filter((a) => !cover.has(keyOf(a.kind, a.siteId))) : items;
}

export const useCovered = (): ReadonlySet<string> => useSyncExternalStore(subscribe, () => covered, () => covered);

export const useCoverLoaded = (): boolean => useSyncExternalStore(subscribe, () => loaded, () => loaded);
