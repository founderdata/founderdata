import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { peek, prefetch, subscribe, whenQuiet } from '../../lib/cache';
import { lastSite } from '../../lib/lastSite';
import { matchRoute } from '../../lib/routes';
import { useApi } from '../../lib/useApi';
import { productRows, type HomeLike, type ProductRow, type SiteListRow } from './health';
import { usePeriod } from './period';

/** /api/sites is asked again on a page change once its answer is older than this, so the dots and counts stay current. */
const SITES_REFRESH_MS = 60_000;

/** The latest Brief answer this tab has seen, for any period, and whether the shell asked for one itself. */
let lastHome: HomeLike | null = null;
let asked = false;

/**
 * The Brief's answer, from the tab's cache: the one for `period` when the Brief loaded it, else the latest one for any
 * period (its rows then name their own period). A tab that opened on a product page has none: once the page's own
 * requests are done, the shell asks for the Brief's answer once, so the rows show the same numbers as the Brief.
 */
function useHomeAnswer(period: string, enabled: boolean): HomeLike | null {
  const url = `/api/home?period=${period}`;
  const entry = useSyncExternalStore(
    (cb) => subscribe(url, cb),
    () => peek<HomeLike>(url),
    () => peek<HomeLike>(url),
  );
  const fresh = entry.has && entry.data && Array.isArray(entry.data.sites) ? entry.data : null;
  if (fresh) lastHome = fresh;
  useEffect(() => {
    if (!enabled || fresh || lastHome || asked) return;
    asked = true;
    whenQuiet(() => {
      if (!peek(url).has) void prefetch(url);
    });
  }, [enabled, fresh, url]);
  return fresh ?? lastHome;
}

/** The product the address is about, or null off a product page. */
export function siteIdOf(path: string): string | null {
  const r = matchRoute(path);
  return r.page === 'dashboard' || r.page === 'settings' || r.page === 'notFound' ? r.siteId : null;
}

/**
 * What the shell shows about the products: the sorted rows with health and number, the online count across all of
 * them, and the product Settings opens (the open one, else the last one opened in this tab, else the first).
 */
export function useProducts(path: string, reload = 0, enabled = true) {
  const [period] = usePeriod();
  const [tick, setTick] = useState(0);
  const at = useRef(Date.now());
  useEffect(() => {
    if (Date.now() - at.current > SITES_REFRESH_MS) {
      at.current = Date.now();
      setTick((t) => t + 1);
    }
  }, [path]);
  const res = useApi<SiteListRow[]>(enabled ? '/api/sites' : null, reload + tick);
  const home = useHomeAnswer(period, enabled);
  const sites = Array.isArray(res.data) ? res.data : null;
  const rows: ProductRow[] | null = sites ? productRows(sites, home) : null;
  const open = siteIdOf(path);
  const last = lastSite();
  const settingsSite = open ?? (sites?.some((s) => s.id === last) ? last : (sites?.[0]?.id ?? null));
  const online = sites ? sites.reduce((n, s) => n + (s.online ?? 0), 0) : null;
  return { rows, online, siteId: open, settingsSite, error: res.error };
}
