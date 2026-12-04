import { useMemo, useState, type ReactNode } from 'react';
import { navigate } from '../../App';
import { fmtNumber } from '../../lib/format';
import type { SetupState } from '../../lib/setup';
import { SourceIcon } from '../Icons';
import { ProSlot } from '../ProSlot';
import { MeterBar } from '../ui';
import { agentState, growRows, HEALTH_LABEL, healthOf, fullMoney, mainCurrency, mainNumber, type Health } from './brief';
import { PhoneGlyph, SiteIcon } from './shared';
import { WeekSpark } from './Spark';
import type { HomeData } from './types';

// The Brief's right column: products with their health, where customers came from, the agent and Grow. Each is a
// hairline panel on the page color: they are for reading, the cards on the left are for acting.

function go(e: React.MouseEvent, href: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigate(href);
}

function Panel({ id, title, right, children, className = '' }: { id: string; title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel overflow-hidden ${className}`} aria-labelledby={id}>
      <div className="flex min-h-11 items-center justify-between gap-3 px-5 pt-3">
        <h2 id={id} className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

const DOT: Record<Health, string> = {
  fine: 'bg-emerald-500',
  quiet: 'bg-amber-500',
  broken: 'bg-red-500',
  new: 'bg-transparent ring-[1.5px] ring-inset ring-stone-300',
};

/** Every product: health dot, name, 8 weeks of revenue or visitors, and its one number. Most revenue first. */
export function ProductsPanel({ data, setup }: { data: HomeData; setup: SetupState | null }) {
  const cc = mainCurrency(data);
  const [all, setAll] = useState(false);
  const rows = useMemo(
    () =>
      data.sites
        .map((s) => ({ s, n: mainNumber(s, cc), h: healthOf(s, data, setup) }))
        .sort((a, b) => Number(b.n.money) - Number(a.n.money) || b.n.value - a.n.value || a.s.name.localeCompare(b.s.name)),
    [data, setup, cc],
  );
  const SHOWN = 7;
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <Panel id="products-title" title="Products" right={<span className="text-xs text-stone-400">8 weeks</span>}>
      <ul className="px-2 pb-2 pt-1" aria-label="Products">
        {shown.map(({ s, n, h }) => (
          <li key={s.id}>
            <a
              href={`/site/${s.id}`}
              onClick={(e) => go(e, `/site/${s.id}`)}
              className="flex h-11 items-center gap-3 rounded-[12px] px-3 transition-colors duration-fast hover:bg-stone-50"
              title={`${s.name}: ${HEALTH_LABEL[h]}`}
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[h]}`} role="img" aria-label={HEALTH_LABEL[h]} />
              <SiteIcon site={s} size={16} />
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{s.name}</span>
              <span className="hidden sm:block">
                <WeekSpark site={s} />
              </span>
              <span className="w-[5.5rem] shrink-0 text-right leading-tight">
                <span className={`block text-[13px] font-medium tabular-nums ${n.money ? 'text-ink' : 'text-stone-700'}`}>{n.text}</span>
                <span className="block text-[11px] text-stone-400">{n.label.toLowerCase()}</span>
              </span>
            </a>
          </li>
        ))}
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

/** The top 5 sources by revenue, or by visitors when nothing paid. The full table is in More detail. */
export function SourcesPanel({ data }: { data: HomeData }) {
  const cc = mainCurrency(data);
  const byRevenue = data.sources.some((s) => (s.revenue[cc] ?? 0) > 0);
  const rows = useMemo(() => {
    const list = [...data.sources].sort((a, b) => (byRevenue ? (b.revenue[cc] ?? 0) - (a.revenue[cc] ?? 0) : b.visitors - a.visitors));
    return list.slice(0, 5);
  }, [data.sources, byRevenue, cc]);
  const top = byRevenue ? Math.max(1, ...rows.map((r) => r.revenue[cc] ?? 0)) : Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <Panel id="sources-brief-title" title={byRevenue ? 'Where customers came from' : 'Where visitors came from'} right={<span className="text-xs text-stone-400">{byRevenue ? 'By revenue' : 'By visitors'}</span>}>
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
export function GrowPanel({ setup }: { setup: SetupState | null }) {
  const rows = growRows(setup);
  const [copied, setCopied] = useState<string | null>(null);
  if (!rows.length) return null;
  const shown = rows.slice(0, 4);
  return (
    <Panel
      id="grow-title"
      title="Grow"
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
