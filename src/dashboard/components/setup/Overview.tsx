import type { ReactNode } from 'react';
import { navigate } from '../../App';
import { isViewer, type Site } from '../../lib/api';
import { isPro } from '../../lib/pro';
import { nextStep, outcomeTitle, stepsOfSite, type SetupState, type Step } from '../../lib/setup';
import { useSetupState } from '../../lib/useSetupState';
import { StatusMark, WhoChip } from '../onboarding/parts';
import { ProSlot } from '../ProSlot';
import { hasWebsite } from '../../lib/siteKind';
import { SetupChecklist } from '../SetupChecklist';
import { Skeleton, StatusChip, Stagger } from '../ui';
import { SetupIcons } from './icons';
import { CopyButton, Disclosure, SettingsCard, type CardStatus } from './kit';
import { CARDS, GROUPS, statusFor, useSetup, type SetupData } from './status';
import { CardTitle } from '../ui/Heading';
import { productHealth } from '../shell/health';

const PROVIDERS: [string, string][] = [
  ['stripe', 'Stripe'],
  ['dodo', 'Dodo Payments'],
  ['lemonsqueezy', 'Lemon Squeezy'],
  ['polar', 'Polar'],
  ['paddle', 'Paddle'],
  ['gumroad', 'Gumroad'],
  ['revenuecat', 'RevenueCat'],
  ['api', 'Server API'],
];

interface Tile {
  id: string;
  title: string;
  icon: ReactNode;
  status: CardStatus | null;
}

/** A setup step's state as a card chip: done only on a real signal (lib/setup.ts). */
export function stepStatus(step: Step): CardStatus {
  const detail = step.evidence ?? step.next ?? undefined;
  switch (step.status) {
    case 'done':
      return { tone: 'ok', label: 'Working', detail };
    case 'waiting':
      return { tone: 'info', label: 'Waiting', detail };
    case 'broken':
      return { tone: 'error', label: 'Broken', detail };
    case 'todo':
      return { tone: 'warn', label: 'Not connected', detail };
    case 'locked':
      return { tone: 'neutral', label: 'Pro', detail: step.outcome };
    default:
      return { tone: 'neutral', label: 'Off', detail };
  }
}

/**
 * Payments as one tile. With the setup state it is done only once a payment links to a visit: a saved secret is
 * Waiting. Without it (an older Worker), the providers that took a payment, or the one that refuses deliveries.
 */
export function paymentsTile(site: Site, d: SetupData, state: SetupState | null = null): Tile {
  const all = PROVIDERS.map(([id, name]) => ({ id, name, s: statusFor(id, site, d)! }));
  const bad = all.find((p) => p.s.tone === 'error');
  const on = all.filter((p) => p.s.tone === 'ok');
  const waiting = all.filter((p) => p.s.tone === 'info');
  const id = bad?.id ?? on[0]?.id ?? waiting[0]?.id ?? 'payments';
  const pay = state?.steps.find((x) => x.id === `payments:${site.id}`);
  const link = state?.steps.find((x) => x.id === `attribution:${site.id}`);
  if (pay || link) {
    const worst = [pay, link].find((x) => x?.status === 'broken') ?? (pay && pay.status !== 'done' ? pay : link ?? pay)!;
    return { id, title: 'Payments', icon: SetupIcons.payments, status: stepStatus(worst) };
  }
  const status: CardStatus = bad
    ? { tone: 'error', label: 'Refused', detail: `${bad.name}: ${bad.s.detail}` }
    : on.length
      ? { tone: 'ok', label: 'Connected', detail: on.map((p) => p.name).join(', ') }
      : waiting.length
        ? { tone: 'info', label: 'Waiting', detail: `${waiting.map((p) => p.name).join(', ')}, no payment yet` }
        : site.last_payments?.app_store
          ? // Revenue that arrives from the app (the SDK, RevenueCat or Apple's notifications) has its own card below.
            { tone: 'ok', label: 'Connected', detail: 'App Store purchases' }
          : { tone: 'warn', label: 'Needs setup', detail: 'No provider connected' };
  return { id, title: 'Payments', icon: SetupIcons.payments, status };
}

/**
 * A tracker that worked and went silent is not "Working": past the same gap the sidebar and the product header use
 * (components/shell/health.ts productHealth), the tile turns amber with the same words, "No data since Dec 3, 14:00".
 */
export function lateStatus(status: CardStatus | null, site: Site, d: SetupData, now = Date.now()): CardStatus | null {
  if (!status || status.tone !== 'ok') return status;
  const last = d.row?.last_session_at ?? null;
  if (last === null) return status;
  const h = productHealth({ type: site.app_bundle_id && !hasWebsite(site) ? 'app' : 'website', createdAt: site.created_at, lastSeen: last, broken: null, tz: site.timezone }, now);
  return h.freshness ? { tone: 'warn', label: 'Late', detail: h.freshness } : status;
}

/** The setup step behind a tile, where there is one. */
function stepFor(tile: string, site: Site, state: SetupState | null): Step | undefined {
  if (!state) return undefined;
  const ids: Record<string, string[]> = {
    tracker: [`tracker:${site.id}`],
    'ios-sdk': [`sdk:${site.id}`],
    'app-store': [`apple:${site.id}`],
    agents: ['agent-key', 'agent-used'],
  };
  const steps = (ids[tile] ?? []).map((i) => state.steps.find((x) => x.id === i)).filter((x): x is Step => !!x);
  // Agents: the key first, then its first use.
  return steps.find((x) => x.status !== 'done' && x.status !== 'off') ?? steps[steps.length - 1];
}

function tilesFor(site: Site, d: SetupData, state: SetupState | null): { label: string; tiles: Tile[] }[] {
  const web = hasWebsite(site);
  const app = !!site.app_bundle_id;
  const t = (id: string, title: string, icon: ReactNode): Tile => {
    const step = stepFor(id, site, state);
    const status = step ? stepStatus(step) : statusFor(id, site, d);
    return { id, title, icon, status: id === 'tracker' || id === 'ios-sdk' ? lateStatus(status, site, d) : status };
  };
  return [
    {
      label: 'Tracking and revenue',
      tiles: [
        ...(web ? [t('tracker', 'Website tracker', SetupIcons.install)] : []),
        ...(app ? [t('ios-sdk', 'iOS app SDK', SetupIcons.appstore)] : []),
        paymentsTile(site, d, state),
        ...(app ? [t('app-store', 'App Store purchases', SetupIcons.appstore)] : []),
      ],
    },
    {
      label: 'Growth',
      tiles: !isPro ? [] : [
        ...(web ? [t('google', 'Search Console', SetupIcons.seo)] : []),
        ...(web ? [t('meta-ads', 'Meta ads', SetupIcons.ads)] : []),
        ...(web ? [t('x-posts', 'X posts', SetupIcons.ads)] : []),
        ...(app ? [t('apple-search-ads', 'Apple Search Ads', SetupIcons.ads)] : []),
      ],
    },
    {
      label: isPro ? 'Agents and devices' : 'Agents and people',
      tiles: [
        t('agents', 'Agents', SetupIcons.agents),
        ...(isPro ? [t('iphone-app', 'iPhone app', SetupIcons.phone), t('alert-rules', 'Alert rules', SetupIcons.alerts)] : []),
        ...(isPro ? [] : [t('share', 'Share links', SetupIcons.link), t('team', 'Team', SetupIcons.sharing)]),
      ],
    },
    {
      label: 'Sharing',
      tiles: !isPro ? [] : [t('share', 'Share links', SetupIcons.link), t('team', 'Team', SetupIcons.sharing)],
    },
  ].filter((g) => g.tiles.length);
}

/**
 * One setup score per product, in three states a founder can act on:
 * - working: a real signal arrived (a visit, a linked payment, a key in use).
 * - waits on you: required and not working yet, or anything broken.
 * - optional: not required and not set up; nothing is missing without it.
 * Pro steps in core (locked) count in none of them.
 */
export interface SetupScore {
  working: number;
  waiting: number;
  optional: number;
  /** Of the steps that wait on you, the ones your coding agent can do alone. */
  agentCan: number;
}

export function scoreOfSteps(steps: Step[]): SetupScore {
  const live = steps.filter((x) => x.status !== 'locked');
  const waits = (x: Step) => x.status === 'broken' || (x.required && x.status !== 'done' && x.status !== 'off');
  const waiting = live.filter(waits);
  return {
    working: live.filter((x) => x.status === 'done').length,
    waiting: waiting.length,
    optional: live.filter((x) => x.status !== 'done' && !waits(x)).length,
    agentCan: waiting.filter((x) => x.who === 'agent').length,
  };
}

/** The same score from the tiles' own checks, for a Worker without the setup state (an older one, a viewer). */
export function scoreOfTiles(tiles: Tile[]): SetupScore {
  const known = tiles.filter((x) => x.status);
  return {
    working: known.filter((x) => x.status!.tone === 'ok').length,
    waiting: known.filter((x) => x.status!.tone === 'error' || x.status!.tone === 'warn').length,
    optional: known.filter((x) => x.status!.tone === 'neutral' || x.status!.tone === 'info').length,
    agentCan: 0,
  };
}

/** "Ask your agent": Pro hands the step to the agent's plan; core copies the step's prompt for any coding agent. */
export function AskAgent({ site, title, evidence, href, prompt }: { site: Site; title: string; evidence: string; href: string; prompt?: string | null }) {
  if (isViewer()) return null;
  return (
    <ProSlot
      name="handToAgent"
      siteId={site.id}
      title={title}
      evidence={evidence}
      href={href}
      fallback={prompt ? <CopyButton value={prompt} label="Copy prompt for your agent" className="btn btn-sm" /> : null}
    />
  );
}

function ScoreCard({ site, score, next, loaded }: { site: Site; score: SetupScore; next: Step | null; loaded: boolean }) {
  const total = score.working + score.waiting + score.optional;
  const seg = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  // A step that lives in Settings opens its section on this page, whichever product the server's link names. A section
  // this edition has no group for (Alerts in core) opens the page that holds it instead.
  const hash = next?.url ? /\/settings(#[\w-]+)$/.exec(next.url)?.[1] ?? null : null;
  const known = hash ? GROUPS.some((g) => `#${g.id}` === hash) || CARDS.some((c) => `#${c.id}` === hash) : false;
  const here = known ? hash : null;
  const elsewhere = hash === '#alerts' && !known ? '/notifications' : null;
  // "Add an email channel in Settings, Alerts." reads odd inside Settings: the button names the place instead.
  const nextText = (next?.next ?? next?.outcome ?? '').replace(/ in Settings, [\w ]+\./, '.');
  const placeName = hash === '#alerts' ? 'Open Alerts' : 'Set up';
  return (
    <section className="card p-5" aria-label={`Setup of ${site.name}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <CardTitle className="text-[15px] font-semibold text-ink">Setup of {site.name}</CardTitle>
        {!isViewer() && (
          <a className="text-[13px] font-medium text-stone-500 underline-offset-2 hover:text-ink hover:underline" href="/get-started" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); navigate('/get-started'); }}>
            All setup steps
          </a>
        )}
      </div>
      {loaded ? (
        <dl className="mt-3 grid grid-cols-3 gap-3">
          <ScoreCell tone="bg-emerald-500" label="Working" value={score.working} />
          <ScoreCell tone="bg-amber-500" label="Waits on you" value={score.waiting} />
          <ScoreCell tone="bg-stone-300" label="Optional" value={score.optional} />
        </dl>
      ) : (
        <Skeleton className="mt-3 h-12 w-full" />
      )}
      {loaded && total > 0 && (
        <div className="mt-4 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
          <span className="rounded-full bg-emerald-500" style={{ width: seg(score.working) }} />
          <span className="rounded-full bg-amber-400" style={{ width: seg(score.waiting) }} />
          <span className="rounded-full bg-stone-200" style={{ width: seg(score.optional) }} />
        </div>
      )}
      {loaded && (
        <p className="mt-3 text-[13px] text-stone-500">
          {score.waiting === 0
            ? 'Nothing waits on you. The optional steps add more numbers when you want them.'
            : score.agentCan > 0
              ? `Your coding agent can do ${score.agentCan === score.waiting ? (score.waiting === 1 ? 'it' : `all ${score.waiting}`) : `${score.agentCan} of the ${score.waiting}`} without you.`
              : 'A step counts as working once its first real signal arrives: a visit, a linked payment, a key in use.'}
        </p>
      )}
      {next && (
        <div className="card-inset mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <StatusMark status={next.status} />
          <div className="min-w-0 flex-1 basis-60">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-semibold text-ink">{outcomeTitle(next)}</span>
              <WhoChip who={next.who} />
            </div>
            <div className="text-[13px] text-stone-500">{nextText}</div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <AskAgent site={site} title={next.title} evidence={next.next ?? next.outcome} href={here ? `/site/${site.id}/settings${here}` : `/get-started?step=${encodeURIComponent(next.id)}`} prompt={next.prompt} />
            {here ? (
              <a className="btn-dark btn-sm" href={here}>
                {placeName}
              </a>
            ) : elsewhere ? (
              <button type="button" className="btn-dark btn-sm" onClick={() => navigate(elsewhere)}>
                {placeName}
              </button>
            ) : (
              <button type="button" className="btn-dark btn-sm" onClick={() => navigate(`/get-started?step=${encodeURIComponent(next.id)}`)}>
                Set up
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function ScoreCell({ tone, label, value }: { tone: string; label: string; value: number }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[13px] text-stone-500">
        <span className={`h-2 w-2 shrink-0 rounded-full ${tone}`} aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-0.5 text-stat tabular-nums text-ink">{value}</dd>
    </div>
  );
}

/** The step behind a tile for its agent prompt: the tile's own step, or the payment step for Payments. */
function promptFor(tile: Tile, site: Site, state: SetupState | null): string | null {
  if (!state) return null;
  const id = tile.title === 'Payments' ? `payments:${site.id}` : null;
  const step = (id && state.steps.find((x) => x.id === id)) || stepFor(tile.id, site, state);
  return step?.prompt ?? null;
}

/** Tiles only the owner can act on: sharing, a teammate's invite, a sign-in to an ad account. */
const OWNER_ONLY = new Set(['share', 'team', 'meta-ads', 'x-posts', 'iphone-app']);

/** One tile: its state, and while it is not working, the two ways to get it there. */
function SetupTile({ tile: x, site, state }: { tile: Tile; site: Site; state: SetupState | null }) {
  const pending = x.status && x.status.tone !== 'ok' && x.status.label !== 'Pro';
  return (
    <div className="card card-hover group relative flex min-w-0 flex-col px-4 py-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.055] text-stone-500 transition-colors duration-fast group-hover:text-ink" aria-hidden="true">
          {x.icon}
        </span>
        {x.status ? <StatusChip tone={x.status.tone}>{x.status.label}</StatusChip> : <Skeleton className="h-[22px] w-20 rounded-full" />}
      </div>
      {/* The title is the card's link; the overlay makes the whole card open it, under the action buttons. */}
      <a href={`#${x.id}`} className="mt-3 truncate text-sm font-semibold text-ink after:absolute after:inset-0 after:rounded-card after:content-['']">
        {x.title}
      </a>
      <span className="mt-0.5 min-h-5 text-[13px] text-stone-500">{x.status ? (x.status.detail ?? ' ') : <Skeleton className="mt-1 h-3.5 w-28" />}</span>
      {pending && !isViewer() && (
        <div className="relative z-[1] mt-3 flex flex-wrap items-center gap-2">
          <a className="btn btn-sm" href={`#${x.id}`}>
            Set up
          </a>
          {/* An agent cannot share a link or invite a teammate for you: those tiles offer Set up only. */}
          {!OWNER_ONLY.has(x.id) && <AskAgent site={site} title={`Set up ${x.title} for ${site.name}`} evidence={x.status!.detail ?? x.status!.label} href={`/site/${site.id}/settings#${x.id}`} prompt={promptFor(x, site, state)} />}
        </div>
      )}
    </div>
  );
}

/** The status a group's dot on the Settings rail reads: the same as its tiles here, so the two never disagree. */
export function tileStatuses(site: Site, d: SetupData, state: SetupState | null): Tile[] {
  return tilesFor(site, d, state).flatMap((g) => g.tiles);
}

export function OverviewGroup({ site }: { site: Site }) {
  const setup = useSetup();
  const answer = useSetupState({ enabled: !isViewer() });
  // A state that does not know this site (a sample, a site added a second ago) leaves the cards to their own checks.
  const state = answer.state?.sites.some((x) => x.id === site.id) ? answer.state : null;
  const d = setup?.data;
  if (!d) return null;
  const groups = tilesFor(site, d, state);
  const tiles = groups.flatMap((g) => g.tiles);
  const score = state ? scoreOfSteps(stepsOfSite(state.steps, site.id, true)) : scoreOfTiles(tiles);
  const next = state ? nextStep(state, site.id) : null;
  const loaded = !!state || tiles.every((x) => x.status);
  return (
    <div className="space-y-4">
      <ScoreCard site={site} score={score} next={next} loaded={loaded} />

      {groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <CardTitle className="mb-2 mt-2 text-[13px] font-semibold text-stone-500">{g.label}</CardTitle>
          <Stagger className={`grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4 ${g.tiles.length >= 4 ? 'xl:grid-cols-4' : g.tiles.length === 3 ? 'xl:grid-cols-3' : ''}`}>
            {g.tiles.map((x) => (
              <SetupTile key={x.id + x.title} tile={x} site={site} state={state} />
            ))}
          </Stagger>
        </section>
      ))}

      {/* The deployment's secrets and scheduled jobs: detail for whoever runs the server, folded away from the main flow. */}
      <SettingsCard id="setup-checklist" title="Server checks" className="mt-2" desc="What the server needs for every product, checked one by one.">
        <Disclosure summary="Show the checks">
          <SetupChecklist />
        </Disclosure>
      </SettingsCard>
    </div>
  );
}
