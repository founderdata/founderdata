import { NO_COMPARISON } from '../../lib/format';

/**
 * The change against the period before, as a small arrow and percent. `change` is a fraction (0.32 is +32 %); null
 * shows nothing, Infinity shows "new". Green means good: pass `invert` where lower is better (bounce rate, refunds,
 * churn). A change for the worse is neutral ink with its arrow, never red: red means broken (docs/DESIGN.md, "Color
 * roles"). Pass `warn` when the fall crosses a rule the owner set, and it turns amber. Changes under `flat` (default
 * 0.5 %) read as no change: a muted "0%" with no chip behind it.
 */
export function ChangeBadge({
  change,
  invert = false,
  flat = 0.005,
  size = 'sm',
  className = '',
  title,
  warn = false,
}: {
  change: number | null | undefined;
  invert?: boolean;
  flat?: number;
  size?: 'xs' | 'sm';
  className?: string;
  title?: string;
  /** The change crosses an alert rule: amber instead of neutral. */
  warn?: boolean;
}) {
  if (change === null || change === undefined || Number.isNaN(change)) return null;
  const text = size === 'xs' ? 'text-[11px] h-[18px] px-1.5' : 'text-xs h-5 px-2';
  const base = `inline-flex shrink-0 items-center gap-0.5 rounded-full font-medium tabular-nums ${text} ${className}`;
  if (!Number.isFinite(change)) return <span className={`${base} bg-brand-soft text-brand-text`} title={title ?? 'Nothing in the period before'}>new</span>;
  const up = change > 0;
  const isFlat = Math.abs(change) < flat;
  const good = invert ? !up : up;
  const pct = `${Math.round(Math.abs(change) * 100).toLocaleString('en')}%`;
  const word = isFlat ? 'No change' : `${up ? 'Up' : 'Down'} ${pct}`;
  if (isFlat) {
    // Nothing moved: a quiet figure, not a chip, so a row of flat tiles stays calm.
    return (
      <span className={`inline-flex shrink-0 items-center font-medium tabular-nums text-stone-400 ${size === 'xs' ? 'h-[18px] text-[11px]' : 'h-5 text-xs'} ${className}`} title={title ?? `${word} against the period before`}>
        <span className="sr-only">{word}</span>
        <span aria-hidden="true">0%</span>
      </span>
    );
  }
  const tone = changeTone(good, warn);
  return (
    <span className={`${base} ${tone}`} title={title ?? `${word} against the period before`}>
      <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true" className={up ? '' : 'rotate-180'}>
        <path d="M6 9.5V2.5M2.75 5.75 6 2.5l3.25 3.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="sr-only">{word}</span>
      <span aria-hidden="true">{pct}</span>
    </span>
  );
}

/**
 * Stands in for a change that cannot be computed because the period before had no data: a muted dash with a title
 * (StatTile shows it for `change={null}`). In a table cell render nothing instead, and keep the words for a screen
 * reader (`<span className="sr-only">`), as site/primitives' Delta does by default.
 */
export function NoComparison({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex h-5 shrink-0 items-center text-xs text-stone-300 ${className}`} title={NO_COMPARISON}>
      <span className="sr-only">{NO_COMPARISON}</span>
      <span aria-hidden="true">–</span>
    </span>
  );
}

/** The chip colors of a change: green for better, amber past a rule, neutral ink for any other fall. Never red. */
export function changeTone(good: boolean, warn = false): string {
  if (good) return 'bg-emerald-50 text-emerald-700';
  return warn ? 'bg-amber-50 text-amber-800' : 'bg-ink/[0.055] text-stone-600';
}
