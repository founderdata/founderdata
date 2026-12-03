import { useEffect } from 'react';

/**
 * The browser tab's title: what the page shows, then the product, as "Overview, ShipKit · FounderData". Tabs, history
 * and bookmarks then tell one page from another. Empty parts drop out; with none left it is "FounderData".
 */
export function pageTitle(...parts: (string | null | undefined | false)[]): string {
  const what = parts.filter(Boolean).join(', ');
  return what ? `${what} · FounderData` : 'FounderData';
}

/** Sets the tab's title while the component is on screen (pageTitle). */
export function useTitle(...parts: (string | null | undefined | false)[]): void {
  const title = pageTitle(...parts);
  useEffect(() => {
    document.title = title;
  }, [title]);
}
