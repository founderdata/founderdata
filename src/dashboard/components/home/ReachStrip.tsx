import type { MouseEvent } from 'react';
import { navigate } from '../../App';
import { withPeriod } from '../shell/period';

/**
 * One number of the Brief's reach row (round 3, decision 3): Google clicks, average position, AI answers that name you,
 * sites linking to you, links the agent won, App Store keywords in the top 10. FounderData Pro's `briefReach` slot
 * builds these from GET /api/home/growth and draws them with ReachStrip, so the row's layout lives in one place.
 */
export interface ReachCell {
  id: string;
  /** "Google clicks", sentence case, short: the strip gives each cell about 150 px at 1100. */
  label: string;
  /** "835", "8.8", "9 of 19". */
  value: string;
  /** The change with its basis: "+21% on the 30 days before", "+9 in 28 days". null: nothing to compare with. */
  change: string | null;
  /** good: green with an up arrow; bad: neutral with a down arrow (red is for broken); flat: muted, no arrow. */
  tone: 'good' | 'bad' | 'flat';
  /** The page the number comes from, without the period (the strip adds it). */
  href: string | null;
}

const TONE: Record<ReachCell['tone'], string> = { good: 'text-emerald-700', bad: 'text-stone-600', flat: 'text-stone-400' };

/**
 * The grid for n cells, so no row ends with one tile alone. Phones: two across, an odd last tile spans the row. From
 * sm up to lg (a narrow column): up to three across; four as two by two; five as three over two on a six-column grid;
 * six as three by two. From lg up: one row, every cell the same width. Exported for tests.
 */
export function reachGrid(n: number): { list: string; cell: (i: number) => string } {
  const phoneOdd = (i: number) => (n % 2 === 1 && i === n - 1 ? 'max-sm:col-span-2' : '');
  const lgRow = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' }[Math.min(n, 6)] ?? 'lg:grid-cols-6';
  if (n === 5)
    return {
      list: `grid-cols-2 sm:grid-cols-6 ${lgRow}`,
      cell: (i) => `${phoneOdd(i)} ${i < 3 ? 'sm:col-span-2' : 'sm:col-span-3'} lg:col-span-1`,
    };
  const mid = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2' }[n] ?? 'sm:grid-cols-3';
  return { list: `grid-cols-2 ${mid} ${lgRow}`, cell: (i) => `${phoneOdd(i)} sm:col-span-1` };
}

function Arrow({ down }: { down: boolean }) {
  return (
    <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 max-sm:mt-[3.5px] ${down ? 'rotate-180' : ''}`}>
      <path d="M5 8.5v-7M2 4.5l3-3 3 3" />
    </svg>
  );
}

/**
 * The reach row under the four vitals: the same hairline grid as the vitals, one size down, each cell a link to the
 * page its number comes from. Nothing when there are no cells.
 */
export function ReachStrip({ cells, label = 'Reach' }: { cells: ReachCell[]; label?: string }) {
  if (!cells.length) return null;
  const grid = reachGrid(cells.length);
  const open = (href: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(withPeriod(href));
  };
  return (
    <section aria-label={label} className="overflow-hidden rounded-card border border-stone-200/80 bg-stone-200/80">
      <ul className={`grid gap-px ${grid.list}`}>
        {cells.map((c, i) => {
          const body = (
            <>
              <span className="block text-[13px] leading-[18px] text-stone-500 sm:truncate" title={c.label}>
                {c.label}
              </span>
              <span className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-2.5">
                <span className="truncate text-[22px] font-[500] leading-7 tracking-[-0.035em] tabular-nums text-ink">{c.value}</span>
                {c.change && (
                  <span className={`flex min-w-0 items-start gap-1 text-[12px] leading-4 tabular-nums sm:items-center ${TONE[c.tone]}`}>
                    {c.tone !== 'flat' && <Arrow down={c.tone === 'bad'} />}
                    <span className="sm:truncate" title={c.change}>
                      {c.change}
                    </span>
                  </span>
                )}
              </span>
            </>
          );
          return (
            <li key={c.id} className={`min-w-0 bg-paper ${grid.cell(i)}`}>
              {c.href ? (
                <a
                  href={withPeriod(c.href)}
                  onClick={open(c.href)}
                  className="block h-full px-4 py-2.5 outline-none transition-colors duration-fast hover:bg-ink/[0.03] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus motion-reduce:transition-none sm:px-5"
                >
                  {body}
                </a>
              ) : (
                <div className="h-full px-4 py-2.5 sm:px-5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
