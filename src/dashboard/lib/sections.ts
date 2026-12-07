import type { Site } from './api';
import { isPro } from './pro';
import { hasWebsite } from './siteKind';

/** A site's pages, in the order the section row shows them. The section row and the command palette list them. */
export const SECTION_LABELS = {
  plan: 'Plan',
  overview: 'Overview',
  people: 'People',
  recordings: 'Recordings',
  errors: 'Errors',
  content: 'Content',
  dropoff: 'Drop-off',
  experiments: 'Experiments',
  app: 'App',
  seo: 'SEO',
  ai: 'AI visibility',
  aso: 'ASO',
  paid: 'Paid overview',
  ads: 'Meta ads',
  asa: 'Apple Search Ads',
  subscriptions: 'Subscriptions',
  appstore: 'App Store',
} as const;
export type View = keyof typeof SECTION_LABELS;

/**
 * The full names, for the command palette and the tab title. "Meta" and "Apple" alone read like the companies (Apple
 * reads like the App Store), so they read "Meta ads" and "Apple Search Ads". The lens pills use SUBVIEW_LABELS.
 */
export const SECTION_SHORT_LABELS: Record<View, string> = { ...SECTION_LABELS };

/** The section row's groups, left to right. Every section sits in exactly one. */
export const SECTION_GROUPS: { id: 'agent' | 'analytics' | 'organic' | 'paid' | 'revenue'; label: string; views: View[] }[] = [
  // The growth plan the owner's AI agent runs for the site. First in the row; a site still opens on the Overview.
  { id: 'agent', label: 'Agent', views: ['plan'] },
  { id: 'analytics', label: 'Analytics', views: ['overview', 'people', 'recordings', 'errors', 'content', 'dropoff', 'experiments', 'app'] },
  { id: 'organic', label: 'Organic', views: ['seo', 'ai', 'aso'] },
  { id: 'paid', label: 'Paid', views: ['paid', 'ads', 'asa'] },
  { id: 'revenue', label: 'Revenue', views: ['subscriptions', 'appstore'] },
];

/** A provider that sends subscription events is set up, or subscriptions are stored already. */
export const sellsSubscriptions = (s: Site) =>
  !!(s.has_subscriptions || s.stripe_webhook_secret || s.revenuecat_auth || s.app_bundle_id || s.dodo_webhook_secret || s.lemonsqueezy_secret || s.polar_secret || s.paddle_secret);

/** What a section needs before it can show anything, and where in Settings that step is. */
export interface SectionSetup {
  /** What the section row's More menu says next to the section: "Needs a website". */
  short: string;
  title: string;
  body: string;
  action: string;
  /** A Settings hash (src/dashboard/components/setup/status.tsx CARDS). */
  settings: string;
}

const NEEDS_WEBSITE: SectionSetup = {
  short: 'Needs a website',
  title: 'This section needs a website',
  body: "This site tracks an app only. Add the website's domain in Settings, then install the tracker on it.",
  action: 'Add the domain',
  settings: 'general',
};
const NEEDS_APP: SectionSetup = {
  short: 'Needs an app',
  title: 'This section needs an iOS app',
  body: "Add the app's bundle id in Settings. The section fills once FounderDataKit sends events.",
  action: 'Add the bundle id',
  settings: 'general',
};

/**
 * The step a section is missing for this site, or null when it can show data. A missing website or app shows the
 * setup screen instead of the section. A missing integration (Meta, Apple Search Ads, Search Console) leaves the
 * section to show its own setup state, so `muted` is true there too but `setup` is null.
 */
export function sectionState(site: Site, v: View): { muted: boolean; setup: SectionSetup | null } {
  // Without Pro every section after the Overview is the Pro card, whatever the site has set up.
  if (!isPro && v !== 'overview') return { muted: false, setup: null };
  const web = hasWebsite(site);
  const app = !!site.app_bundle_id;
  switch (v) {
    case 'overview':
    case 'dropoff':
    // People and recordings: web visits and app sessions both make a person's story.
    case 'people':
    // The plan needs no website or app: an agent can make one for any site.
    case 'plan':
    // Experiments list web and app experiments: an app-only site sees the ones its iOS app sends.
    case 'experiments':
      return { muted: false, setup: null };
    case 'content':
    // JavaScript errors come from the website's pages.
    case 'errors':
    // Recordings are of website visits: the iPhone app is never recorded.
    case 'recordings':
    case 'seo':
    case 'ai':
      return web ? { muted: false, setup: null } : { muted: true, setup: NEEDS_WEBSITE };
    case 'paid':
      // Every channel's spend against every new customer: muted until a channel sends spend. The view shows how.
      return { muted: !site.has_meta && !site.has_asa && !site.has_spend, setup: null };
    case 'ads':
      if (!web) return { muted: true, setup: NEEDS_WEBSITE };
      return { muted: !site.has_meta, setup: null };
    case 'app':
    case 'appstore':
    case 'aso':
      return app ? { muted: false, setup: null } : { muted: true, setup: NEEDS_APP };
    case 'asa':
      if (!app) return { muted: true, setup: NEEDS_APP };
      // has_asa is false when the deployment has no ASA_* secrets and no imported days; the panel then shows the setup steps.
      return { muted: site.has_asa === false, setup: null };
    case 'subscriptions':
      return sellsSubscriptions(site)
        ? { muted: false, setup: null }
        : {
            muted: true,
            setup: {
              short: 'Not set up',
              title: 'Connect a provider that sells subscriptions',
              body: 'MRR, churn, trials and retention appear once Stripe, Dodo, Paddle, Polar, Lemon Squeezy, RevenueCat or the App Store sends its first subscription.',
              action: 'Connect payments',
              settings: 'payments',
            },
          };
  }
}

/** Every section, in row order. All of them are one click away; the ones a site cannot use yet are muted. */
export const ALL_VIEWS: View[] = SECTION_GROUPS.flatMap((g) => g.views);

/** The sections that have data to show for this site: the idle preloader and the overview's chunk list use them. */
export function viewsFor(site: Site): View[] {
  return ALL_VIEWS.filter((v) => !sectionState(site, v).setup);
}

/**
 * Pages inside a section that have an address of their own, or a card the section's page opens on, so the command
 * palette finds them by name ("retention" finds People retention). `path` follows the section's path.
 */
export const INNER_VIEWS: { view: View; label: string; path: string; keywords: string }[] = [
  { view: 'people', label: 'People retention', path: '/people/retention', keywords: 'returning come back lifecycle cohort day 1 day 7' },
  { view: 'content', label: 'Content paths', path: '/content/paths', keywords: 'journey sequence next page entry exit' },
  { view: 'subscriptions', label: 'Subscription cohorts', path: '/subscriptions', keywords: 'retention churn signup month trial' },
];

/** The path of a section. */
export const sectionPath = (siteId: string, v: View) => `/site/${siteId}${v === 'overview' ? '' : v === 'asa' ? '/ads/asa' : `/${v}`}`;

/**
 * Query parameters that belong to one section (a breakdown tab, a sub-view, an open visitor, the filters of Recordings
 * and Errors, the second a recording opens at, the click map device, a Paths sequence, the retention scope and split).
 * They stay behind when you change section, so a tab picked on the Overview does not follow you to SEO.
 */
export const SECTION_PARAMS = [
  'tab', 'view', 'visitor', 'page', 'exit', 'signal', 'outcome', 'device', 'sort', 't',
  // Round 7: Errors (issue, status), Recordings (exp, funnel, step, channel, customer), Content (map, seq), People (scope, split).
  'issue', 'exp', 'status', 'map', 'seq', 'scope', 'split', 'funnel', 'step', 'channel', 'customer',
  // UX round 1: a People search the command palette started.
  'find',
];

/** The search part a section link keeps: the period and filters, not the section's own state. */
export function carriedSearch(search: string): string {
  const p = new URLSearchParams(search);
  for (const k of SECTION_PARAMS) p.delete(k);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** The URL of a section, keeping the period and filters in the query. */
export const sectionUrl = (siteId: string, v: View, search: string = window.location.search) => `${sectionPath(siteId, v)}${carriedSearch(search)}`;

/**
 * The product page's lenses (docs/DESIGN.md, "Product page"): five questions a founder asks of one product, plus Spend.
 * Every section sits in exactly one lens as a sub-view, so every old address still opens, now inside its lens. The Plan
 * is not a lens: the product header links to it.
 */
export type LensId = 'overview' | 'traffic' | 'search' | 'product' | 'money' | 'spend';

export interface Lens {
  id: LensId;
  label: string;
  /** Its sub-views, left to right. The first one is where the lens tab goes. */
  views: View[];
  /** What the lens answers, for its ghost tab and its setup line: one sentence. */
  about: string;
  /** Where a missing lens is set up: a Settings hash. */
  settings: string;
}

export const LENSES: Lens[] = [
  { id: 'overview', label: 'Overview', views: ['overview'], about: 'The headline numbers and where visitors and revenue came from.', settings: 'install' },
  { id: 'traffic', label: 'Traffic', views: ['content', 'dropoff'], about: 'Which pages people read and where they leave.', settings: 'install' },
  { id: 'search', label: 'Search and AI', views: ['seo', 'ai', 'aso'], about: 'Google rankings, AI answers that name you and App Store search.', settings: 'seo' },
  { id: 'product', label: 'Product', views: ['app', 'people', 'recordings', 'errors', 'experiments'], about: 'What people do inside the product, and what breaks for them.', settings: 'install' },
  { id: 'money', label: 'Money', views: ['subscriptions', 'appstore'], about: 'MRR, churn, trials and App Store sales.', settings: 'payments' },
  { id: 'spend', label: 'Spend', views: ['paid', 'ads', 'asa'], about: 'Ad spend next to the customers and revenue it brought.', settings: 'ads' },
];

/** Sub-view names inside a lens, where the section's own name would repeat the lens ("Paid overview" under Spend). */
export const SUBVIEW_LABELS: Partial<Record<View, string>> = {
  paid: 'All channels',
  ads: 'Meta ads',
  asa: 'Apple Search Ads',
  content: 'Pages',
};

/** The lens a section belongs to; null for the Plan, which sits beside the lenses. */
export function lensOf(v: View): LensId | null {
  return LENSES.find((l) => l.views.includes(v))?.id ?? null;
}

/**
 * Whether a section fits this product, whatever the edition: `ready` has data or setup behind it, `muted` fits the
 * product but waits for an integration (Meta, a subscription provider), `elsewhere` needs a website or an app the
 * product does not have. Unlike sectionState, a core build answers the same as Pro, so both editions show the same lenses.
 */
export function viewFit(site: Site, v: View): 'ready' | 'muted' | 'elsewhere' {
  const web = hasWebsite(site);
  const app = !!site.app_bundle_id;
  switch (v) {
    case 'overview':
    case 'dropoff':
    case 'people':
    case 'plan':
    case 'experiments':
      return 'ready';
    case 'content':
    case 'errors':
    case 'recordings':
    case 'seo':
    case 'ai':
      return web ? 'ready' : 'elsewhere';
    case 'app':
    case 'aso':
    case 'appstore':
      return app ? 'ready' : 'elsewhere';
    case 'subscriptions':
      return sellsSubscriptions(site) ? 'ready' : 'muted';
    case 'paid':
      return site.has_meta || site.has_asa || site.has_spend ? 'ready' : 'muted';
    case 'ads':
      return !web ? 'elsewhere' : site.has_meta ? 'ready' : 'muted';
    case 'asa':
      return !app ? 'elsewhere' : site.has_asa ? 'ready' : 'muted';
  }
}

/** A lens shows as a tab when one of its sub-views is ready; otherwise it is a ghost tab ("+ Spend") that explains and offers setup. */
export const lensReady = (site: Site, lens: Lens) => lens.views.some((v) => viewFit(site, v) === 'ready');

/**
 * The sub-view pills of a lens for this product: its sections that fit the product, plus the open one even when it does
 * not (an old link to /app on a website still lands in its lens). A ghost lens shows all of its sections that fit.
 */
export function lensViews(site: Site, lens: Lens, open: View | null): View[] {
  return lens.views.filter((v) => v === open || viewFit(site, v) !== 'elsewhere');
}

/** The section a lens tab opens: its first ready sub-view, else its first one that fits the product. */
export function lensHome(site: Site, lens: Lens): View {
  return lens.views.find((v) => viewFit(site, v) === 'ready') ?? lensViews(site, lens, null)[0] ?? lens.views[0];
}

/**
 * The Search and AI lens shows one row of pills, not a lens of three sections each with their own views: Search,
 * Keywords, Ranks and Pages are the SEO section's views, AI answers is the AI section and App Store the ASO section.
 * Older SEO addresses land on the pill that now holds them: /seo/cannibalization in Keywords, /seo/audit in Pages,
 * /seo/search in Search. /seo/plan is the product's Plan (lib/routes.ts).
 */
export interface SearchPill {
  id: 'search' | 'keywords' | 'ranks' | 'pages' | 'links' | 'ai' | 'aso';
  label: string;
  /** The path after /site/<id>. */
  path: string;
  /** The section the pill opens: its fit decides whether the pill shows. */
  view: View;
}

export const SEARCH_PILLS: SearchPill[] = [
  { id: 'search', label: 'Search', path: '/seo', view: 'seo' },
  { id: 'keywords', label: 'Keywords', path: '/seo/keywords', view: 'seo' },
  { id: 'ranks', label: 'Ranks', path: '/seo/ranks', view: 'seo' },
  { id: 'pages', label: 'Pages', path: '/seo/pages', view: 'seo' },
  // Links (round 2, decision 8): link targets, pitches and won links, from the link building data. FounderData Pro draws
  // it inside the SEO view; core has no link data, so the pill shows in Pro builds only.
  { id: 'links', label: 'Links', path: '/seo/links', view: 'seo' },
  { id: 'ai', label: 'AI answers', path: '/ai', view: 'ai' },
  { id: 'aso', label: 'App Store', path: '/aso', view: 'aso' },
];

/** The pill an address under a product opens, or null outside the Search and AI lens. */
export function searchPillOf(path: string): SearchPill['id'] | null {
  const m = /^\/site\/[\w-]+\/(seo|ai|aso)(?:\/([\w-]+))?\/?$/.exec(path);
  if (!m) return null;
  if (m[1] === 'ai') return 'ai';
  if (m[1] === 'aso') return 'aso';
  switch (m[2]) {
    case 'keywords':
    case 'cannibalization':
      return 'keywords';
    case 'ranks':
      return 'ranks';
    case 'pages':
    case 'audit':
      return 'pages';
    case 'links':
      return 'links';
    // The SEO view's own AI answers part sits under the AI answers pill with the AI section.
    case 'ai':
      return 'ai';
    default:
      return 'search';
  }
}

/**
 * The pills this product shows: the ones whose section has data or setup behind it (viewFit), plus the open one. Links
 * shows in a Pro build (`pro`) for a product with a website.
 */
export function searchPills(site: Site, open: SearchPill['id'] | null, pro: boolean = isPro): SearchPill[] {
  return SEARCH_PILLS.filter((p) => p.id === open || (viewFit(site, p.view) !== 'elsewhere' && (p.id !== 'links' || pro)));
}
