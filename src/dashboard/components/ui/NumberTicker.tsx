import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DUR, prefersReducedMotion } from './motion';

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/** The first count from zero takes longer than a change, so the eye sees it land. */
const INTRO_MS = 640;

/**
 * A number that counts from its last value to the new one in 320 ms. Its width is the wider of the old and new text
 * from the start, so nothing beside it moves. `format` turns the number into text (money, percent, compact); pass a
 * stable function or a module-level one.
 *
 * `countUp` counts from zero once, the first time the number scrolls into view (640 ms). Without it, and with
 * reduced motion or in a background tab, the first paint shows the value as it is. Screen readers hear only the final
 * value.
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
  const [pair, setPair] = useState(() => (countUp && value !== 0 ? { from: 0, to: value, first: false, intro: true } : { from: value, to: value, first: true, intro: false }));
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
        const t = Math.min(1, (now - t0) / ms);
        el.textContent = fmt.current(from + (to - from) * easeOut(t));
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
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = fmt.current(to);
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
