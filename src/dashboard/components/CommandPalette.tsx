import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { navigate } from '../App';
import { placeTarget, productHref } from './shell/place';
import { isViewer, qs, type BreakdownRow, type Site } from '../lib/api';
import { isPro, proUi } from '../lib/pro';
import { ALL_VIEWS, carriedSearch, INNER_VIEWS, LENSES, lensHome, lensReady, SEARCH_PILLS, SECTION_LABELS, sectionState, sectionUrl, viewFit } from '../lib/sections';
import { contentPageUrl } from '../lib/paths';
import { rowActions } from '../lib/rowActions';
import { readQuery, searchWithFilter } from '../lib/useQueryState';
import { fmtNumber } from '../lib/format';
import { hasWebsite } from '../lib/siteKind';
import { setThemePref } from '../lib/theme';
import { useApi } from '../lib/useApi';
import { SiteIcon } from './Icons';
import { PERIOD_OPTIONS as PERIODS, readPeriod, setPeriod, withPeriod } from './shell/period';
import { ProSlot } from './ProSlot';
import { CopyButton } from './setup/kit';
import { toast } from './ui';
import { CARDS, GROUPS } from './setup/status';

interface Item {
  id: string;
  group: string;
  label: string;
  hint?: string;
  /** More words the row answers to, beyond its label: "api key" finds Agents and API. */
  keywords?: string;
  /** The cards of a Settings group. A row found by a card's name shows that name, so "subs" finding Imports says why. */
  cards?: string[];
  icon?: ReactNode;
  /**
   * A button the row hosts: Pro's Hand to agent or Ask your agent (a ProSlot), or core's Copy prompt. Enter or a click
   * on the row presses it, so the row and its button do one thing, and the button's own toast is the receipt.
   */
  agent?: ReactNode;
  run: () => void;
}

/** Words people type for a Settings group that its name and cards do not say. */
const SETTINGS_WORDS: Record<string, string> = {
  install: 'script tag tracker snippet sdk code',
  site: 'name domain timezone currency goal',
  payments: 'revenue provider webhook',
  'agents-api': 'api key keys token mcp claude cursor codex agent',
  alerts: 'alert rules webhook push phone notify',
  sharing: 'share link team invite viewer login teammate',
  privacy: 'erase gdpr data write cap retention recordings',
  danger: 'delete remove site',
  imports: 'import history datafast plausible csv',
  product: 'version update release changelog',
};

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * How well a row answers the typed text, best first, or -1 for no match: the label starts with it (0); every typed
 * word starts a word of the label (1); the label contains it (2, from 3 letters); every typed word starts a word of the
 * label, hint or keywords (3); the group's name contains it (4, from 3 letters). Exported for the tests.
 */
export function rankItem(i: Pick<Item, 'label' | 'hint' | 'keywords' | 'group'>, needle: string): number {
  const l = i.label.toLowerCase();
  if (!needle) return 0;
  if (l.startsWith(needle)) return 0;
  const parts = words(needle);
  if (!parts.length) return -1;
  const own = words(i.label);
  if (parts.every((p) => own.some((w) => w.startsWith(p)))) return 1;
  if (needle.length >= 3 && l.includes(needle)) return 2;
  const more = [...own, ...words(`${i.hint ?? ''} ${i.keywords ?? ''}`)];
  if (parts.every((p) => more.some((w) => w.startsWith(p)))) return 3;
  if (needle.length >= 3 && i.group.toLowerCase().includes(needle)) return 4;
  return -1;
}

/**
 * The card name that made a row match, when the row's own label did not: "Import subscription history" for "subs" on
 * Imports. Null when the label matches or no card does. Exported for the tests.
 */
export function matchedCard(i: Pick<Item, 'label' | 'cards'>, needle: string): string | null {
  const parts = words(needle);
  if (!parts.length || !i.cards) return null;
  const own = words(i.label);
  if (parts.every((p) => own.some((w) => w.startsWith(p)))) return null;
  return i.cards.find((c) => parts.every((p) => words(c).some((w) => w.startsWith(p)))) ?? null;
}

/** Opens a Settings group; the Settings page reads the hash when it opens, and listens for it while it is open. */
function openSettings(siteId: string, group: string) {
  navigate(`/site/${siteId}/settings#${group}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

const glyph = (d: string) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
/** An icon per group, for rows that bring none of their own. */
const GROUP_ICON: Record<string, ReactNode> = {
  Period: glyph('M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z'),
  'Go to': glyph('M5 12h14M13 6l6 6-6 6'),
  Theme: glyph('M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z'),
};
const SECTION_ICON = glyph('M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z');
const SETTINGS_ICON = glyph('M4 7h10M18 7h2M4 17h4M12 17h8M14 4v6M8 14v6');
const METRIC_ICON = glyph('M4 19V9M10 19V5M16 19v-7M22 19H2');
const ASK_ICON = glyph('M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z');
const PERSON_ICON = glyph('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.8 20c1.3-3.2 4-4.8 7.2-4.8s5.9 1.6 7.2 4.8');

/** The label with the typed text in bold, so the eye finds why a row matched. */
function Marked({ text, needle }: { text: string; needle: string }) {
  const at = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent font-semibold text-ink">{text.slice(at, at + needle.length)}</mark>
      {text.slice(at + needle.length)}
    </>
  );
}


/**
 * The numbers a founder asks for by name: "Revenue, ShipKit" opens ShipKit's Overview with the revenue evidence drawer
 * (?evidence=, components/OverviewCard.tsx). `key` is the tile's evidence key; `words` are what people type for it.
 */
export const PALETTE_METRICS: { key: string; label: string; words: string; money?: boolean }[] = [
  { key: 'revenue', label: 'Revenue', words: 'money sales income earnings made', money: true },
  { key: 'visitors', label: 'Visitors', words: 'traffic visits people users' },
  { key: 'conversion_rate', label: 'Conversion rate', words: 'conversion customers buyers rate', money: true },
  { key: 'revenue_per_visitor', label: 'Revenue per visitor', words: 'rpv value per visit', money: true },
  { key: 'bounce_rate', label: 'Bounce rate', words: 'bounce leave one page' },
  { key: 'session_time', label: 'Session time', words: 'duration time on site length' },
];

/** The prompt the ask row copies in core: the question, the product and the period, for any coding agent. */
export function askPrompt(question: string, product: string | null, period: string): string {
  return `Use the FounderData MCP server to answer this about ${product ?? 'all my products'}, for the period ${period}: ${question}\nRead the numbers with get_overview and get_breakdown before you answer, and name the numbers you used.`;
}

/** The prompts the agent rows copy in core, for any coding agent with the FounderData MCP server. Exported for the tests. */
export const STEER_PROMPTS = {
  week: (product: string | null) =>
    `Use the FounderData MCP server. What did you change for ${product ?? 'my products'} this week? Read get_plan and list_notes, name each change, and say whether it helped, with the numbers before and after.`,
  ai: (product: string | null) =>
    `Use the FounderData MCP server. Focus your growth work on ${product ?? 'my products'} this month on AI answers: the prompts where ChatGPT, Claude, Gemini and Perplexity should name the product. Read get_ai_answers first, then tell me which pages you will change before you change them.`,
  ads: (product: string | null) =>
    `Use the FounderData MCP server. I want to pause ad spend for ${product ?? 'my products'}. Read get_paid, list the campaigns that spend and what each brought, and tell me what to pause. Change nothing until I confirm.`,
};

/** A Copy prompt button whose receipt is a toast, so it still shows after the palette closes. */
function CopyPrompt({ value }: { value: string }) {
  return <CopyButton value={value} label="Copy prompt" className="btn btn-sm" onCopied={() => toast('Prompt copied. Paste it into your coding agent.', 'ok')} />;
}

/** What to try when nothing matches: only kinds of row the palette has here (Home lists no sections or settings). */
export function emptyHint(items: Pick<Item, 'id'>[]): string {
  const has = (prefix: string) => items.some((i) => i.id.startsWith(prefix));
  const tries = ['a site name', has('sec-') && 'a section such as SEO', has('set-') && 'a setting such as API keys', has('p-') && 'a period such as 7 days'].filter(Boolean) as string[];
  return `Try ${tries.length > 1 ? `${tries.slice(0, -1).join(', ')} or ${tries[tries.length - 1]}` : tries[0]}.`;
}

/**
 * ⌘K (Ctrl K elsewhere), or the toolbar's Search button: jump to a site, one of its sections, a period, another page
 * or a theme by typing a few letters. Arrow keys move, Enter runs, Escape closes.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // What had focus before the palette opened (the Search button, or whatever the shortcut was pressed on). Focus goes
  // back there however the palette closes, as it does for a dialog (Modal).
  const opener = useRef<HTMLElement | null>(null);
  const { data: sites } = useApi<Site[]>(open ? '/api/sites' : null);
  // Pages and campaigns of the site in view, one small breakdown request each while the palette is open (Pro: the
  // page detail and the campaign views live in Pro sections). Period only: a filter on the page would hide rows.
  const viewing = open && isPro ? sites?.find((s) => window.location.pathname.startsWith(`/site/${s.id}`)) : undefined;
  const range = viewing ? qs({ ...readQuery(), filters: {} }) : '';
  const { data: pageRows } = useApi<BreakdownRow[]>(viewing && hasWebsite(viewing) ? `/api/sites/${viewing.id}/breakdown?${range}&dim=entry_page&limit=100` : null);
  const { data: campaignRows } = useApi<BreakdownRow[]>(viewing ? `/api/sites/${viewing.id}/breakdown?${range}&dim=campaign&limit=50` : null);

  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    // Opening starts empty, in the same render as the input: a reset in a later effect would wipe what was typed
    // in between. The shell passes the keys typed while this code was still loading (App.tsx, PaletteHost).
    const start = (typed = '') => {
      if (!openRef.current) {
        const a = document.activeElement;
        opener.current = a instanceof HTMLElement && a !== document.body ? a : null;
      }
      setText(typed);
      setAt(0);
      setOpen(true);
    };
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (openRef.current) setOpen(false);
        else start();
      }
    };
    const show = (e: Event) => start(typeof (e as CustomEvent).detail === 'string' ? (e as CustomEvent<string>).detail : '');
    window.addEventListener('keydown', key);
    window.addEventListener('fd:palette', show);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('fd:palette', show);
    };
  }, []);

  // Back to the opener when the palette closes, unless the row that ran opened another page: a new page owns focus.
  const wasOpen = useRef(false);
  const startedAt = useRef('');
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      startedAt.current = window.location.pathname;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const back = opener.current;
    opener.current = null;
    if (back && document.contains(back) && window.location.pathname === startedAt.current) back.focus({ preventScroll: true });
  }, [open]);

  // While it is open the palette owns the keyboard: Escape closes it wherever focus is, and Tab cycles between its
  // input and its Close button (aria-modal says the page behind is out of reach). Capture phase, so a dialog under it
  // does not also answer the same Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const box = panel.current;
      if (!box) return;
      const items = Array.from(box.querySelectorAll<HTMLElement>('input, button:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement as HTMLElement | null;
      if (!at || !box.contains(at)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && at === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);

  // Pages and campaigns count only once something is typed, so the opening list stays short.
  const searching = text.trim().length >= 2;
  const items = useMemo<Item[]>(() => {
    const path = window.location.pathname;
    const current = sites?.find((s) => path.startsWith(`/site/${s.id}`));
    const onData = path === '/' || (!!current && !path.endsWith('/settings'));
    const out: Item[] = [];
    if (current)
      // Every section, as in the section row. One the site has not set up opens its setup step.
      for (const v of ALL_VIEWS)
        out.push({
          id: `sec-${v}`,
          group: current.name,
          label: SECTION_LABELS[v],
          hint: !isPro && v !== 'overview' ? 'Pro' : sectionState(current, v).muted ? 'Not set up' : undefined,
          run: () => navigate(sectionUrl(current.id, v)),
        });
    // The lenses of the product in view, and the Search and AI pills: "keywords" opens Keywords.
    if (current) {
      for (const l of LENSES)
        if (lensReady(current, l))
          out.push({ id: `lens-${l.id}`, group: current.name, label: l.label, keywords: `lens ${l.about}`, icon: SECTION_ICON, run: () => navigate(sectionUrl(current.id, lensHome(current, l))) });
      for (const pill of SEARCH_PILLS)
        if (pill.id !== 'search' && pill.id !== 'ai' && pill.id !== 'aso' && (pill.id !== 'links' || isPro) && viewFit(current, pill.view) === 'ready')
          out.push({ id: `pill-${pill.id}`, group: current.name, label: pill.label, keywords: pill.id === 'links' ? 'search seo backlinks link building outreach pitches' : 'search seo google', icon: SECTION_ICON, run: () => navigate(`/site/${current.id}${pill.path}${carriedSearch(window.location.search)}`) });
    }
    // Pages inside a section with their own address (People retention, Content paths), and the cohorts card.
    if (current && isPro)
      for (const v of INNER_VIEWS)
        out.push({
          id: `inner-${v.label}`,
          group: current.name,
          label: v.label,
          keywords: v.keywords,
          hint: sectionState(current, v.view).muted ? 'Not set up' : undefined,
          icon: SECTION_ICON,
          run: () => navigate(`/site/${current.id}${v.path}${carriedSearch(window.location.search)}`),
        });
    // Entry pages and campaigns of the period, named as the lists name them. Only the ones with a detail to open.
    if (current && isPro && searching) {
      for (const r of pageRows ?? [])
        if (r.label?.startsWith('/'))
          out.push({
            id: `page-${r.label}`,
            group: `${current.name} pages`,
            label: r.label,
            hint: `${fmtNumber(r.visitors)} ${r.visitors === 1 ? 'visitor' : 'visitors'}`,
            keywords: 'page content entry',
            icon: SECTION_ICON,
            run: () => navigate(contentPageUrl(current.id, r.label!, `?${qs({ ...readQuery(), filters: {} })}`)),
          });
      for (const r of campaignRows ?? [])
        if (r.label)
          out.push({
            id: `campaign-${r.label}`,
            group: `${current.name} campaigns`,
            label: r.name ?? r.label,
            hint: `${fmtNumber(r.visitors)} ${r.visitors === 1 ? 'visitor' : 'visitors'}`,
            keywords: `campaign utm ${r.label}`,
            icon: SECTION_ICON,
            run: () => navigate(rowActions(current, 'campaign', r, `?${qs({ ...readQuery(), filters: {} })}`)[0]?.href ?? `/site/${current.id}${searchWithFilter(`?${qs({ ...readQuery(), filters: {} })}`, 'utm_campaign', r.label!)}`),
          });
    }
    // Each product's numbers and lenses by name, once something is typed: "rev ship" finds "Revenue, ShipKit".
    if (searching)
      for (const s of sites ?? []) {
        for (const m of PALETTE_METRICS) {
          if (m.money && s.payments_connected === false) continue;
          out.push({
            id: `metric-${s.id}-${m.key}`,
            group: 'Numbers',
            label: `${m.label}, ${s.name}`,
            keywords: `${m.words} ${s.domain}`,
            icon: METRIC_ICON,
            run: () => navigate(withPeriod(`/site/${s.id}?evidence=${m.key}`)),
          });
        }
        if (s.id !== current?.id)
          for (const l of LENSES)
            if (l.id !== 'overview' && lensReady(s, l))
              out.push({ id: `lens-${s.id}-${l.id}`, group: 'Lenses', label: `${l.label}, ${s.name}`, keywords: 'lens', icon: SECTION_ICON, run: () => navigate(withPeriod(sectionUrl(s.id, lensHome(s, l), ''))) });
      }
    // The agent's three verbs, first in the opening list (round 2, decision 12): what it did, a focus, a pause. Focus and
    // pause go through Pro's Hand to agent with the steering keys the Plan reads (steer:<kind>:<value>); core copies a
    // prompt instead. The product is the one in view, else the first that has the data the ask is about.
    if (!isViewer() && sites?.length) {
      const web = current ?? sites.find((s) => hasWebsite(s)) ?? sites[0];
      const ads = current ?? sites.find((s) => s.has_meta || s.has_asa || s.has_spend) ?? sites[0];
      const scope = current?.name ?? null;
      const steer = (id: string, label: string, site: Site, key: string, evidence: string, prompt: string): Item => ({
        id,
        group: 'Your agent',
        label,
        keywords: 'agent ask steer plan',
        icon: ASK_ICON,
        agent: (
          <ProSlot
            name="handToAgent"
            siteId={site.id}
            title={label}
            evidence={evidence}
            href={withPeriod(current ? `/site/${current.id}` : '/')}
            itemId={key}
            variant="button"
            label="Send to agent"
            fallback={<CopyPrompt value={prompt} />}
          />
        ),
        run: () => undefined,
      });
      out.push(
        isPro
          ? { id: 'agent-week', group: 'Your agent', label: 'What did my agent do this week', keywords: 'agent plan changes results', icon: ASK_ICON, run: () => navigate(withPeriod('/plan')) }
          : { id: 'agent-week', group: 'Your agent', label: 'What did my agent do this week', keywords: 'agent plan changes results', icon: ASK_ICON, agent: <CopyPrompt value={STEER_PROMPTS.week(scope)} />, run: () => undefined },
        steer('agent-focus-ai', 'Focus on AI answers', web, 'steer:focus:ai', `The owner asked from the ask bar: focus the growth work on AI answers this month${current ? ` for ${current.name}` : ''}.`, STEER_PROMPTS.ai(scope ?? (sites.length === 1 ? web.name : null))),
        steer('agent-pause-ads', 'Pause ad spend', ads, 'steer:pause:ads', `The owner asked from the ask bar: pause ad spend${current ? ` for ${current.name}` : ''}. Propose what to pause before changing any campaign.`, STEER_PROMPTS.ads(scope ?? (sites.length === 1 ? ads.name : null))),
      );
    }
    for (const s of sites ?? [])
      out.push({
        id: `site-${s.id}`,
        group: 'Products',
        label: s.name,
        hint: s.domain.endsWith('.invalid') ? s.app_bundle_id ?? undefined : s.domain,
        icon: <SiteIcon domain={s.domain} app={!!s.app_bundle_id} size={16} />,
        // From a product page, the same section on this product (shell/place.ts); elsewhere its Overview.
        run: () => navigate(productHref(placeTarget(s))),
      });
    if (onData) for (const p of PERIODS) out.push({ id: `p-${p.value}`, group: 'Period', label: p.label, run: () => setPeriod(p.value) });
    out.push({ id: 'go-home', group: 'Go to', label: 'Brief', keywords: 'home all sites apps products', run: () => navigate('/') });
    out.push({ id: 'go-live', group: 'Go to', label: 'Live', keywords: 'globe map online now visitors purchases', run: () => navigate('/live') });
    if (current) out.push({ id: 'go-settings', group: 'Go to', label: `${current.name} settings`, run: () => navigate(`/site/${current.id}/settings`) });
    // Every Settings group, for the site in view (or the only site). Card names count as words: "stripe" finds Payments.
    const target = current ?? (sites?.length === 1 ? sites[0] : undefined);
    if (target && !isViewer())
      for (const g of GROUPS)
        out.push({
          id: `set-${g.id}`,
          group: `${target.name} settings`,
          label: g.label,
          hint: current ? undefined : target.name,
          keywords: `settings ${CARDS.filter((c) => c.group === g.id).map((c) => c.title).join(' ')} ${SETTINGS_WORDS[g.id] ?? ''}`,
          cards: CARDS.filter((c) => c.group === g.id).map((c) => c.title),
          icon: SETTINGS_ICON,
          run: () => openSettings(target.id, g.id),
        });
    if (!isViewer()) out.push({ id: 'go-alerts', group: 'Go to', label: 'Notifications and alerts', run: () => navigate('/notifications') });
    out.push({ id: 'go-apps', group: 'Go to', label: 'Connected apps', hint: isPro ? undefined : 'Pro', run: () => navigate('/apps') });
    out.push({ id: 'go-dashboards', group: 'Go to', label: 'Views', keywords: 'dashboards custom', hint: isPro ? undefined : 'Pro', run: () => navigate('/dashboards') });
    if (!isViewer() && proUi?.slots.needsYouPage) out.push({ id: 'go-needs-you', group: 'Go to', label: 'Needs you', run: () => navigate('/needs-you') });
    if (!isViewer()) out.push({ id: 'go-mail', group: 'Go to', label: 'Inbox', keywords: 'mail email reply support', hint: isPro ? undefined : 'Pro', run: () => navigate('/mail') });
    if (!isViewer()) out.push({ id: 'go-get-started', group: 'Go to', label: 'Get started', keywords: 'setup steps install onboarding', run: () => navigate('/get-started') });
    for (const t of ['system', 'light', 'dark'] as const)
      out.push({ id: `t-${t}`, group: 'Theme', label: t === 'system' ? 'Follow the system' : t === 'light' ? 'Light' : 'Dark', run: () => setThemePref(t) });
    return out;
  }, [sites, open, pageRows, campaignRows, searching]);

  const needle = text.trim().toLowerCase();
  // The product the ask row asks about: the one in view, else every product.
  const askSite = sites?.find((s) => window.location.pathname.startsWith(`/site/${s.id}`)) ?? null;
  // People are searched on the People tab, which has the index: a row hands the text over (Pro, on a site page).
  const peopleSite = isPro ? sites?.find((s) => window.location.pathname.startsWith(`/site/${s.id}`)) : undefined;
  const shown = useMemo(() => {
    if (!needle) return items;
    const found = items
      .map((i, n) => ({ i, n, r: rankItem(i, needle) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r || a.n - b.n)
      .map((x): Item => ({ ...x.i, hint: matchedCard(x.i, needle) ?? x.i.hint, group: 'Results' }));
    if (peopleSite && needle.length >= 2)
      found.push({
        id: 'people-find',
        group: 'People',
        label: `Find "${text.trim()}" in People`,
        icon: PERSON_ICON,
        run: () => navigate(`/site/${peopleSite.id}/people?find=${encodeURIComponent(text.trim())}`),
      });
    // Nothing matches a question of 3 letters or more: one row hands it to the agent (Pro's askAgentWhy, which needs a
    // site id or null, never an empty string) or copies a prompt in core. It is a real option, so Enter presses it.
    if (!found.length && needle.length >= 3 && !isViewer()) {
      const q = text.trim();
      found.push({
        id: 'ask-agent',
        group: 'Ask',
        label: `Ask your agent: ${q}`,
        icon: ASK_ICON,
        agent: <ProSlot name="askAgentWhy" siteId={askSite?.id ?? null} period={readPeriod()} question={q} fallback={<CopyPrompt value={askPrompt(q, askSite?.name ?? null, readPeriod())} />} />,
        run: () => undefined,
      });
    }
    return found;
  }, [items, needle, peopleSite, text, askSite]);
  const pick = Math.min(at, Math.max(0, shown.length - 1));

  useEffect(() => {
    // Scroll the list only; scrollIntoView would move the page behind the overlay too.
    const box = list.current;
    const el = box?.querySelector<HTMLElement>('[data-active="true"]');
    if (!box || !el) return;
    if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop - 8;
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + 8;
  }, [pick]);

  if (!open) return null;
  // A row with a button presses it, then closes: the button's toast ("Handed to your agent", "Prompt copied") is the
  // receipt, and it sits above the palette. A row without one runs and closes.
  const run = (i: Item | undefined) => {
    if (!i) return;
    if (i.agent) {
      const b = list.current?.querySelector<HTMLButtonElement>(`[data-slot-for="${i.id}"] button:not([disabled])`);
      if (!b) return;
      b.click();
      setTimeout(() => setOpen(false), 120);
      return;
    }
    setOpen(false);
    i.run();
  };
  let group = '';
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const placeholder = 'Ask or jump to a page';
  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-stone-900/25 p-4 pt-[12vh] backdrop-blur-[6px] dark:bg-black/60"
      style={{ animation: 'fd-fade var(--dur-fast) var(--ease-out) both' }}
      // preventDefault: the press must not blur to the page after the close has put focus back on the opener (Modal).
      onMouseDown={(e) => {
        e.preventDefault();
        setOpen(false);
      }}
    >
      <div
        ref={panel}
        className="pop w-full max-w-[600px] overflow-hidden !rounded-card shadow-overlay"
        style={{ animation: 'fd-dialog-in var(--dur-slow) var(--ease-spring) both' }}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Search"
      >
        <div className="flex items-center gap-3 border-b border-stone-200/70 px-4">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" className="shrink-0 text-stone-400" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="fd-palette-list"
            aria-activedescendant={shown[pick] ? `fd-cmd-${shown[pick].id}` : undefined}
            aria-label={placeholder}
            className="h-14 w-full bg-transparent text-[15px] outline-none placeholder:text-stone-400"
            placeholder={placeholder}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) (e.preventDefault(), setAt((a) => (a + 1) % Math.max(1, shown.length)));
              else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) (e.preventDefault(), setAt((a) => (a - 1 + shown.length) % Math.max(1, shown.length)));
              else if (e.key === 'Home') (e.preventDefault(), setAt(0));
              else if (e.key === 'End') (e.preventDefault(), setAt(shown.length - 1));
              else if (e.key === 'Enter') {
                e.preventDefault();
                run(shown[pick]);
              }
            }}
          />
          {/* Closes the palette; a phone has no Escape key, so there it reads "Close". */}
          <button type="button" className="kbd fd-hit cursor-pointer max-sm:h-8 max-sm:px-2.5" onClick={() => setOpen(false)} aria-label="Close search">
            <span className="max-sm:hidden">Esc</span>
            <span className="sm:hidden">Close</span>
          </button>
        </div>
        <div ref={list} id="fd-palette-list" role="listbox" aria-label="Results" tabIndex={-1} className="relative max-h-[min(52vh,440px)] overflow-y-auto overscroll-contain p-1.5">
          {(shown.length === 0 || shown[0].id === 'ask-agent') && (
            <>
              <div className="px-3 pb-3 pt-6 text-center">
                <div className="text-sm text-ink">No page or number matches "{text}"</div>
                {needle.length < 3 && <div className="mt-1 text-xs text-stone-400">{emptyHint(items)}</div>}
              </div>
            </>
          )}
          {shown.map((i, n) => {
            const head = i.group !== group ? (group = i.group) : null;
            const active = n === pick;
            if (i.agent) {
              const ask = i.id === 'ask-agent';
              return (
                <div key={i.id}>
                  {head && !ask && <div className="px-2.5 pb-1.5 pt-3 text-[12px] font-medium text-stone-400 first:pt-1.5">{head}</div>}
                  <div
                    id={`fd-cmd-${i.id}`}
                    role="option"
                    aria-selected={active}
                    data-active={active}
                    className={`group/item relative flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] px-2.5 py-1.5 text-left text-sm text-stone-600 transition-colors duration-fast data-[active=true]:text-ink ${ask ? 'bg-violet-50/70 dark:bg-violet-500/10' : 'data-[active=true]:bg-ink/[0.06]'}`}
                    onMouseMove={() => n !== pick && setAt(n)}
                    onClick={(e) => {
                      // A press on the button itself already did its work: only close.
                      if ((e.target as HTMLElement).closest(`[data-slot-for="${i.id}"]`)) {
                        setTimeout(() => setOpen(false), 120);
                        return;
                      }
                      run(i);
                    }}
                  >
                    <span className="flex w-4 shrink-0 justify-center text-violet-700 dark:text-violet-300">{i.icon}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {ask ? (
                        <>
                          <span className="text-violet-700 dark:text-violet-300">Ask your agent:</span> <span className="text-ink">{text.trim()}</span>
                        </>
                      ) : (
                        <Marked text={i.label} needle={needle} />
                      )}
                    </span>
                    <span data-slot-for={i.id} className="flex shrink-0 items-center">
                      {i.agent}
                    </span>
                    <span className="kbd shrink-0 opacity-0 group-data-[active=true]/item:opacity-100 max-sm:hidden [@media(pointer:coarse)]:hidden" aria-hidden="true">↵</span>
                  </div>
                </div>
              );
            }
            return (
              <div key={i.id}>
                {head && <div className="px-2.5 pb-1.5 pt-3 text-[12px] font-medium text-stone-400 first:pt-1.5">{head}</div>}
                <button
                  id={`fd-cmd-${i.id}`}
                  role="option"
                  aria-selected={active}
                  tabIndex={-1}
                  data-active={active}
                  className="group/item relative flex h-10 w-full items-center gap-3 rounded-[10px] px-2.5 text-left text-sm text-stone-600 transition-colors duration-fast data-[active=true]:bg-ink/[0.06] data-[active=true]:text-ink"
                  onMouseMove={() => n !== pick && setAt(n)}
                  onClick={() => run(i)}
                >
                  <span className="flex w-4 shrink-0 justify-center text-stone-400 group-data-[active=true]/item:text-ink">{i.icon ?? (i.id.startsWith('sec-') ? SECTION_ICON : GROUP_ICON[i.id.startsWith('p-') ? 'Period' : i.id.startsWith('t-') ? 'Theme' : 'Go to'])}</span>
                  <span className="truncate">
                    <Marked text={i.label} needle={needle} />
                  </span>
                  {i.hint && <span className="ml-auto truncate pl-3 text-xs text-stone-400">{i.hint}</span>}
                  <span className={`kbd shrink-0 ${i.hint ? 'ml-2' : 'ml-auto'} opacity-0 group-data-[active=true]/item:opacity-100 max-sm:hidden [@media(pointer:coarse)]:hidden`} aria-hidden="true">↵</span>
                </button>
              </div>
            );
          })}
        </div>
        {/* Keyboard hints, so not on a touch screen. */}
        <div className="flex items-center gap-4 border-t border-stone-200/70 bg-stone-50/60 px-4 py-2 text-xs text-stone-400 max-sm:hidden [@media(pointer:coarse)]:hidden">
          <span className="flex items-center gap-1.5"><span className="kbd">↑</span><span className="kbd">↓</span> to move</span>
          <span className="flex items-center gap-1.5"><span className="kbd">↵</span> to open</span>
          <span className="ml-auto hidden items-center gap-1.5 sm:flex"><span className="kbd">{mac ? '⌘' : 'Ctrl'}</span><span className="kbd">K</span> to close</span>
        </div>
      </div>
    </div>
  );
}
