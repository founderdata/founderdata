import { useEffect, useMemo, useState } from 'react';
import { navigate } from '../App';
import { AddSite } from '../components/AddSite';
import { CopySummary } from '../components/CopySummary';
import { coreChanges, coreNeedsYou, mergeChanges, needsCounts, periodDays, reachSentence, setupLine, staleCaveat, type BriefItem } from '../components/home/brief';
import { NeedsYouList, WhatChanged } from '../components/home/BriefList';
import { AgentPanel, GrowPanel, LastNight, moneyLensPath, PhoneMoreDetail, ProductsPanel, SourcesPanel, topProduct } from '../components/home/BriefSide';
import { Caveat, DateLine, Headline, SetupLine, useFirstLoadToday, Vitals } from '../components/home/BriefTop';
import { HomeHeader } from '../components/home/HomeHeader';
import { BriefSkeleton, FirstRun, HomeError, HowCounted } from '../components/home/HomeStates';
import { LiveCard, useTwoColumns } from '../components/home/LiveCard';
import { RevenueChartCard } from '../components/home/MoneyCard';
import { Ranking } from '../components/home/Ranking';
import { PREVIOUS } from '../components/home/shared';
import { homeUrl, usePeriod, withPeriod } from '../components/shell/period';
import { setShownNeeds } from '../components/shell/state';
import { Payments } from '../components/home/SourcesPayments';
import type { HomeData } from '../components/home/types';
import { VisitorsChart } from '../components/home/VisitorsChart';
import { ProSlot } from '../components/ProSlot';
import { Reveal, Skeleton, StatusChip } from '../components/ui';
import { api, isViewer } from '../lib/api';
import { ACCOUNT_PAGE } from '../lib/layout';
import { isPro, proUi } from '../lib/pro';
import { cardDismissed, dismissCard, getStartedSkipped, homeSetupView } from '../lib/setup';
import { useApi } from '../lib/useApi';
import { useMedia } from '../lib/useMedia';
import { useSetupState } from '../lib/useSetupState';
import type { GrowthData } from '../../shared/growth';

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M3 8h10M8 3v10" />
    </svg>
  );
}

/**
 * The Brief: the answer first. A date line, one sentence built from the measured totals, four vitals, then what needs
 * the owner and what changed (ranked by money at stake) beside the products, the sources of revenue, the agent and Grow.
 * Charts, the ranking and the latest payments sit lower, under More detail. A period change keeps the old numbers on
 * screen, dimmed, until the new ones arrive.
 *
 * Pro fills these slots: `briefLastNight` (the agent's night, under the headline), `briefReach` (search, AI answers,
 * links and App Store reach under the vitals), `briefNeedsYou` (the queue), `briefChanges` (rows merged into What
 * changed), `briefAgent` (the last session, only in a Pro build without `briefLastNight`) and `handToAgent` (the button
 * on every row). components/home/brief.ts has their props. Every card's header is one link to its page (CardHeaderLink).
 */
export function Home() {
  // The app's one period (components/shell/period.tsx): every preset the top bar offers, and a custom range.
  const [period] = usePeriod();
  const custom = period === 'custom';
  const [adding, setAdding] = useState(false);
  const [reload, setReload] = useState(0);
  // No tz: the server counts days in the reporting timezone, so Home, the iPhone and the read API show the same numbers.
  const res = useApi<HomeData>(homeUrl(period), reload) as ReturnType<typeof useApi<HomeData>> & { isRefreshing?: boolean };
  const { data, error, loading } = res;
  // Ad spend, Search Console and AI checks for Pro's growth row in More detail: a request of its own. Its route answers
  // the presets only, so a custom range shows no growth row.
  const growth = useApi<GrowthData>(isPro && !custom ? `/api/home/growth?period=${period}` : null, reload);
  const refreshing = res.isRefreshing ?? (loading && !!data);
  const viewer = isViewer();
  const hasSites = !!data?.sites.length;
  const countUp = useFirstLoadToday();
  const fromSm = useMedia('(min-width: 640px)');
  // What the period is compared with, in words. All time has nothing before it: an empty phrase says no comparison.
  const previous = custom ? (data ? `the ${periodDays(data)} days before` : 'the period before') : (PREVIOUS[period] ?? 'the period before');

  // Setup (GET /api/v1/setup): the first run opens Get started full screen; later one line under the headline.
  const setup = useSetupState({ enabled: !viewer });
  const [dismissed, setDismissed] = useState(() => cardDismissed());
  const setupView = homeSetupView(setup.state, { viewer, skipped: getStartedSkipped(), dismissed });
  useEffect(() => {
    if (setupView !== 'get-started') return;
    // Replace, so Back from Get started does not land here and bounce again. ?setup= (a sample) comes along.
    const sample = new URLSearchParams(window.location.search).get('setup');
    window.history.replaceState(null, '', `/get-started${sample ? `?setup=${encodeURIComponent(sample)}` : ''}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [setupView]);
  // Without the setup route (an older Worker), a deployment with no sites opens Add site at once, as before.
  useEffect(() => {
    if (data && !data.sites.length && !isViewer() && setup.ready && !setup.state) setAdding(true);
  }, [data, setup.ready, setup.state]);
  const steps = setupView === 'card' && setup.state ? setupLine(setup.state) : null;

  // Needs you: Pro's queue when it has the slot (it reports its counts for the headline), else core's list.
  const proQueue = isPro && !viewer && !!proUi?.slots.briefNeedsYou;
  const [proCounts, setProCounts] = useState<{ broken: number; waiting: number } | null>(null);
  const needs = useMemo(() => (data ? coreNeedsYou(data, setup.state) : []), [data, setup.state]);
  // Late data makes the totals short: one muted line under the headline says for which products (decision 1).
  const caveat = useMemo(() => (data ? staleCaveat(data, setup.state) : null), [data, setup.state]);
  const counts = proQueue ? proCounts : needsCounts(needs);
  // The sidebar's Brief badge and the phone's Brief tab show the count the headline shows (components/shell/state.ts).
  useEffect(() => {
    if (counts && data) setShownNeeds(counts);
  }, [counts, data]);

  // What changed: core's rows and Pro's (briefChanges hands them over), ranked together. Pro's count of the agent's
  // changes replaces core's chart-note count, so the card states one count.
  const [proItems, setProItems] = useState<BriefItem[]>([]);
  const changes = useMemo(() => (data ? mergeChanges(coreChanges(data, previous), proItems) : []), [data, previous, proItems]);

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    window.dispatchEvent(new Event('ml:logout'));
  }

  const dim = `transition-opacity duration-base ${refreshing ? 'opacity-60' : ''}`;
  const needsFallback = data ? <NeedsYouList items={needs} sites={data.sites} viewer={viewer} /> : null;
  // Where the agent card goes: Pro's Last night (`briefLastNight`), core's compact card, or, in a Pro build from before
  // the Last night card, nothing up top and Pro's Your agent panel in the right column as before.
  const lastNightSlot: 'pro' | 'core' | 'none' = !isPro ? 'core' : proUi?.slots.briefLastNight ? 'pro' : 'none';
  const top = data ? topProduct(data) : null;
  // Reach in the headline (round 3, decision 3): the Brief's own sentence from the growth answer of the same period,
  // unless Pro's reach row says one (`onSentence`, a string or null). undefined: the slot has not said anything.
  const [slotReach, setSlotReach] = useState<string | null | undefined>(undefined);
  const ownReach = useMemo(() => (growth.data && data && growth.data.period === data.period ? reachSentence(growth.data) : null), [growth.data, data]);
  const reach = slotReach !== undefined ? slotReach : ownReach;
  // The Live card mounts once: at the top of the right column from lg up, after Needs you and the numbers below it.
  const twoColumns = useTwoColumns();

  return (
    <div className={ACCOUNT_PAGE}>
      <HomeHeader onLogout={logout} />

      <div className="mt-5 sm:mt-6">
        {error && data && (
          <div className="mb-4">
            <HomeError inline message={error} onRetry={() => setReload((n) => n + 1)} />
          </div>
        )}

        {!data || (!viewer && !setup.ready) || setupView === 'get-started' ? (
          error ? <HomeError inline={false} message={error} onRetry={() => setReload((n) => n + 1)} /> : <BriefSkeleton />
        ) : !hasSites ? (
          <Reveal>
            <FirstRun viewer={viewer} onAdd={() => setAdding(true)} />
          </Reveal>
        ) : (
          <div aria-busy={refreshing || undefined}>
            {/* The page's one atmosphere: a soft glow and a dotted grid behind the headline, as behind the site's hero. */}
            <Reveal className="fd-atmos">
              <DateLine
                data={data}
                period={period}
                previous={previous}
                right={
                  <>
                    {viewer && (
                      <StatusChip tone="neutral" title="The viewer login only reads (docs/GUIDE.md, Viewer login).">
                        Read-only login
                      </StatusChip>
                    )}
                    <HowCounted tz={data.tz} sites={data.sites} />
                    <CopySummary />
                    {!viewer && (
                      <button className="btn-ghost h-9 px-2.5 sm:px-3" onClick={() => setAdding(true)} title="Add product">
                        <PlusIcon />
                        <span className="max-xl:sr-only">Add product</span>
                      </button>
                    )}
                  </>
                }
              />
              <div className={dim}>
                <Headline data={data} previous={previous} needs={counts} reach={reach} />
              </div>
              {/* The caveat and the setup line share one row, so the first screen keeps room for the reach row. */}
              {(caveat || steps) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1">
                  {caveat && <Caveat text={caveat} />}
                  {steps && (
                    <SetupLine
                      className=""
                      left={steps.left}
                      agent={steps.agent}
                      onDismiss={() => {
                        dismissCard();
                        setDismissed(true);
                      }}
                    />
                  )}
                </div>
              )}
            </Reveal>

            {/* Round 3, decision 3. Wide: the agent's Last night card, the four vitals and the reach row, all on the first
                screen at 1440x900 and 1100x800, then Needs you and What changed beside the products, sources and Grow. A
                phone reads the headline, Last night, reach, Needs you, the numbers, then Live: the columns dissolve (contents)
                below lg, so their cards take their place by order. */}
            <div className="mt-5 flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:items-start">
              {lastNightSlot !== 'none' && (
                <Reveal delay={40} className="order-1 min-w-0 empty:hidden lg:order-none lg:col-span-12">
                  <LastNight data={data} period={period} setup={setup.state} viewer={viewer} needs={counts} />
                </Reveal>
              )}
              <div className="contents lg:col-span-12 lg:flex lg:min-w-0 lg:flex-col lg:gap-3">
                <Reveal delay={60} className="order-4 min-w-0 lg:order-none">
                  <div className={dim}>
                    <Vitals data={data} countUp={countUp} />
                  </div>
                </Reveal>
                {/* Reach next to money: Google clicks, average position, AI answers, linking sites, App Store keywords.
                    Pro draws it (`briefReach`, with ReachStrip); core has none of these numbers, so nothing shows. */}
                {isPro && (
                  <Reveal delay={70} className="order-2 min-w-0 empty:hidden lg:order-none">
                    <ProSlot name="briefReach" sites={data.sites} period={period} data={data} onSentence={setSlotReach} />
                  </Reveal>
                )}
              </div>

              <div className="contents lg:col-span-7 lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
                <Reveal delay={90} className="order-3 min-w-0 lg:order-none">
                  {proQueue ? (
                    <ProSlot name="briefNeedsYou" coreItems={needs} sites={data.sites} period={period} onCount={setProCounts} fallback={needsFallback} loading={<Skeleton className="h-[232px] w-full rounded-card" />} />
                  ) : isPro && !viewer ? (
                    // A Pro build from before the Brief: its Needs you strip, until it has the slot.
                    <ProSlot name="needsYouStrip" fallback={needsFallback} />
                  ) : (
                    needsFallback
                  )}
                </Reveal>
                {!twoColumns && (
                  <Reveal delay={100} className="order-5 min-w-0">
                    <LiveCard compact />
                  </Reveal>
                )}
                <Reveal delay={120} className="order-6 min-w-0 lg:order-none">
                  <div className={dim}>
                    <WhatChanged items={changes} sites={data.sites} viewer={viewer} href={isPro ? withPeriod('/plan') : null} />
                  </div>
                </Reveal>
                {/* Grow sits under What changed from lg up, so the two columns end near each other; on a phone it comes
                    last, after the products. */}
                {!viewer && (
                  <Reveal delay={150} className="hidden lg:block">
                    <GrowPanel setup={setup.state} id="grow-title-wide" />
                  </Reveal>
                )}
                {/* Pro's rows for What changed (errors, recordings): the slot draws nothing and hands them over. */}
                {isPro && <ProSlot name="briefChanges" sites={data.sites} period={period} onItems={setProItems} />}
              </div>
              <div className="order-7 flex min-w-0 flex-col gap-4 lg:order-none lg:col-span-5">
                {/* The globe heads the right column: beside Needs you on the first scroll, and the money, agent and reach
                    rows above keep the first screen (docs/DESIGN.md, "Where the globe lives"). */}
                {twoColumns && (
                  <Reveal delay={100}>
                    <LiveCard />
                  </Reveal>
                )}
                <Reveal delay={110}>
                  <div className={dim}>
                    <ProductsPanel data={data} setup={setup.state} />
                  </div>
                </Reveal>
                <Reveal delay={140}>
                  <div className={dim}>
                    <SourcesPanel data={data} />
                  </div>
                </Reveal>
                {lastNightSlot === 'none' && (
                  <Reveal delay={170}>
                    <AgentPanel data={data} setup={setup.state} viewer={viewer} />
                  </Reveal>
                )}
                {!viewer && (
                  <Reveal delay={200} className="lg:hidden">
                    <GrowPanel setup={setup.state} />
                  </Reveal>
                )}
              </div>
            </div>

            <section className="mt-14" aria-labelledby="more-title">
              <div className="flex items-center gap-4">
                <h2 id="more-title" className="text-title text-ink">
                  More detail
                </h2>
                <span className="divider-glow flex-1" aria-hidden="true" />
              </div>
              {/* A phone gets links into the products and the five latest payments; the charts and the ranking live
                  on the product pages there, so the Brief ends after three screens. */}
              <div className={`mt-4 flex flex-col gap-4 sm:hidden ${dim}`}>
                <div id="more-phone" tabIndex={-1} className="scroll-mt-20 outline-none">
                  <PhoneMoreDetail data={data} setup={setup.state} />
                </div>
                <Payments payments={data.payments.slice(0, 5)} href={top ? withPeriod(moneyLensPath(top)) : null} />
              </div>
              {/* Mounted from sm up only: a chart under display: none measures 0 by 0 and warns. */}
              {fromSm && (
              <div className={`mt-4 hidden grid-cols-1 gap-4 sm:grid lg:grid-cols-12 ${dim}`}>
                {isPro && !custom && (
                  <div className="lg:col-span-12">
                    <div className={growth.loading ? 'opacity-60' : ''}>
                      {/* Spend and revenue of the same period only: while they differ, the row shows its skeleton. */}
                      <ProSlot
                        name="growthRow"
                        sites={data.sites}
                        growth={growth.data && growth.data.period === data.period ? growth.data : null}
                        period={data.period}
                        minBase={data.minBase}
                        error={growth.error ?? (growth.data && growth.data.period !== data.period && !growth.loading ? 'The answer did not match this period.' : undefined)}
                        onRetry={() => setReload((n) => n + 1)}
                      />
                    </div>
                  </div>
                )}
                {isPro && <ProSlot name="planRow" sites={data.sites} className="lg:col-span-12" />}
                <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
                  <div>
                    <RevenueChartCard data={data} />
                  </div>
                  <VisitorsChart series={data.series} granularity={data.range.granularity} partial={!!data.partial} lastAt={data.sites.reduce<number | null>((m, s) => (s.lastSeen != null && (m == null || s.lastSeen > m) ? s.lastSeen : m), null)} />
                </div>
                <div className="flex min-w-0 flex-col lg:col-span-5 [&>section]:flex-1">
                  <Payments payments={data.payments} href={top ? withPeriod(moneyLensPath(top)) : null} />
                </div>
                <div id="ranking" tabIndex={-1} className="min-w-0 scroll-mt-20 outline-none lg:col-span-12">
                  <Ranking sites={data.sites} period={period} minBase={data.minBase} tz={data.tz} data={data} />
                </div>
              </div>
              )}
            </section>
          </div>
        )}
      </div>

      {data && hasSites && (
        // Fine print: days counted in the reporting timezone. The write pool lives in Settings, Data.
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-stone-200/60 pt-4 text-xs text-stone-400">
          <span>
            Days run on {data.tz} time, the reporting timezone.{' '}
            {!viewer && (
              <button className="underline underline-offset-2 transition-colors duration-fast hover:text-ink" onClick={() => navigate(`/site/${data.sites[0].id}/settings#reporting-timezone`)}>
                Change it
              </button>
            )}
          </span>
        </footer>
      )}
      <AddSite open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
