import { useEffect, useRef, type MouseEvent } from 'react';
import { navigate } from '../../lib/nav';
import { isViewer, type Site } from '../../lib/api';
import { isPro } from '../../lib/pro';
import { LENSES, SECTION_LABELS, SUBVIEW_LABELS, carriedSearch, lensHome, lensOf, lensReady, lensViews, searchPillOf, searchPills, sectionUrl, viewFit, type Lens, type SearchPill, type View } from '../../lib/sections';
import { usePathname } from '../../lib/paths';
import { periodLabel, readPeriod, withPeriod } from '../shell/period';
import { SiteIcon } from '../Icons';
import { TYPE_LABEL, TypeGlyph, typeOf } from '../ProductType';
import { ProSlot } from '../ProSlot';
import { StatusChip, type StatusTone } from '../ui/StatusChip';
import { ScrollX } from '../ui/ScrollX';
import { productRows, type Performance } from '../shell/health';
import { useProducts } from '../shell/data';
import { ProductSwitcher } from './ProductSwitcher';

/** A falling product is neutral, not amber or red: red is for broken only (docs/DESIGN.md, "Color roles"). */
/** The chip's one word; the period it compares sits in its tooltip, so the chip fits the site's 24 px chips. */
const PERF_SHORT: Record<Exclude<Performance, 'broken' | 'unknown'>, string> = { growing: 'Growing', steady: 'Steady', falling: 'Falling' };
const PERF_TONE: Record<Exclude<Performance, 'broken' | 'unknown'>, StatusTone> = { growing: 'ok', steady: 'neutral', falling: 'neutral' };

/** A link that opens in the app, and keeps the browser's own behavior for a new tab or window. */
function go(href: string) {
  return (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(href);
  };
}

/** What kind of product it is, in two or three words: "Website", "iOS app", "Website and app". */
function kindLabel(site: Site) {
  const t = typeOf(site);
  if (t === 'website' && site.app_bundle_id) return 'Website and app';
  return TYPE_LABEL[t];
}

/**
 * The top of a product page: its name and kind, its health, and the two places beside the lenses (Plan and Settings).
 * The name opens the product switcher (ProductSwitcher.tsx), which keeps your place on the product you pick.
 */
export function ProductHeader({ site, view }: { site: Site; view: View | null }) {
  // The sidebar's own row (components/shell/health.ts productHealth), so the dot there and this chip always agree. Before
  // the list arrives, the same rule from this product's own fields.
  const { rows } = useProducts(typeof window === 'undefined' ? '/' : window.location.pathname);
  const health = rows?.find((r) => r.id === site.id) ?? productRows([site], null)[0];
  // The period goes with every link, so Plan and Settings open on the window the page shows.
  const plan = withPeriod(`/site/${site.id}/plan`);
  const settings = withPeriod(`/site/${site.id}/settings`);
  const install = withPeriod(`/site/${site.id}/settings#install`);
  const type = typeOf(site);
  return (
    <div className="flex items-center gap-x-4 pt-5 sm:pt-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {type === 'extension' || type === 'newsletter' ? (
          // An extension and a newsletter wear their type's glyph: a favicon says nothing about what the product is.
          <span aria-hidden="true" className="flex shrink-0">
            <TypeGlyph type={type} size={44} />
          </span>
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white ring-1 ring-inset ring-stone-200/70" aria-hidden="true">
            <SiteIcon domain={site.domain} app={!!site.app_bundle_id} size={22} />
          </span>
        )}
        <div className="min-w-0">
          <ProductSwitcher siteId={site.id} name={site.name} rows={rows} />
          {/* One chip tall at least, so a product without a chip does not sit the lens row a few pixels higher. */}
          <div className="mt-0.5 flex min-h-6 min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13px] text-stone-500">{kindLabel(site)}</span>
            {/* Two signals (docs/DESIGN.md, "Product health"): how the product performs, and, only once data is late, since when. */}
            {health.performance !== 'broken' && health.performance !== 'unknown' && <StatusChip tone={PERF_TONE[health.performance]} title={`${health.performanceText}, ${periodLabel(readPeriod()).toLowerCase()}`}>{PERF_SHORT[health.performance]}</StatusChip>}
            {(health.freshness || health.performance === 'broken') &&
              (isViewer() ? (
                <StatusChip tone={health.performance === 'broken' ? 'error' : 'warn'}>{health.freshness ?? health.performanceText}</StatusChip>
              ) : (
                // Late or broken: the chip opens the install check, where the tracker's state and the fix are.
                <a href={install} onClick={go(install)} className="rounded-full transition-opacity duration-fast hover:opacity-80" title="Check the install">
                  <StatusChip tone={health.performance === 'broken' ? 'error' : 'warn'}>{health.freshness ?? health.performanceText}</StatusChip>
                </a>
              ))}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <a href={plan} onClick={go(plan)} aria-current={view === 'plan' ? 'page' : undefined} aria-label="Plan" className={`btn-ghost btn-sm h-10 w-10 gap-1.5 px-0 sm:h-8 sm:w-auto sm:px-3 ${view === 'plan' ? 'bg-ink/[0.06] text-ink' : 'text-stone-500'}`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
          </svg>
          <span className="hidden sm:inline">Plan</span>
          {!isPro && <span className="hidden sm:inline-flex"><ProMark /></span>}
        </a>
        {!isViewer() && (
          <a href={settings} onClick={go(settings)} aria-label="Settings" className="btn-ghost btn-sm h-10 w-10 gap-1.5 px-0 text-stone-500 sm:h-8 sm:w-auto sm:px-3">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
            <span className="hidden sm:inline">Settings</span>
          </a>
        )}
      </div>
    </div>
  );
}

export const ProMark = () => <span className="rounded border border-stone-200 px-[3px] text-[9px] font-medium uppercase leading-[14px] tracking-wide text-stone-400">Pro</span>;

/**
 * The lens tabs under the product header, and the sub-view pills of the open lens when it has more than one view.
 * A lens with nothing behind it yet (no ad spend, no subscriptions) is a dashed ghost tab ("+ Spend") that opens the
 * lens with a line that says what it needs. Below sm the tabs scroll sideways, the open one kept in view.
 */
export function LensNav({ site, view }: { site: Site; view: View | null }) {
  const open = view ? lensOf(view) : null;
  const ready = LENSES.filter((l) => lensReady(site, l) || l.id === open);
  const ghosts = LENSES.filter((l) => !lensReady(site, l) && l.id !== open);
  const lens = LENSES.find((l) => l.id === open) ?? null;
  const pills = lens ? lensViews(site, lens, view) : [];
  const path = usePathname();
  // Search and AI: one row of pills across its three sections (lib/sections.ts SEARCH_PILLS), not a row per section.
  const searchOn = lens?.id === 'search' ? searchPillOf(path) : null;
  const search = lens?.id === 'search' ? searchPills(site, searchOn) : [];
  const row = useRef<HTMLDivElement>(null);
  // Bring the open lens into view on a phone without moving the page.
  useEffect(() => {
    const box = row.current;
    const scroller = box?.closest<HTMLElement>('.fd-scroll');
    const on = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!scroller || !on || scroller.scrollWidth <= scroller.clientWidth) return;
    const left = on.offsetLeft - box!.offsetLeft;
    if (left < scroller.scrollLeft || left + on.offsetWidth > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = Math.max(0, left - 24);
  }, [open]);
  return (
    <>
      <nav aria-label="Lenses" className="relative mt-5">
        <ScrollX focusable={false} className="min-w-0 max-w-full" label="Lenses">
          {/* The site's pill track: the lenses on a translucent tint, the open one raised. Ghost lenses follow it. */}
          <div ref={row} className="flex w-max items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-full bg-ink/[0.045] p-[3px]">
              {ready.map((l) => (
                <LensTab key={l.id} lens={l} site={site} on={l.id === open} ghost={!lensReady(site, l)} />
              ))}
            </div>
            {ghosts.map((l) => (
              <LensTab key={l.id} lens={l} site={site} on={false} ghost />
            ))}
          </div>
        </ScrollX>
      </nav>
      {lens?.id === 'search' && search.length > 1 && (
        <nav aria-label="Search and AI views" className="mt-3">
          <ScrollX focusable={false} className="min-w-0 max-w-full" label="Search and AI views">
            <div className="flex w-max items-center gap-1">
              {search.map((p) => (
                <SearchPillLink key={p.id} pill={p} site={site} on={p.id === searchOn} />
              ))}
            </div>
          </ScrollX>
        </nav>
      )}
      {lens && lens.id !== 'search' && pills.length > 1 && (
        <nav aria-label={`${lens.label} views`} className="mt-3">
          <ScrollX focusable={false} className="min-w-0 max-w-full" label={`${lens.label} views`}>
            <div className="flex w-max items-center gap-1">
              {pills.map((v) => (
                <SubviewPill key={v} v={v} site={site} on={v === view} />
              ))}
            </div>
          </ScrollX>
        </nav>
      )}
      {lens && !lensReady(site, lens) && <GhostLensLine lens={lens} site={site} />}
    </>
  );
}

function LensTab({ lens, site, on, ghost }: { lens: Lens; site: Site; on: boolean; ghost: boolean }) {
  const href = sectionUrl(site.id, lensHome(site, lens));
  const base = 'relative flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full text-[14px] font-medium tracking-[-0.01em] transition-[color,background-color,box-shadow] duration-fast sm:min-h-[34px]';
  return (
    <a
      href={href}
      onClick={go(href)}
      aria-current={on ? 'page' : undefined}
      title={ghost ? lens.about : undefined}
      className={`${base} ${ghost && !on ? 'text-stone-400 hover:text-stone-600' : on ? 'fd-raised-tab px-4 text-ink' : 'px-4 text-stone-500 hover:text-ink'}`}
    >
      {ghost && !on ? (
        <span className="flex h-[34px] items-center gap-1 rounded-full border border-dashed border-stone-300 px-3 text-[13px]">
          <span aria-hidden="true">+</span>
          {lens.label}
          <span className="sr-only">, not set up</span>
        </span>
      ) : (
        lens.label
      )}
    </a>
  );
}

function SubviewPill({ v, site, on }: { v: View; site: Site; on: boolean }) {
  const href = sectionUrl(site.id, v);
  const fit = viewFit(site, v);
  const label = SUBVIEW_LABELS[v] ?? SECTION_LABELS[v];
  const why = fit === 'elsewhere' ? (v === 'app' || v === 'aso' || v === 'appstore' || v === 'asa' ? 'needs an iOS app' : 'needs a website') : fit === 'muted' ? 'not set up' : null;
  return (
    <a
      href={href}
      onClick={go(href)}
      aria-current={on ? 'page' : undefined}
      title={why ? `${label}: ${why}` : undefined}
      className={`flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors duration-fast sm:min-h-[32px] ${
        on ? 'bg-ink/[0.07] text-ink' : why ? 'text-stone-400 hover:text-stone-600' : 'text-stone-500 hover:bg-ink/[0.045] hover:text-ink'
      }`}
    >
      {why && <span className="h-1.5 w-1.5 shrink-0 rounded-full border border-stone-400" aria-hidden="true" />}
      {label}
      {!isPro && <ProMark />}
      {why && <span className="sr-only">, {why}</span>}
    </a>
  );
}

function SearchPillLink({ pill, site, on }: { pill: SearchPill; site: Site; on: boolean }) {
  const href = `/site/${site.id}${pill.path}${carriedSearch(window.location.search)}`;
  return (
    <a
      href={href}
      onClick={go(href)}
      aria-current={on ? 'page' : undefined}
      className={`flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors duration-fast sm:min-h-[32px] ${
        on ? 'bg-ink/[0.07] text-ink' : 'text-stone-500 hover:bg-ink/[0.04] hover:text-ink'
      }`}
    >
      {pill.label}
      {!isPro && <ProMark />}
    </a>
  );
}

/** Under a ghost lens: what it shows, and the two ways to set it up. */
function GhostLensLine({ lens, site }: { lens: Lens; site: Site }) {
  const settings = withPeriod(`/site/${site.id}/settings#${lens.settings}`);
  const viewer = isViewer();
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-dashed border-stone-300 px-4 py-3">
      <p className="min-w-0 flex-1 basis-72 text-[13px] text-stone-600">
        <span className="font-medium text-ink">{lens.label} is not set up for {site.name}.</span> {lens.about}
        {viewer && ' The owner sets it up in Settings.'}
      </p>
      {!viewer && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <ProSlot name="handToAgent" siteId={site.id} title={`Set up ${lens.label} for ${site.name}`} evidence={lens.about} href={sectionUrl(site.id, lensHome(site, lens), '')} />
          <a className="btn btn-sm" href={settings} onClick={go(settings)}>
            Set up
          </a>
        </div>
      )}
    </div>
  );
}
