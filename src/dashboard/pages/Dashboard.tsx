import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { navigate } from '../App';
import { GoalsPanel } from '../components/GoalsPanel';
import { OverviewCard } from '../components/OverviewCard';
import { Panel, renderLabel } from '../components/Panel';
import { RevenuePanel } from '../components/RevenuePanel';
import { Header } from '../components/Header';
import { Toolbar } from '../components/Toolbar';
import { withPeriod } from '../components/shell/period';
import { RouteFallback } from '../components/ui/RouteFallback';
import { ProSlot } from '../components/ProSlot';
import { useChartNotes, useNoteImpacts } from '../components/ChartNotes';
import { VisitorModal } from '../components/VisitorModal';
import { isViewer, qs, type Overview, type Query, type Site } from '../lib/api';
import { DashContext, useDash, type Dash } from '../lib/context';
import { currencyDecimals, fmtDateTime, fmtMoney, propLabel } from '../lib/format';
import { Views } from '../lib/pages';
import { useApi } from '../lib/useApi';
import { rememberSite } from '../lib/lastSite';
import { usePathname } from '../lib/paths';
import { queryProblem, useQueryState } from '../lib/useQueryState';
import { isAppOnly } from '../lib/siteKind';
import { SiteTimezoneNote } from '../components/ReportingTimezone';
import { SECTION_LABELS, sectionState, viewsFor, type SectionSetup, type View } from '../lib/sections';
import { SITE_PAGE } from '../lib/layout';
import { useTitle } from '../lib/title';
import { overviewViews } from '../lib/routes';
import { closeVisitor as closeVisitorUrl, openVisitor as openVisitorUrl, URL_EVENT, useSearchParam } from '../lib/urlState';
import { EmptyIcons, EmptyState } from '../components/ui/EmptyState';
import { Segmented } from '../components/ui/Segmented';
import { BREAKDOWN_CARDS, PLATFORM_CARD, type BreakdownTab } from '../../shared/dashboard-tabs';
import { ErrorState } from '../components/ui/ErrorState';
import { EvidenceProvider } from '../components/evidence/EvidenceDrawer';
import { StoryLine } from '../components/product/StoryLine';
import { typeOf } from '../components/ProductType';

const FILTER_LABELS: Record<string, { label: string; dim: string }> = {
  channel: { label: 'Channel', dim: 'channel' },
  source: { label: 'Referrer', dim: 'source' },
  utm_campaign: { label: 'Campaign', dim: 'campaign' },
  utm_term: { label: 'Keyword', dim: 'keyword' },
  utm_source: { label: 'UTM source', dim: 'utm_source' },
  utm_medium: { label: 'UTM medium', dim: 'utm_medium' },
  ref: { label: 'Ref', dim: 'ref' },
  country: { label: 'Country', dim: 'country' },
  region: { label: 'Region', dim: 'region' },
  city: { label: 'City', dim: 'city' },
  browser: { label: 'Browser', dim: 'browser' },
  os: { label: 'OS', dim: 'os' },
  device: { label: 'Device', dim: 'device' },
  page: { label: 'Visited page', dim: 'page' },
  entry_page: { label: 'Entry page', dim: 'entry_page' },
  exit_page: { label: 'Exit page', dim: 'exit_page' },
  hostname: { label: 'Hostname', dim: 'hostname' },
  platform: { label: 'Platform', dim: 'platform' },
  app_version: { label: 'App version', dim: 'app_version' },
  language: { label: 'Language', dim: 'language' },
  click_network: { label: 'Ad click', dim: 'click_network' },
  goal: { label: 'Completed goal', dim: 'goal' },
};

/** Overview for the whole site, the website or the app. It sets the platform filter ("Web" or "iOS"). */
function PlatformSwitch({ value, onChange }: { value: string | undefined; onChange: (platform: string | null) => void }) {
  return (
    <Segmented
      size="sm"
      label="Platform"
      options={[
        { label: 'Web and app', value: 'all' },
        { label: 'Web', value: 'Web' },
        { label: 'App', value: 'iOS' },
      ]}
      value={value ?? 'all'}
      onChange={(v) => onChange(v === 'all' ? null : v)}
    />
  );
}

/**
 * A site's page: the header with the section row, then the open section. `view` null is an address under the site that
 * no section has; the header and section row stay, so the way back is one click, and the page says what went wrong.
 */
export function Dashboard({ siteId, view }: { siteId: string; view: View | null }) {
  const [q, update] = useQueryState();
  const [reloadKey, setReloadKey] = useState(0);
  // The open visitor lives in ?visitor=, so Back closes the profile and a link can open it.
  const visitor = useSearchParam('visitor');
  const openVisitor = useCallback((id: string) => openVisitorUrl(id), []);
  const closeVisitor = () => closeVisitorUrl();
  const [sitesReload, setSitesReload] = useState(0);
  const { data: sites, outdated: sitesOutdated, error: sitesError } = useApi<Site[]>('/api/sites', sitesReload);
  const site = sites?.find((s) => s.id === siteId);
  // Notifications and other pages outside a site start their site pickers on the one opened last (lib/lastSite.ts).
  useEffect(() => {
    if (site) rememberSite(site.id);
  }, [site?.id]);
  // /seo/plan was the SEO tab's Plan and work view: it is the product's Plan now, at its own address.
  useEffect(() => {
    if (view !== 'plan' || !/\/seo\/plan\/?$/.test(window.location.pathname)) return;
    window.history.replaceState(window.history.state, '', `/site/${siteId}/plan${window.location.search}${window.location.hash}`);
    window.dispatchEvent(new Event(URL_EVENT));
  }, [view, siteId]);
  // Only the sections that draw the overview's numbers ask for it (lib/routes.ts overviewViews); the toolbar works out
  // the period without it. Another section's useApi keeps the last answer, so the null below hides it here too.
  // A link whose filters no route takes (a hand-made one, an old bookmark) asks for nothing: the page says it once.
  const problem = queryProblem(q);
  const wantsOverview = view !== null && overviewViews.includes(view) && !problem;
  const overviewRes = useApi<Overview>(site && wantsOverview ? `/api/sites/${siteId}/overview?${qs(q)}` : null, reloadKey);
  const overview = wantsOverview ? overviewRes.data : null;
  // Fresh numbers when you come back to the tab after a minute or more; there is no refresh button.
  useEffect(() => {
    let last = Date.now();
    const on = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 60_000) return;
      last = Date.now();
      setReloadKey((k) => k + 1);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  // The site's other sections load when the browser is idle, so the section menu opens them without a wait.
  const sections = site ? viewsFor(site).join() : '';
  useEffect(() => {
    if (!sections) return;
    const run = () => {
      for (const v of sections.split(',') as View[]) if (v !== 'overview') Views[v].preload();
    };
    const id = 'requestIdleCallback' in window ? (window as any).requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 1500);
    return () => ('cancelIdleCallback' in window ? (window as any).cancelIdleCallback(id) : clearTimeout(id));
  }, [sections]);

  const addFilter = useCallback((key: string, value: string) => update({ filters: { ...q.filters, [key]: value } }), [q.filters, update]);
  const removeFilter = (key: string) => {
    const { [key]: _, ...rest } = q.filters;
    update({ filters: rest });
  };

  const dash: Dash | null = useMemo(() => {
    if (!site) return null;
    const decimals = overview?.decimals ?? currencyDecimals(site.currency);
    return {
      site,
      q,
      reloadKey,
      decimals,
      money: (minor, compact) => fmtMoney(minor, site.currency, decimals, compact),
      moneyIn: (minor, currency) =>
        currency === site.currency ? fmtMoney(minor, currency, decimals) : fmtMoney(minor, currency, currencyDecimals(currency)),
      addFilter,
      openVisitor,
    };
  }, [site, q, reloadKey, overview?.decimals, addFilter, openVisitor]);
  // A view inside a section names itself in the tab: "People retention, ShipKit".
  const pathname = usePathname();
  const viewTitle = view === 'people' && /\/people\/retention\/?$/.test(pathname) ? 'People retention' : view ? SECTION_LABELS[view] : 'Page not found';
  useTitle(site && viewTitle, site?.name);

  // A list from before a write (a site was just added) may not hold this site yet: wait for the fresh one.
  if (sites && !site && !sitesOutdated) {
    return (
      <SiteProblem>
        <EmptyState
          icon={EmptyIcons.search}
          heading="h1"
          title="There is no product with this address"
          action={
            <button className="btn-dark" onClick={() => navigate('/')}>
              Back to the Brief
            </button>
          }
        >
          No product here has the id <span className="break-all rounded-md bg-ink/[0.055] px-1.5 py-px font-mono text-[12px] text-ink">{siteId}</span>. It may have been deleted, or the link has a typo.
        </EmptyState>
      </SiteProblem>
    );
  }
  // The list of sites did not load, so the page cannot say which site this is: say so where the page would be.
  if (!sites && sitesError) {
    return (
      <SiteProblem>
        <h1 className="sr-only">Site</h1>
        <ErrorState message={sitesError} retry={() => setSitesReload((n) => n + 1)} />
      </SiteProblem>
    );
  }
  // The sites list is not here yet (a cached one makes this a single frame): hold the page's shape.
  if (!dash || !site) return <RouteFallback kind="site" />;
  // An app with no website: a placeholder domain, or no web visit in the last 90 days.
  const appOnly = !!site.app_bundle_id && (isAppOnly(site) || overview?.kind === 'app');
  // Platform splits web from app, so it says something only for a site with both and no platform filter. App versions
  // exist only for app sessions. A website alone gets neither, rather than a card with one "Web" row.
  const platformTabs = PLATFORM_CARD.filter((t) =>
    t.dim === 'platform' ? !!site.app_bundle_id && !appOnly && !q.filters.platform : !!site.app_bundle_id && q.filters.platform !== 'Web',
  );

  const filters = Object.entries(q.filters);
  // A site with a web and an app side switches between them in the Overview's chart header, which also shows the state: no chip for it.
  // An app with no web visits has nothing to switch to.
  const platformSwitch = view === 'overview' && !!site.app_bundle_id && !appOnly;
  if (view === null) return <MissingPage site={site} sites={sites!} q={q} update={update} />;
  const shownFilters = platformSwitch ? filters.filter(([k]) => k !== 'platform') : filters;
  // A section this site cannot use yet (no app, no website, no subscription provider) shows its setup step instead.
  const setup = sectionState(site, view).setup;
  const banner = 'mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-inset bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900';
  return (
    <DashContext.Provider value={dash}>
      <EvidenceProvider>
      <div className={SITE_PAGE}>
        <Toolbar
          site={site}
          sites={sites!}
          q={q}
          update={update}
          overview={overview}
          view={view}
          // The one period control stays on every lens (docs/DESIGN.md, "One period"). A source that cannot follow it,
          // such as Search Console two days behind, says its own window next to its numbers. The Plan has no period.
          hidePeriod={view === 'plan'}
        />
        {/* The page's one h1, for screen readers: the Plan and a page's detail draw a visible one of their own. */}
        {view !== 'plan' && !window.location.pathname.includes('/content/page/') && (
          <h1 className="sr-only">
            {SECTION_LABELS[view]}, {site.name}
          </h1>
        )}
        <SiteTimezoneNote site={site} />

        {site.capped_at && (
          <div className={banner}>
            {site.write_cap
              ? `This site hit its daily write cap at ${fmtDateTime(site.capped_at, site.timezone)}.`
              : `Your sites used up the rows they share under the automatic write cap at ${fmtDateTime(site.capped_at, site.timezone)}.`}{' '}
            Until 00:00 UTC, website events are dropped and the app holds its events on the phone, sending them after the reset.{' '}
            <button className="font-medium underline underline-offset-2" onClick={() => navigate(`/site/${site.id}/settings#write-cap`)}>
              Change the cap
            </button>
          </div>
        )}

        {site.app_rejected_at && !site.app_bundle_id && (
          <div className={banner}>
            An iOS app sent events to this site at {fmtDateTime(site.app_rejected_at, site.timezone)}, and the server refused them because the site
            has no bundle id. The app drops refused events.{' '}
            <button className="font-medium underline underline-offset-2" onClick={() => navigate(`/site/${site.id}/settings#general`)}>
              Add the bundle id
            </button>
          </div>
        )}

        {shownFilters.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {shownFilters.map(([k, v]) => (
              <span key={k} className="chip h-8 pl-3 pr-1 text-[13px] font-normal">
                <span className="text-stone-500">{FILTER_LABELS[k]?.label ?? propLabel(k) ?? k}</span>
                <span className="flex items-center gap-1.5 font-medium text-ink">{renderLabel(FILTER_LABELS[k]?.dim ?? k, { label: v || null })}</span>
                <button className="fd-hit flex h-6 w-6 items-center justify-center rounded-full text-stone-500 hover:bg-ink/[0.08] hover:text-ink" onClick={() => removeFilter(k)} aria-label="Remove filter">
                  ✕
                </button>
              </span>
            ))}
            {shownFilters.length > 1 && (
              <button className="btn-ghost btn-sm" onClick={() => update({ filters: {} })}>
                Clear all
              </button>
            )}
          </div>
        )}

        <div className="mt-4">
          {setup ? (
            <SectionSetupState setup={setup} siteId={site.id} />
          ) : problem ? (
            <div className="card">
              <EmptyState
                icon={EmptyIcons.search}
                title={problem.count === 1 ? 'This filter does not work' : 'These filters do not work'}
                action={
                  <button className="btn-dark" onClick={() => update({ filters: problem.filters })}>
                    {problem.count === 1 ? 'Clear the filter' : 'Clear these filters'}
                  </button>
                }
              >
                {problem.text}
              </EmptyState>
            </div>
          ) : view === 'overview' ? (
            <OverviewView
              overview={overview}
              error={wantsOverview && !overview ? overviewRes.error : null}
              retry={() => setReloadKey((k) => k + 1)}
              platformTabs={platformTabs}
              controls={platformSwitch ? <PlatformSwitch value={q.filters.platform} onChange={(p) => (p ? addFilter('platform', p) : removeFilter('platform'))} /> : undefined}
            />
          ) : (
            // Each section is its own chunk; the toolbar above stays put while it loads.
            <Suspense fallback={<RouteFallback kind="section" />}>
              {view === 'plan' ? (
                <Views.plan />
              ) : view === 'seo' ? (
                <Views.seo />
              ) : view === 'ai' ? (
                <Views.ai />
              ) : view === 'content' ? (
                <Views.content />
              ) : view === 'app' ? (
                <Views.app overview={overview} />
              ) : view === 'aso' ? (
                <Views.aso />
              ) : view === 'appstore' ? (
                <Views.appstore />
              ) : view === 'subscriptions' ? (
                <Views.subscriptions />
              ) : view === 'paid' ? (
                <Views.paid />
              ) : view === 'ads' ? (
                <Views.ads />
              ) : view === 'asa' ? (
                <Views.asa />
              ) : view === 'people' ? (
                <Views.people />
              ) : view === 'recordings' ? (
                <Views.recordings />
              ) : view === 'errors' ? (
                <Views.errors />
              ) : view === 'experiments' ? (
                <Views.experiments />
              ) : (
                <Views.dropoff appOnly={appOnly} />
              )}
            </Suspense>
          )}
        </div>

        <p className="mt-10 text-center text-xs text-stone-400">
          {/* The SEO tab mixes two clocks: Search Console counts Pacific days, FounderData the site's timezone. */}
          {view === 'seo' ? `Search Console days: Pacific. FounderData: ${site.timezone}` : `Times in ${site.timezone}`} · {site.currency}
          {site.app_bundle_id ? ', App Store purchases gross' : ''} ·{' '}
          <button className="fd-hit underline-offset-2 hover:text-ink hover:underline" onClick={() => navigate(withPeriod(`/site/${site.id}/settings`))}>
            Settings and install
          </button>
        </p>
      </div>
      <VisitorModal key={visitor ?? 'none'} visitorId={visitor} onClose={closeVisitor} />
      </EvidenceProvider>
    </DashContext.Provider>
  );
}

/** The one-screen setup step of a muted section: what it needs and the Settings card that does it. Viewers get the text only. */
function SectionSetupState({ setup, siteId }: { setup: SectionSetup; siteId: string }) {
  return (
    <div className="card">
      <EmptyState
        icon={EmptyIcons.plug}
        title={setup.title}
        action={
          isViewer() ? undefined : (
            <button className="btn-dark" onClick={() => navigate(`/site/${siteId}/settings#${setup.settings}`)}>
              {setup.action}
            </button>
          )
        }
      >
        {setup.body}
        {isViewer() && ' The owner does this in Settings.'}
      </EmptyState>
    </div>
  );
}

/** The Overview: KPI row and chart, four breakdowns, revenue by provider, the customers, goals and changes, and email. */
function OverviewView({
  overview,
  platformTabs,
  controls,
  error,
  retry,
}: {
  overview: Overview | null;
  platformTabs: BreakdownTab[];
  controls?: ReactNode;
  /** The overview request failed and nothing is on screen: the KPI card says so in place, with the server's words. */
  error?: string | null;
  retry?: () => void;
}) {
  const { site } = useDash();
  // Chart notes (ChartNotes.tsx): markers on the chart and the Changes tab under the breakdowns.
  const notes = useChartNotes();
  const impacts = useNoteImpacts(notes.list);
  const payments = site.payments_connected !== false;
  const ptype = typeOf(site);
  const counted = ptype === 'extension' || ptype === 'newsletter';
  // The four breakdown cards (src/shared/dashboard-tabs.ts), each keeping its open tab in ?tab=, then the app platform
  // card and the revenue card when the site has them.
  const cards = [
    // An extension or a newsletter counts events, not visits: its Channel, Page and Browser cards step aside when they
    // hold one row or none ("Chrome 717"), so the page leads with what the product counts.
    ...BREAKDOWN_CARDS.map((tabs) => <Panel key={tabs[0].dim} tabs={tabs} hideSparse={counted} totals={overview ? { visitors: overview.current.visitors, customers: overview.current.customers } : undefined} />),
    ...(platformTabs.length > 0 ? [<Panel key={platformTabs.map((t) => t.dim).join()} tabs={platformTabs} />] : []),
    ...(payments && platformTabs.length > 0 ? [<div key="revenue" className="grid min-w-0"><RevenuePanel /></div>] : []),
  ].map((node) => ({ node, key: String(node.key) }));
  return (
    <>
      {!error && <StoryLine overview={overview} />}
      {error ? (
        // The loaded card's height, so a retry that works does not push the breakdowns down.
        <div className="panel flex min-h-[420px] items-center justify-center lg:min-h-[627px]">
          <ErrorState title="The numbers did not load" message={error} retry={retry} />
        </div>
      ) : (
        <OverviewCard data={overview} notes={notes} controls={controls} />
      )}
      {/* Visits worth watching (FounderData Pro): one small card under the numbers when a recorded visit scores 40 or more. */}
      <ProSlot name="recordingsCard" />
      {/* Errors worth a look (FounderData Pro, round 7 lane errors): new issues since yesterday, beside the recordings card. */}
      <ProSlot name="errorsCard" />
      {/* The breakdown cards sit in two columns that each stack their own cards (the 1st, 3rd and 5th on the left, the 2nd, 4th and 6th on the right), so a card with fewer rows leaves no empty space inside it and the columns end at nearly the same line. Below lg the columns dissolve into one stack in the same order, which is also the tab order. */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start">
        {[0, 1].map((col) => (
          <div key={col} className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
            {cards.filter((_, i) => i % 2 === col).map((c) => (
              <div key={c.key} className="min-w-0 empty:hidden">
                {c.node}
              </div>
            ))}
          </div>
        ))}
        {/* A site with no payments connected has no revenue to break down (home.ts paymentsConnected). Alone in its row, it takes the whole row. */}
        {payments && !platformTabs.length && (
          <div className="grid min-w-0 lg:col-span-2">
            <RevenuePanel />
          </div>
        )}
      </div>
      <ProSlot name="xPosts" />
      <div className="mt-4">
        <GoalsPanel totalVisitors={overview?.current.visitors ?? 0} notes={notes} impacts={impacts} />
      </div>
      {/* Delivery numbers of FounderData Pro mail (pro/worker/email.ts), or one line that opens the setup steps (none for a viewer). */}
      <ProSlot name="email" />
    </>
  );
}

/** A site page that cannot draw the site: the shared header, and one panel saying why. */
function SiteProblem({ children }: { children: ReactNode }) {
  return (
    <div className={SITE_PAGE}>
      <Header current="sites" />
      <div className="card mt-6 flex min-h-[360px] items-center justify-center">{children}</div>
    </div>
  );
}

/** An address under /site/<id>/ that no section has: a typo or an old link. The header and section row stay. */
function MissingPage({ site, sites, q, update }: { site: Site; sites: Site[]; q: Query; update: (p: Partial<Query>) => void }) {
  return (
    <div className={SITE_PAGE}>
      <Toolbar site={site} sites={sites} q={q} update={update} overview={null} view={null} hidePeriod />
      <h1 className="sr-only">Page not found</h1>
      <div className="card mt-4 flex min-h-[360px] items-center justify-center">
        <EmptyState
          icon={EmptyIcons.search}
          title="There is no page at this address"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn-dark" onClick={() => navigate(`/site/${site.id}`)}>
                Open the overview
              </button>
              <button className="btn" onClick={() => navigate('/')}>
                Back to the Brief
              </button>
            </div>
          }
        >
          <span className="break-all rounded-md bg-ink/[0.055] px-1.5 py-px font-mono text-[12px] text-ink">{window.location.pathname}</span> is not a page of {site.name}. The link may have a typo, or the page moved.
        </EmptyState>
      </div>
    </div>
  );
}
