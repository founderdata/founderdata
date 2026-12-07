import { useSyncExternalStore } from 'react';

/**
 * Whether a media query matches now, and again when it changes. For a block that is hidden by CSS on one screen size
 * but heavy to mount (a chart measures its box, and a box under `display: none` has no size): mount it only where it shows.
 */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => true,
  );
}
