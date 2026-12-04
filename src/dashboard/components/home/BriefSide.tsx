import { useMemo, useState, type ReactNode } from 'react';
import { navigate } from '../../App';
import { fmtNumber } from '../../lib/format';
import type { SetupState } from '../../lib/setup';
import { SourceIcon } from '../Icons';
import { ProSlot } from '../ProSlot';
import { MeterBar } from '../ui';
import { InfoTip } from '../InfoTip';
import { agentState, growRows, healthOf, fullMoney, mainCurrency, mainNumber, productVerdict } from './brief';
import { PERFORMANCE_DOT, PERFORMANCE_LEGEND, rankProducts } from '../shell/health';
import { withPeriod } from '../shell/period';
import { PhoneGlyph, SiteIcon } from './shared';
import { WeekSpark } from './Spark';
import type { HomeData } from './types';

// The Brief's right column: products with their health, where customers came from, the agent and Grow. Products,
// sources and the agent are hairline panels on the page color, for reading; Grow is a filled card like the queues on
// the left, because it is for acting.

function go(e: React.MouseEvent, href: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigate(href);
}

function Panel({ id, title, right, children, className = '', card = false, tip }: { id: string; title: string; right?: ReactNode; children: ReactNode; className?: string; card?: boolean; tip?: ReactNode }) {
  return (
    <section className={`${card ? 'card' : 'panel'} overflow-hidden ${className}`} aria-labelledby={id}>
      <div className="flex min-h-11 items-center justify-between gap-3 px-5 pt-3">
        <h2 id={id} className="flex items-center gap-1.5 text-[15px] font-semibold tracking-[-0.01em] text-ink">
          {title}
          {tip}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

const VERDICT_TONE = { up: 'text-revenueText', down: 'text-stone-500', flat: 'text-stone-400', broken: 'text-red-700 dark:text-red-400' } as const;

/** What the dot means, under the Products heading's info button. */
function HealthLegend() {
  return (
    <InfoTip label="What the dots mean" size={13}>
      <span className="block space-y-1.5">
        {PERFORMANCE_LEGEND.map((l) => (
          <span key={l.performance} className="flex items-start gap-2">
            <span className={`mt-[5px] h-2 w-2 shrink-0 rounded-full ${PERFORMANCE_DOT[l.performance]}`} aria-hidden="true" />
            <span>{l.text}</span>
          </span>
        ))}
        <span className="block pt-1 text-stone-400">The line is the last 8 full weeks. The number and the line under the name are for the period on screen.</span>
      </span>
    </InfoTip>
  );
}

/**
 * Every product with its dot, a one-line verdict, 8 weeks of revenue or visitors, and its one number, in the sidebar's
 * order (rankProducts): broken first, then by the period's revenue, then by the main count. The first screen ranks the
 * portfolio: "ShipKit +$1,799, up 44%", "Indie Notes, No data since Nov 29, 09:00".
 */
export function ProductsPanel({ data, setup }: { data: HomeData; setup: SetupState | null }) {
  const cc = mainCurrency(data);
  const [all, setAll] = useState(false);
  const rows = useMemo(
    () =>
      rankProducts(
        data.sites.map((s) => {
          const n = mainNumber(s, cc);
          const h = healthOf(s, data, setup);
          return { s, n, h, v: productVerdict(s, n, h), performance: h.performance, money: n.money ? n.value : null, count: n.money ? 0 : n.value, name: s.name };
        }),
      ),
    [data, setup, cc],
  );
  const SHOWN = 7;
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <Panel id="products-title" title="Products" tip={<HealthLegend />}>
      <ul className="px-2 pb-2 pt-1" aria-label="Products">
        {shown.map(({ s, n, h, v }) => {
          const href = withPeriod(`/site/${s.id}`);
          return (
            <li key={s.id}>
              <a href={href} onClick={(e) => go(e, href)} className="flex min-h-[52px] items-center gap-3 rounded-[12px] px-3 py-1.5 transition-colors duration-fast hover:bg-stone-50 dark:hover:bg-ink/[0.03]" title={`${s.name}: ${h.text}`}>
                <span className={`h-2 w-2 shrink-0 rounded-full ${PERFORMANCE_DOT[h.performance]}`} role="img" aria-label={h.text} />
                <SiteIcon site={s} size={16} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] font-medium text-ink">{s.name}</span>
                  <span className={`mt-0.5 block truncate text-xs tabular-nums ${VERDICT_TONE[v.tone]}`}>{v.text}</span>
                </span>
                <span className="hidden xl:block">
                  <WeekSpark site={s} />
                </span>
                <span className="w-[5.5rem] shrink-0 text-right leading-tight">
                  <span className={`block text-[13px] font-medium tabular-nums ${n.money ? 'text-ink' : 'text-stone-700'}`}>{n.text}</span>
                  <span className="block text-[11px] text-stone-400">{n.label.toLowerCase()}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {rows.length > SHOWN && (
        <div className="px-5 pb-3">
          <button type="button" className="btn-xs" aria-expanded={all} onClick={() => setAll((a) => !a)}>
            {all ? 'Show fewer' : `All ${rows.length} products`}
          </button>
        </div>
      )}
    </Panel>
  );
}

/**
 * Where customers came from across every product: the top 5 sources by revenue, or by visitors when nothing paid, and
 * the rest behind "All N sources". A product page splits this by channel for one product.
 */
export function SourcesPanel({ data }: { data: HomeData }) {
  const cc = mainCurrency(data);
  const [all, setAll] = useState(false);
  const byRevenue = data.sources.some((s) => (s.revenue[cc] ?? 0) > 0);
  const sorted = useMemo(
    () => [...data.sources].filter((s) => (byRevenue ? (s.revenue[cc] ?? 0) > 0 : s.visitors > 0)).sort((a, b) => (byRevenue ? (b.revenue[cc] ?? 0) - (a.revenue[cc] ?? 0) : b.visitors - a.visitors)),
    [data.sources, byRevenue, cc],
  );
  const rows = all ? sorted : sorted.slice(0, 5);
  const top = byRevenue ? Math.max(1, ...rows.map((r) => r.revenue[cc] ?? 0)) : Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <Panel id="sources-brief-title" title={byRevenue ? 'Where customers came from' : 'Where visitors came from'} right={<span className="text-xs text-stone-400">All products, {byRevenue ? 'by revenue' : 'by visitors'}</span>}>
      {rows.length ? (
        <ul className="px-5 pb-4 pt-1" aria-label="Top sources">
          {rows.map((r) => {
            const v = byRevenue ? r.revenue[cc] ?? 0 : r.visitors;
            return (
              <li key={r.label} className="flex h-9 items-center gap-3 text-[13px]">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                  {r.appStore ? <PhoneGlyph size={16} /> : r.noVisit ? <span className="text-stone-300" aria-hidden="true">–</span> : <SourceIcon source={r.label} domain={r.domain} size={16} />}
                </span>
                <span className="w-28 min-w-0 shrink-0 truncate font-medium text-ink sm:w-32" title={r.appStore ? "Apple's report, no linked visit" : r.noVisit ? 'Payments with no linked visit' : r.channel}>
                  {r.label === 'Direct/None' ? 'Direct' : r.label}
                </span>
                <span className="min-w-0 flex-1">
                  <MeterBar share={v / top} tone={byRevenue ? 'revenue' : 'visitors'} />
                </span>
                <span className="w-16 shrink-0 text-right font-medium tabular-nums text-ink">{byRevenue ? fullMoney(v, cc) : fmtNumber(v)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-5 pb-5 pt-1 text-[13px] text-stone-500">No visits in this period yet.</p>
      )}
      {sorted.length > 5 && (
        <div className="-mt-2 px-5 pb-3">
          <button type="button" className="btn-xs" aria-expanded={all} onClick={() => setAll((a) => !a)}>
            {all ? 'Show fewer' : `All ${sorted.length} sources`}
          </button>
        </div>
      )}
    </Panel>
  );
}

function SparkGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 2.5 9.1 6.4 13 7.5 9.1 8.6 8 12.5 6.9 8.6 3 7.5 6.9 6.4z" />
    </svg>
  );
}

/**
 * Your agent: Pro's last session, its length, what it did and the next run (`briefAgent`). Core says whether a coding
 * agent is connected over MCP, from the setup steps.
 */
export function AgentPanel({ data, setup, viewer }: { data: HomeData; setup: SetupState | null; viewer: boolean }) {
  const a = agentState(setup);
  const fallback = (
    <Panel id="agent-title" title="Your agent">
      <div className="flex items-start gap-3 px-5 pb-4 pt-1">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-700">
          <SparkGlyph />
        </span>
        <div className="min-w-0 text-[13px] leading-5">
          {a.connected ? (
            <>
              <p className="font-medium text-ink">Connected over MCP</p>
              <p className="text-stone-500">{a.evidence ?? 'Your agent reads these numbers and checks setup itself.'}</p>
            </>
          ) : (
            <>
              <p className="font-medium text-ink">{a.keyed ? 'Your agent has a key and has not called yet' : 'No agent connected yet'}</p>
              <p className="text-stone-500">With a key, your coding agent reads every number here and does most of the setup.</p>
              {!viewer && setup && (
                <a href={`/get-started?step=${a.stepId}`} onClick={(e) => go(e, `/get-started?step=${a.stepId}`)} className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-violet-50 px-3 text-xs font-medium text-violet-700 transition-colors duration-fast hover:bg-violet-200/60">
                  Connect your agent
                </a>
              )}
            </>
          )}
        </div>
      </div>
    </Panel>
  );
  return <ProSlot name="briefAgent" sites={data.sites} setup={setup} viewer={viewer} fallback={fallback} />;
}

/** Features not set up yet, one line each, with Ask agent (copies its prompt) or Set up. In core, Pro features say Pro. */
export function GrowPanel({ setup, id = 'grow-title' }: { setup: SetupState | null; id?: string }) {
  const rows = growRows(setup);
  const [copied, setCopied] = useState<string | null>(null);
  if (!rows.length) return null;
  const shown = rows.slice(0, 4);
  return (
    <Panel
      id={id}
      title="Grow"
      card
      right={
        rows.length > shown.length ? (
          <a href="/get-started" onClick={(e) => go(e, '/get-started')} className="btn-xs -mr-2.5">
            All {rows.length}
          </a>
        ) : undefined
      }
    >
      <ul className="px-2 pb-2 pt-1" aria-label="Not set up yet">
        {shown.map((r) => (
          <li key={r.id} className="flex min-h-11 items-center gap-3 rounded-[12px] px-3 py-1.5" title={r.outcome}>
            <span className="min-w-0 flex-1 text-[13px] leading-5">
              <span className="font-medium text-ink">{r.title}</span>
              {r.products > 1 && <span className="text-stone-400"> · {r.products} products</span>}
              <span className="block truncate text-xs text-stone-500">{r.outcome}</span>
            </span>
            {r.locked ? (
              <a
                href={`/get-started?step=${encodeURIComponent(r.id)}`}
                onClick={(e) => go(e, `/get-started?step=${encodeURIComponent(r.id)}`)}
                className="fd-hit relative inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-medium text-stone-500 ring-1 ring-inset ring-stone-200 transition-colors duration-fast hover:text-ink"
                title="Needs FounderData Pro"
              >
                Pro
              </a>
            ) : r.prompt ? (
              <button
                type="button"
                className="fd-hit relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-violet-50 px-2.5 text-xs font-medium text-violet-700 transition-colors duration-fast hover:bg-violet-200/60"
                title="Copies the prompt for your coding agent"
                onClick={() =>
                  navigator.clipboard?.writeText(r.prompt!).then(
                    () => {
                      setCopied(r.id);
                      setTimeout(() => setCopied(null), 1600);
                    },
                    () => undefined,
                  )
                }
              >
                <SparkGlyph />
                <span aria-live="polite">{copied === r.id ? 'Copied' : 'Ask agent'}</span>
              </button>
            ) : (
              <a href={r.href} onClick={(e) => go(e, r.href)} className="fd-hit relative inline-flex h-7 shrink-0 items-center rounded-full bg-ink/[0.055] px-2.5 text-xs font-medium text-ink transition-colors duration-fast hover:bg-ink/[0.09]">
                Set up
              </a>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/**
 * More detail on a phone: one link per product, in the one product order, into its page, where the lenses hold the
 * charts, the ranking and the sources the desktop Brief shows here.
 */
export function PhoneMoreDetail({ data, setup }: { data: HomeData; setup: SetupState | null }) {
  const cc = mainCurrency(data);
  const rows = rankProducts(
    data.sites.map((s) => {
      const n = mainNumber(s, cc);
      const h = healthOf(s, data, setup);
      return { s, h, performance: h.performance, money: n.money ? n.value : null, count: n.money ? 0 : n.value, name: s.name };
    }),
  );
  return (
    <Panel id="more-phone-title" title="Open a product" right={<span className="text-xs text-stone-400">Charts and sources</span>}>
      <ul className="px-2 pb-2 pt-1" aria-label="Products">
        {rows.map(({ s, h }) => {
          const href = withPeriod(`/site/${s.id}`);
          return (
            <li key={s.id}>
              <a href={href} onClick={(e) => go(e, href)} className="flex min-h-12 items-center gap-3 rounded-[12px] px-3 text-[14px] transition-colors duration-fast active:bg-ink/[0.05]">
                <span className={`h-2 w-2 shrink-0 rounded-full ${PERFORMANCE_DOT[h.performance]}`} role="img" aria-label={h.text} />
                <SiteIcon site={s} size={16} />
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{s.name}</span>
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-stone-400" aria-hidden="true">
                  <path d="m6 3 5 5-5 5" />
                </svg>
              </a>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
