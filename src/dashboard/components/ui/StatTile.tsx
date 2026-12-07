import { Children, createContext, useContext, useId, type ReactNode } from 'react';
import { ChangeBadge, NoComparison } from './ChangeBadge';
import { NumberTicker } from './NumberTicker';
import { Skeleton } from './Skeleton';
import { Sparkline, type SeriesTone } from './Sparkline';

/** True inside a StatStrip: the tile then pads for the strip and stretches to its row's height. */
const InStrip = createContext(false);

const TONE_VAR: Record<SeriesTone, string> = { visitors: '--visitors', revenue: '--revenue', brand: '--brand-text', muted: '--stone-400' };

/**
 * One headline number: a label, the value (counting to each new value), a meta line under it and an optional
 * sparkline. It has no border of its own: use it in a `StatStrip`, or inside a card.
 *
 * - The value and its `unit` share one baseline row with a gap, and so do the change badge, `sub` and `footer`, so
 *   nothing ever touches.
 * - `value` null shows a muted dash ("not measured"), never a 0. `display` replaces the ticking number with your own
 *   node (a word, a "3 of 5"), keeping the layout.
 * - `change` is a fraction against the period before. `undefined` means there is no comparison here and shows
 *   nothing. `null` means there is one but the period before had no data: a muted dash with a title.
 * - `sub` is one short muted line next to the change; `footer` is the same slot for a node of your own (a link, a chip).
 * - `spark` sits at the bottom of the tile, so tiles of one strip line their lines up even when only some have one.
 * - While `loading` with no value yet, skeletons hold the same height.
 */
export function StatTile({
  label,
  value,
  format,
  change,
  invertChange,
  spark,
  tone,
  loading = false,
  info,
  footer,
  onClick,
  active = false,
  className = '',
  sub,
  unit,
  display,
  sparkHeight = 28,
  countUp = true,
  onValue,
  valueLabel,
}: {
  label: ReactNode;
  value: number | null | undefined;
  format?: (n: number) => string;
  change?: number | null;
  /** Lower is better (bounce rate, churn): a fall shows green. */
  invertChange?: boolean;
  spark?: (number | null)[];
  /** The series color: a swatch before the label and the sparkline's color. */
  tone?: SeriesTone;
  loading?: boolean;
  /** An InfoTip or a chip after the label. */
  info?: ReactNode;
  footer?: ReactNode;
  /** Makes the tile a button, for tiles that pick the chart's series. */
  onClick?: () => void;
  active?: boolean;
  /** Count the value up from zero once, when the tile first scrolls into view (on by default). */
  countUp?: boolean;
  className?: string;
  /** One short muted line after the change: "against 599 before", "2 customers". */
  sub?: ReactNode;
  /** A muted unit after the value, on its baseline: "clicks", "/ day". */
  unit?: ReactNode;
  /** Shown in place of the ticking number when the value is not a plain number. */
  display?: ReactNode;
  sparkHeight?: number;
  /** Makes the number itself a button: the evidence drawer opens from it, not only from the (i). */
  onValue?: () => void;
  /** The number button's accessible name: "Revenue, how it moved and how it is counted". */
  valueLabel?: string;
}) {
  const inStrip = useContext(InStrip);
  const labelId = useId();
  const swatch = tone === 'visitors' ? 'bg-visitors' : tone === 'revenue' ? 'bg-revenue' : tone === 'brand' ? 'bg-brand' : null;
  const none = value === null || value === undefined;
  // The number in its data color, as on the site's product panels: money teal, visitors blue, any other number ink.
  const numColor = tone === 'revenue' ? 'stat-num-revenue' : tone === 'visitors' ? 'stat-num-visitors' : 'text-ink';
  const body = (
    <>
      {/* The label never gives way to its chip: on a narrow tile the chip wraps under it instead ("Revenue" at 390 px). */}
      <div className="stat-label flex min-h-5 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        {swatch && <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${swatch}`} aria-hidden="true" />}
        <span className="min-w-0 max-w-full truncate" id={labelId}>
          {label}
        </span>
        {info && <span className="relative z-[1] inline-flex">{info}</span>}
      </div>
      {loading && none && display === undefined ? (
        // The loaded rows' own boxes (a 36 px number line, a 20 px meta line), so nothing moves when the value lands.
        <>
          <div className="mt-1 flex h-9 items-center">
            <Skeleton className="h-7 w-24" />
          </div>
          <div className="mt-1 flex min-h-5 items-center">
            <Skeleton className="h-3.5 w-12" />
          </div>
        </>
      ) : (
        <>
          <div className={`mt-1 flex min-w-0 items-baseline gap-2 transition-opacity duration-base ${loading ? 'opacity-60' : ''}`}>
            {onValue && !none ? (
              // Above the tile's own button (the chart pick), so the number opens its evidence and the rest of the tile picks.
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onValue();
                }}
                aria-haspopup="dialog"
                aria-label={valueLabel}
                title="What moved it and how it is counted"
                className={`relative z-[1] -mx-1 min-w-0 truncate rounded-md px-1 text-left text-stat ${numColor} decoration-stone-300 decoration-dotted underline-offset-[6px] transition-colors duration-fast hover:underline`}
              >
                {display !== undefined ? display : <NumberTicker value={value} format={format} countUp={countUp} />}
              </button>
            ) : (
              <span className={`min-w-0 truncate text-stat ${numColor}`}>
                {display !== undefined ? display : none ? <span className="text-stone-300" title="Not measured">–</span> : <NumberTicker value={value} format={format} countUp={countUp} />}
              </span>
            )}
            {unit && <span className="shrink-0 text-[13px] text-stone-400">{unit}</span>}
          </div>
          <div className="mt-1 flex min-h-5 min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {change === null && !sub && !footer ? none ? null : <NoComparison /> : <ChangeBadge change={change} invert={invertChange} />}
            {sub && <span className="min-w-0 text-xs text-stone-400">{sub}</span>}
            {footer}
          </div>
        </>
      )}
      {spark && (
        <div className="mt-auto pt-3">
          <Sparkline values={spark} tone={tone ?? 'muted'} height={sparkHeight} />
        </div>
      )}
    </>
  );
  const cls = `flex h-full min-w-0 flex-col text-left ${inStrip ? 'px-5 py-4' : 'px-4 py-3.5'} ${className}`;
  if (!onClick) return <div className={cls}>{body}</div>;
  const mark = active ? `inset 0 -2px 0 rgb(var(${TONE_VAR[tone ?? 'muted']}))` : undefined;
  // The tile is a box with a button laid over it, not a button around it, so its info (i) is a button of its own and
  // never nested inside another one.
  return (
    <div style={mark ? { boxShadow: mark } : undefined} className={`${cls} relative w-full transition-colors duration-fast hover:bg-stone-50 ${inStrip ? '' : 'rounded-inset'} ${active ? 'bg-stone-50' : ''}`}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        aria-labelledby={labelId}
        className={`absolute inset-0 focus-visible:-outline-offset-2 ${inStrip ? '' : 'rounded-inset'}`}
      />
      {body}
    </div>
  );
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * The strip's grid from lg up. A short last row shares the full width evenly, so the strip never ends in an empty-looking
 * cell: 7 tiles in 4 columns lay out on 12 grid columns, the first row 3 each, the last 3 tiles 4 each. `tail` is the
 * number of tiles in that short row (0 when every row is full).
 */
export function stripGrid(n: number, cols: number): { grid: number; span: number; tail: number; tailSpan: number } {
  const tail = n % cols;
  if (!tail) return { grid: cols, span: 1, tail: 0, tailSpan: 1 };
  const grid = (cols * tail) / gcd(cols, tail);
  return { grid, span: grid / cols, tail, tailSpan: grid / tail };
}

/**
 * Stat tiles in one hairline panel (read-only numbers), one row from lg up with a hairline between tiles, two columns on phones and tablets (an odd
 * last tile spans both), every tile as tall as the tallest. A short last row shares the width evenly (stripGrid).
 * Children are `StatTile`s, direct children.
 *
 * `columns` sets the tiles per row from lg up (default: all of them up to 6, else half, rounded up). `flat` drops the
 * card, for a strip inside a card that goes on below it (a chart); the strip then keeps a hairline under itself.
 * `label` names the group for screen readers.
 */
export function StatStrip({ children, columns, flat = false, label, className = '' }: { children: ReactNode; columns?: number; flat?: boolean; label?: string; className?: string }) {
  const items = Children.toArray(children);
  const n = items.length;
  const cols = columns ?? (n <= 6 ? Math.max(1, n) : Math.ceil(n / 2));
  const g = stripGrid(n, cols);
  return (
    <div className={`overflow-hidden ${flat ? '' : 'panel'} ${className}`}>
      <div
        role={label ? 'group' : undefined}
        aria-label={label}
        data-flat={flat || undefined}
        data-tail={g.tail || undefined}
        className="stat-strip"
        style={{ ['--grid' as string]: g.grid, ['--span' as string]: g.span, ['--tail-span' as string]: g.tailSpan }}
      >
        <InStrip.Provider value>{items}</InStrip.Provider>
      </div>
    </div>
  );
}
