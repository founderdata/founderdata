import type { Site } from '../../lib/api';
import { isPro, proUi } from '../../lib/pro';
import { matchRoute } from '../../lib/routes';
import { LENSES, SEARCH_PILLS, lensOf, searchPillOf, sectionPath, viewFit, type View } from '../../lib/sections';
import { withPeriod } from './period';

/**
 * Switching products keeps your place (docs/DESIGN.md, "Shell"). On a product page, a link to another product opens the
 * same section there: /site/A/plan goes to /site/B/plan, /site/A/seo/keywords to /site/B/seo/keywords. The sidebar's
 * product rows, the rail's tiles, the phone's Products sheet, the product header's switcher and the ask bar's product
 * results all use `productHref`.
 */

/** What the mapping needs to know about the product you switch to: whether it has a website and an iOS app. */
export interface PlaceTarget {
  id: string;
  /** An app-only product has a placeholder domain under .invalid (lib/siteKind.ts). */
  domain: string;
  app: boolean;
}

/** A sidebar row or a Site from /api/sites, as a PlaceTarget. */
export const placeTarget = (s: { id: string; domain: string; app?: boolean; app_bundle_id?: string | null }): PlaceTarget => ({ id: s.id, domain: s.domain, app: s.app ?? !!s.app_bundle_id });

/** Query keys that mean the same on every product: the period, a custom range and its grouping. Filters do not. */
const ANY_SECTION = ['period', 'from', 'to', 'granularity'];
/** Keys that mean the same on another product's copy of the same section: a card's open tab and a section's sub-view. */
const SAME_SECTION = ['tab', 'view'];

function keepQuery(search: string, keys: string[]): string {
  const from = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const [k, v] of from) if (keys.includes(k)) out.append(k, v);
  const s = out.toString();
  return s ? `?${s}` : '';
}

/** viewFit reads the domain and the bundle id to tell a website from an app; the other fields only mute a section. */
const asSite = (t: PlaceTarget) => ({ id: t.id, domain: t.domain, app_bundle_id: t.app ? 'app' : null }) as Site;

/**
 * The path after /site/<id> for the same place on another product. Sub-views that hold for any product stay
 * (/people/retention, /content/paths, every /seo view); one record's page falls back to its section's list
 * (a person, a recording, an error, an experiment, one page of Content).
 */
function sameSection(id: string, view: View, rest: string): string {
  switch (view) {
    case 'plan':
      return `/site/${id}/plan`;
    case 'people':
      return `/site/${id}${rest === '/people/retention' ? rest : '/people'}`;
    case 'content':
      return `/site/${id}${rest === '/content/paths' ? rest : '/content'}`;
    case 'seo':
      return `/site/${id}${/^\/seo(?:\/[\w-]+)?$/.test(rest) ? rest : '/seo'}`;
    default:
      return sectionPath(id, view);
  }
}

/** Of `items`, the one closest to position `at` that `ok` accepts; the earlier one on a tie. */
function nearest<T>(items: T[], at: number, ok: (t: T) => boolean): T | null {
  for (let d = 0; d < items.length; d++) {
    for (const i of d ? [at - d, at + d] : [at]) if (i >= 0 && i < items.length && ok(items[i])) return items[i];
  }
  return null;
}

/**
 * The view the product lacks, swapped for the nearest one in the same lens it has, else its Overview. In Search and AI
 * that is the nearest pill: Keywords on an app-only product opens App Store, App Store on a website opens AI answers.
 */
function fallback(target: PlaceTarget, view: View, path: string): string {
  const site = asSite(target);
  const fits = (v: View) => viewFit(site, v) !== 'elsewhere';
  const lens = LENSES.find((l) => l.id === lensOf(view));
  if (lens?.id === 'search') {
    const pills = SEARCH_PILLS.filter((p) => p.id !== 'links' || isPro);
    const on = searchPillOf(path);
    const at = Math.max(0, pills.findIndex((p) => p.id === on));
    const pill = nearest(pills, at, (p) => fits(p.view));
    if (pill) return `/site/${target.id}${pill.path}`;
  } else if (lens) {
    const v = nearest(lens.views, lens.views.indexOf(view), fits);
    if (v) return sectionPath(target.id, v);
  }
  return sectionPath(target.id, 'overview');
}

/**
 * The address of the same place on `target`, from the page at `path` (plus `search` and `hash`). Off a product page
 * (the Brief, the portfolio Plan, Live) it is the product's Overview with the period, as before.
 */
export function samePlaceFor(target: PlaceTarget, path: string, search = '', hash = ''): string {
  // The portfolio Plan (/plan, drawn by Pro outside matchRoute): a product link opens that product's own plan.
  if (/^\/plan\/?$/.test(path)) return withPeriod(`/site/${target.id}/plan`, search);
  const r = matchRoute(path);
  if (r.page === 'settings') return `/site/${target.id}/settings${keepQuery(search, ANY_SECTION)}${/^#[\w-]+$/.test(hash) ? hash : ''}`;
  if (r.page === 'notFound') return `/site/${target.id}${keepQuery(search, ANY_SECTION)}`;
  if (r.page !== 'dashboard') return withPeriod(`/site/${target.id}`, search);
  const rest = path.replace(/^\/site\/[\w-]+/, '').replace(/\/$/, '');
  if (viewFit(asSite(target), r.view) === 'elsewhere') return `${fallback(target, r.view, path)}${keepQuery(search, ANY_SECTION)}`;
  return `${sameSection(target.id, r.view, rest)}${keepQuery(search, [...ANY_SECTION, ...SAME_SECTION])}`;
}

/**
 * Where a product link goes from the page on screen: the same place on that product, or, for the product already open,
 * its Overview (the sidebar row is how you get back to the top of a product).
 */
export function productHref(target: PlaceTarget, loc: { pathname: string; search: string; hash: string } = window.location): string {
  const open = matchRoute(loc.pathname);
  const here = open.page === 'dashboard' || open.page === 'settings' || open.page === 'notFound' ? open.siteId : null;
  if (here === target.id) return withPeriod(`/site/${target.id}`, loc.search);
  return samePlaceFor(target, loc.pathname, loc.search, loc.hash);
}

/**
 * Pro's Plan page of one product (/site/<id>/plan). The Plan row is then the current page, so the product's own row and
 * the phone's Products tab stop carrying `aria-current`: one current page at a time.
 */
export const onProductPlan = (path: string): boolean => !!proUi?.slots.sidebarPro && /^\/site\/[^/]+\/plan\/?$/.test(path);
