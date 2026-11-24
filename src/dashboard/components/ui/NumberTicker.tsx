import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DUR, prefersReducedMotion } from './motion';

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/**
 * The count from zero rushes to the value: an exponential ease is at 88 % of it after a third of the time, so an
 * in-between amount of money is never on screen long enough to be read as the real one.
 */
const easeIntro = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const INTRO_MS = 520;
/** A page's count-ups run only for numbers that first appear this soon after the page's first number did. */
const INTRO_WINDOW_MS = 2500;

/**
 * One count from zero per page visit. A visit starts when the first counting number mounts on a new path; it ends
 * for count-ups once that window has passed or the address's query changes on the same path (a period, a filter, a
 * tab). So a refetch, a period change, a remount after a filter or a return to the tab shows the value (or ticks to
 * it) and never counts from zero again. Leaving and coming back to a page is a new visit.
 */
let visit: { path: string; search: string; at: number | null; closed: boolean } = { path: '', search: '', at: null, closed: false };
// Every in-app navigation (navigate() and Back both send popstate) to another path starts a new visit, even when the
// page component stays mounted (a site's sections share one), so coming back to the Overview counts up again.
if (typeof window !== 'undefined')
  window.addEventListener('popstate', () => {
    const { pathname, search } = window.location;
    if (pathname !== visit.path) visit = { path: pathname, search, at: null, closed: false };
  });
export function introAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  const { pathname, search } = window.location;
  const now = performance.now();
  if (pathname !== visit.path) visit = { path: pathname, search, at: null, closed: false };
  else if (search !== visit.search) visit = { ...visit, search, closed: true };
  visit.at ??= now;
  return !visit.closed && now - visit.at < INTRO_WINDOW_MS;
}

/**
 * A number that counts from its last value to the new one in 320 ms. Its width is the wider of the old and new text
 * from the start, so nothing beside it moves. `format` turns the number into text (money, percent, compact); pass a
 * stable function or a module-level one.
 *
 * `countUp` counts from zero once per page visit (introAllowed), the first time the number scrolls into view (520 ms,
 * an exponential ease). Without it, and with reduced motion or in a background tab, the first paint shows the value as
 * it is. Screen readers hear only the final value.
 */
export function NumberTicker({
  value,
  format = (n) => Math.round(n).toLocaleString('en'),
  className = '',
  align = 'start',
  countUp = false,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
  align?: 'start' | 'end';
  countUp?: boolean;
}) {
  const shown = useRef<HTMLSpanElement>(null);
  // The pair being shown: set during render when the value changes, so both widths hold until the next change.
  const [pair, setPair] = useState(() =>
    countUp && value !== 0 && introAllowed() ? { from: 0, to: value, first: false, intro: true } : { from: value, to: value, first: true, intro: false },
  );
  if (pair.to !== value) setPair({ from: pair.to, to: value, first: false, intro: false });
  const fmt = useRef(format);
  fmt.current = format;

  // Before the first paint: with reduced motion or a hidden tab, the intro is skipped and the value shows at once.
  useLayoutEffect(() => {
    const el = shown.current;
    if (el && pair.intro && (prefersReducedMotion() || document.hidden)) el.textContent = fmt.current(pair.to);
    // Only the first pair can be an intro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = shown.current;
    if (!el) return;
    const { from, to, first, intro } = pair;
    if (first || from === to || prefersReducedMotion() || document.hidden) {
      el.textContent = fmt.current(to);
      return;
    }
    let raf = 0;
    const run = () => {
      const t0 = performance.now();
      const ms = intro ? INTRO_MS : DUR.slower;
      const step = (now: number) => {
        // A frame's timestamp can be a little older than t0: clamp, or the first frame shows a negative or overshot value.
        const t = Math.min(1, Math.max(0, (now - t0) / ms));
        el.textContent = fmt.current(from + (to - from) * (intro ? easeIntro : easeOut)(t));
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    let io: IntersectionObserver | undefined;
    if (intro && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io?.disconnect();
        run();
      });
      io.observe(el);
    } else run();
    // No final write here: the next pair's run starts from this pair's end anyway, and in development React runs this
    // effect twice on mount, where a write would flash the final value for a frame before the count from zero.
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [pair]);

  // Three texts in one grid cell: the old and new values hold the width, the visible one is drawn over them.
  return (
    <span className={`inline-grid tabular-nums ${className}`} style={{ justifyItems: align }}>
      <span aria-hidden="true" className="invisible [grid-area:1/1]">{format(pair.from)}</span>
      <span aria-hidden="true" className="invisible [grid-area:1/1]">{format(pair.to)}</span>
      <span ref={shown} className="[grid-area:1/1]" aria-hidden="true">
        {format(pair.first ? pair.to : pair.from)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
