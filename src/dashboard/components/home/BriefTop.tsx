import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { navigate } from '../../App';
import { fmtNumber, fmtPct } from '../../lib/format';
import { InfoTip } from '../InfoTip';
import { NumberTicker } from '../ui';
import { fullMoney, hasMoney, mainCurrency, numbersSentence, revenueSplit, statusSentence } from './brief';
import { AreaSpark } from './Spark';
import { periodLabel } from '../shell/period';
import { BasisChip, basisNote, type RevenueBasis } from '../BasisChip';
import { Delta, money, MRR_MOVEMENT_NOTE, MRR_NOTE, NEW_CUSTOMERS_NOTE, REVENUE_NOTE, VISITOR_SUM_NOTE } from './shared';
import type { HomeData } from './types';

// ---------------------------------------------------------------------------------------------------------------------
// Count-up once a day

const DAY_KEY = 'fd-brief-counted-day';
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/**
 * True on the first Brief of the day in this browser: the vitals count up from zero then, and show their value at once
 * on every later load, so a screenshot or a slow scroll never catches a 0. The day is written after the first paint.
 */
export function useFirstLoadToday(): boolean {
  const [first] = useState(() => {
    try {
      return localStorage.getItem(DAY_KEY) !== today();
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(DAY_KEY, today());
    } catch {
      // Storage blocked: no count-up is the safe side.
    }
  }, []);
  return first;
}

// ---------------------------------------------------------------------------------------------------------------------
// Date line, headline and setup line

/** "last 30 days against the 30 days before", "Mar 3 to 9 against the 7 days before", or "all time". */
function periodWords(period: string, previous: string) {
  const label = periodLabel(period);
  const words = period === 'custom' ? label : `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
  return previous ? `${words} against ${previous}` : words;
}

/**
 * "Friday, December 4 · last 30 days against the 30 days before". Who is online sits in the top bar's Live pulse, so
 * the line does not repeat it.
 */
export function DateLine({ data, period, previous, right }: { data: HomeData; period: string; previous: string; right?: ReactNode }) {
  const day = useMemo(() => {
    try {
      return new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric', timeZone: data.tz });
    } catch {
      return new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' });
    }
  }, [data.tz]);
  return (
    <div className="flex items-center justify-between gap-x-4 gap-y-2">
      <p className="eyebrow min-w-0 flex-wrap gap-x-2 gap-y-0.5 font-normal">
        <span className="eyebrow-dot" aria-hidden="true" />
        <span className="font-medium text-stone-600">{day}</span>
        {/* The top bar shows the period on a phone; the line keeps the day. */}
        <span className="hidden sm:contents">
          <span className="text-stone-300" aria-hidden="true">
            ·
          </span>
          <span>{periodWords(period, previous)}</span>
        </span>
      </p>
      {right && <div className="-mr-2 flex shrink-0 items-center gap-0.5 sm:mr-0 sm:gap-1">{right}</div>}
    </div>
  );
}

/**
 * The answer first: what the products made or how many came, and what needs the owner. Built from measured totals, so it
 * reads the same as the tiles under it. `needs` is null while Pro's queue has not answered, and the status part waits.
 */
export function Headline({ data, previous, needs, caveat, reach }: { data: HomeData; previous: string; needs: { broken: number; waiting: number } | null; caveat?: string | null; reach?: string | null }) {
  // With reach (round 3, decision 3) the second sentence is reach, not which product brought the money.
  const numbers = numbersSentence(data, previous, reach);
  return (
    <>
      <h1 className="mt-3 max-w-[72rem] text-balance text-brief text-ink">
        {numbers}{' '}
        <span className={`title-mute transition-opacity duration-base ${needs ? '' : 'opacity-0'}`}>{needs ? statusSentence(needs.broken, needs.waiting) : 'Checking what needs you.'}</span>
      </h1>
      {caveat && <Caveat text={caveat} className="mt-2.5" />}
    </>
  );
}

/** Late data makes every total above it short: one muted line says so, before anyone quotes the headline. */
export function Caveat({ text, className = '' }: { text: string; className?: string }) {
  return (
    <p className={`flex min-h-9 items-center gap-2 text-[13px] text-stone-500 ${className}`}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" aria-hidden="true" />
      {text}
    </p>
  );
}

function ArrowRight() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

/** "7 setup steps left · your agent can do 5 · Continue", in place of the old setup card. */
export function SetupLine({ left, agent, onDismiss, className = 'mt-3' }: { left: number; agent: number; onDismiss: () => void; className?: string }) {
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <a
        href="/get-started"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          navigate('/get-started');
        }}
        className="group inline-flex min-h-9 min-w-0 items-center gap-x-2 whitespace-nowrap rounded-full py-1 pl-3 pr-3.5 text-[13px] text-stone-600 ring-1 ring-inset ring-stone-200/80 transition-colors duration-fast hover:bg-stone-50 hover:text-ink"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
        <span>
          <span className="font-medium text-ink">{left}</span> setup {left === 1 ? 'step' : 'steps'} left
        </span>
        {agent > 0 && (
          <>
            <span className="text-stone-300" aria-hidden="true">
              ·
            </span>
            <span className="text-violet-700"><span className="max-sm:hidden">your </span>agent can do {agent === left ? (left === 1 ? 'it' : 'all of them') : agent}</span>
          </>
        )}
        <span className="hidden text-stone-300 sm:inline" aria-hidden="true">
          ·
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-ink">
          <span className="max-sm:sr-only">Continue</span> <span className="transition-transform duration-fast group-hover:translate-x-0.5">{<ArrowRight />}</span>
        </span>
      </a>
      <button type="button" className="fd-hit grid h-7 w-7 place-items-center rounded-full text-stone-400 transition-colors duration-fast hover:bg-ink/[0.05] hover:text-ink" aria-label="Hide the setup line for 7 days" title="Hide for 7 days" onClick={onDismiss}>
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Vitals

interface Vital {
  key: string;
  label: string;
  value: number;
  prev: number | null;
  format: (n: number) => string;
  /** How the change reads: a percent (the default) or points for a rate. */
  points?: boolean;
  spark?: number[];
  tone: 'revenue' | 'visitors' | 'muted';
  /** The muted line under the change: "$9,512 before", or for MRR what moved it: "+$20 new, −$11 churned". */
  before?: string;
  /** What the revenue total adds up (net of refunds, App Store gross), as a chip beside the label; never `mixed`. */
  basis?: RevenueBasis | null;
  /** A total that adds net payments and App Store gross: the two parts, "$21,075 net · $4,216 App Store gross". */
  split?: string;
  info: string;
}

/** "+$20 new, +$10 expansion, −$11 churned": the three parts of the MRR change, or null when nothing moved. */
export function mrrMovementWords(m: NonNullable<HomeData['totals']['mrrMovement']>, cc: string): string | null {
  const n = m.new[cc] ?? 0;
  const x = m.expansion[cc] ?? 0;
  const c = m.churned[cc] ?? 0;
  if (!n && !x && !c) return null;
  const part = (v: number, sign: string, label: string) => `${sign}${money(Math.abs(v), cc, true)} ${label}`;
  return [part(n, '+', 'new'), x ? part(x, x < 0 ? '−' : '+', 'expansion') : null, part(c, c < 0 ? '+' : '−', 'churned')].filter(Boolean).join(', ');
}

const count = (n: number) => fmtNumber(Math.round(n));
const rate = (r: number) => fmtPct(r, r >= 0.1 ? 0 : 2);

/**
 * The four numbers: with money, Revenue, MRR (with subscriptions), New customers and Visitors, and Conversion when there
 * is no MRR. Without money, Visitors, the primary goals added up, a newsletter's or extension's main count, and
 * conversion to the goal.
 */
export function vitalsOf(data: HomeData, previousPhrase = 'before'): Vital[] {
  const c = data.totals.current;
  const p = data.totals.previous;
  const series = data.series;
  const visitors: Vital = {
    key: 'visitors',
    label: 'Visitors',
    value: c.visitors,
    prev: p.visitors,
    format: count,
    spark: series.map((b) => b.visitors),
    tone: 'visitors',
    before: p.visitors ? `${count(p.visitors)} ${previousPhrase}` : undefined,
    info: VISITOR_SUM_NOTE,
  };
  if (hasMoney(data)) {
    const cc = mainCurrency(data);
    const m = (n: number) => money(Math.round(n), cc);
    // One basis per number (Lena 9): a total of net payments and App Store gross shows its two parts, not a chip.
    const split = revenueSplit(data, cc);
    const out: Vital[] = [
      {
        key: 'revenue',
        label: 'Revenue',
        value: c.revenue[cc] ?? 0,
        prev: p.revenue[cc] ?? 0,
        format: m,
        spark: series.map((b) => b.revenue[cc] ?? 0),
        tone: 'revenue',
        before: p.revenue[cc] ? `${fullMoney(p.revenue[cc], cc)} ${previousPhrase}` : undefined,
        basis: data.totals.basis === 'mixed' ? null : data.totals.basis,
        split: split ? `${fullMoney(split.net, cc)} net · ${fullMoney(split.appStore, cc)} App Store gross` : undefined,
        info: `${REVENUE_NOTE} ${basisNote(data.sites.map((s) => s.basis))}`,
      },
    ];
    const mrr = data.totals.mrr;
    if (mrr && Object.keys(mrr).length) {
      const mc = data.currency ?? Object.entries(mrr).sort((a, b) => b[1] - a[1])[0]?.[0] ?? cc;
      const start = data.totals.mrrStart?.[mc] ?? 0;
      const moved = data.totals.mrrMovement ? mrrMovementWords(data.totals.mrrMovement, mc) : null;
      out.push({
        key: 'mrr',
        label: 'MRR',
        value: mrr[mc] ?? 0,
        prev: start,
        format: (n) => money(Math.round(n), mc),
        spark: (data.totals.mrrSeries ?? []).map((x) => x[mc] ?? 0),
        tone: 'revenue',
        before: moved ?? (start ? `${fullMoney(start, mc)} at the start` : undefined),
        info: moved ? `${MRR_NOTE} ${MRR_MOVEMENT_NOTE}` : MRR_NOTE,
      });
    }
    const hasCustomers = series.some((b) => typeof b.customers === 'number');
    out.push({
      key: 'customers',
      label: 'New customers',
      value: c.customers,
      prev: p.customers,
      format: count,
      spark: hasCustomers ? series.map((b) => b.customers ?? 0) : undefined,
      tone: 'muted',
      before: p.customers ? `${count(p.customers)} ${previousPhrase}` : undefined,
      info: NEW_CUSTOMERS_NOTE,
    });
    out.push(visitors);
    if (out.length < 4) {
      const cr = c.visitors ? c.customers / c.visitors : 0;
      const pr = p.visitors ? p.customers / p.visitors : 0;
      out.push({
        key: 'conversion',
        label: 'Conversion',
        value: cr,
        prev: p.visitors ? pr : null,
        format: rate,
        points: true,
        // In percent: the sparkline's scale starts at 1.
        spark: hasCustomers ? series.map((b) => (b.visitors ? ((b.customers ?? 0) / b.visitors) * 100 : 0)) : undefined,
        tone: 'muted',
        before: p.visitors ? `${rate(pr)} ${previousPhrase}` : undefined,
        info: 'New customers over visitors, all products added up. A product page splits web and app.',
      });
    }
    return out;
  }
  const out: Vital[] = [visitors];
  const withGoal = data.sites.filter((s) => s.goal);
  if (withGoal.length) {
    const labels = new Set(withGoal.map((s) => s.goal!.label));
    const g = withGoal.reduce((t, s) => t + s.goal!.count, 0);
    const gp = withGoal.reduce((t, s) => t + s.goal!.previous, 0);
    out.push({
      key: 'goal',
      label: labels.size === 1 ? [...labels][0] : 'Goal completions',
      value: g,
      prev: gp,
      format: count,
      tone: 'muted',
      before: gp ? `${count(gp)} ${previousPhrase}` : undefined,
      info: "Each product's primary goal in this period, added up. Settings, Goals, picks a product's primary goal.",
    });
  }
  const typed = data.sites.filter((s) => s.product);
  if (typed.length) {
    // The biggest product's main count: subscribers and weekly active do not add up across types.
    const top = typed
      .map((s) => ({ s, m: s.product!.metrics.find((x) => x.key === s.product!.headline)! }))
      .sort((a, b) => b.m.value - a.m.value)[0];
    out.push({
      key: 'product',
      label: typed.length === 1 ? top.m.label : `${top.m.label}, ${top.s.name}`,
      value: top.m.value,
      prev: top.m.previous,
      format: count,
      tone: 'muted',
      before: top.m.previous ? `${count(top.m.previous)} ${previousPhrase}` : undefined,
      info: `${top.s.name}'s main count. Its product page has the rest.`,
    });
  }
  if (withGoal.length) {
    const v = withGoal.reduce((t, s) => t + s.current.visitors, 0);
    const pv = withGoal.reduce((t, s) => t + s.previous.visitors, 0);
    const g = withGoal.reduce((t, s) => t + s.goal!.count, 0);
    const gp = withGoal.reduce((t, s) => t + s.goal!.previous, 0);
    out.push({
      key: 'goal-rate',
      label: 'Conversion',
      value: v ? g / v : 0,
      prev: pv ? gp / pv : null,
      format: rate,
      points: true,
      tone: 'muted',
      before: pv ? `${rate(gp / pv)} ${previousPhrase}` : undefined,
      info: 'Primary goal completions over the visitors of the products that have a primary goal.',
    });
  }
  return out.slice(0, 4);
}

const SWATCH = { revenue: 'bg-revenue', visitors: 'bg-visitors', muted: 'bg-stone-300' };
const SPARK = { revenue: 'text-revenue', visitors: 'text-visitors', muted: 'text-stone-400' };
/** The number in its data color, as on the site's product panels: money teal, visitors blue, the rest ink. */
const NUM = { revenue: 'stat-num-revenue', visitors: 'stat-num-visitors', muted: '' };
const COLS: Record<number, string> = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' };

/**
 * One vital. A wide tile (260 px and up, a container query in styles.css, .fd-vital) sets the sparkline beside the
 * number, so the row stays low enough for the reach row to fit on the first screen; a narrow one stacks it under.
 */
function VitalTile({ v, minBase, countUp, partial }: { v: Vital; minBase: number; countUp: boolean; partial: boolean }) {
  const spark = v.spark && v.spark.length > 1 && v.spark.some((x) => x) ? v.spark : null;
  return (
    <div className="fd-vital flex min-w-0 flex-col bg-paper px-4 pb-3 pt-3.5 sm:px-5 sm:pt-4">
      <div className="stat-label flex h-5 items-center gap-1.5">
        <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${SWATCH[v.tone]}`} aria-hidden="true" />
        <span className="truncate">{v.label}</span>
        {v.basis && <BasisChip basis={v.basis} />}
        <InfoTip label={`How ${v.label.toLowerCase()} is counted`} size={13}>
          {v.info}
        </InfoTip>
      </div>
      <div className="fd-vital-main mt-1.5">
        <div className={`fd-vital-num stat-num truncate text-[28px] leading-[34px] sm:text-[34px] sm:leading-[40px] ${NUM[v.tone]}`}>
          <NumberTicker value={v.value} format={v.format} countUp={countUp} />
        </div>
        <div className="fd-vital-delta mt-1 flex min-h-5 min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5" title={v.before}>
          {v.prev === null ? null : v.points ? (
            <Delta cur={v.value * 100} prev={v.prev * 100} minBase={Infinity} fmt={(n) => `${n.toFixed(2)} pts`} />
          ) : (
            <Delta cur={v.value} prev={v.prev} minBase={v.tone === 'revenue' ? 0 : minBase} fmt={v.format} />
          )}
          {v.before && <span className="fd-vital-before min-w-0 text-xs leading-4 text-stone-400">{v.before}</span>}
        </div>
        <div className="fd-vital-spark">
          {spark ? (
            <AreaSpark values={spark} height={30} dot partial={partial} className={SPARK[v.tone]} label={`${v.label} per bucket in this period${partial ? ', the last one so far' : ''}`} />
          ) : (
            <div className="h-[30px]" aria-hidden="true" />
          )}
        </div>
      </div>
      {v.split && (
        <p className="mt-1 text-xs leading-4 text-stone-500" title="Net: payments after refunds, from products that sell on the web. App Store gross: what customers paid in the App Store, before Apple's cut. Each product counts in one part, so the parts match the Products list.">
          {v.split}
        </p>
      )}
    </div>
  );
}

/** The vitals in one hairline panel: four across on a wide screen, two by two on a phone. */
export function Vitals({ data, countUp }: { data: HomeData; countUp: boolean }) {
  const list = vitalsOf(data, 'before');
  return (
    <section aria-label="Vitals" className={`grid grid-cols-2 gap-px overflow-hidden rounded-card border border-stone-200/80 bg-stone-200/80 ${COLS[list.length] ?? 'lg:grid-cols-4'}`}>
      {list.map((v) => (
        <VitalTile key={v.key} v={v} minBase={data.minBase} countUp={countUp} partial={!!data.partial && v.key !== 'mrr'} />
      ))}
      {/* An odd count on a phone: an empty cell keeps the hairline grid closed. */}
      {list.length % 2 === 1 && <div className="bg-paper lg:hidden" aria-hidden="true" />}
    </section>
  );
}
