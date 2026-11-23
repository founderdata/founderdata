import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** Where a sideways scroller stands: wider than its box, and whether content hides past the left or right edge. */
export interface ScrollEdges {
  over: boolean;
  left: boolean;
  right: boolean;
}

/** The edges of a scroller from its three widths. One pixel of slack absorbs subpixel rounding. */
export function scrollEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): ScrollEdges {
  const over = scrollWidth > clientWidth + 1;
  return { over, left: over && scrollLeft > 1, right: over && scrollLeft + clientWidth < scrollWidth - 1 };
}

/**
 * A pinned first column may take at most this share of the scroller. Wider, it would cover the columns that scroll
 * under it (on a phone the answer column could never be read), so the column scrolls with the rest instead.
 */
export const STICKY_MAX_SHARE = 0.45;

/** Whether a first column of `firstWidth` px may stay pinned in a scroller `clientWidth` px wide. */
export function canPin(firstWidth: number, clientWidth: number): boolean {
  return clientWidth > 0 && firstWidth <= clientWidth * STICKY_MAX_SHARE;
}

/** The scroller's edges, plus whether its table's first column is narrow enough to pin. */
function measure(el: HTMLElement, sticky: boolean): ScrollEdges & { pin: boolean } {
  const edges = scrollEdges(el.scrollLeft, el.clientWidth, el.scrollWidth);
  const first = sticky ? el.querySelector<HTMLElement>('.fd-table > * > tr > :first-child') : null;
  return { ...edges, pin: !!first && canPin(first.offsetWidth, el.clientWidth) };
}
const same = (a: ScrollEdges & { pin: boolean }, b: ScrollEdges & { pin: boolean }) => a.over === b.over && a.left === b.left && a.right === b.right && a.pin === b.pin;

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * A box that scrolls sideways and shows it. When its content is wider than the box, the edge that hides content fades
 * out, the box takes keyboard focus (arrow keys scroll it), and screen readers hear it as a region named `label`.
 * `sticky` pins the first column of a `.fd-table` inside it while it scrolls, as long as that column takes at most 45%
 * of the box (STICKY_MAX_SHARE); the fade then shows on the right only. A wider first column scrolls with the rest, so
 * every column can be scrolled fully into view.
 * When everything fits it is a plain block: no fade, no tab stop.
 */
export function ScrollX({
  children,
  label = 'Table',
  sticky = false,
  focusable = true,
  className = '',
  style,
}: {
  children: ReactNode;
  label?: string;
  sticky?: boolean;
  /**
   * False for a strip of controls (tabs) that take focus themselves: it keeps the fade, skips the extra tab stop, hides
   * the scrollbar and shows an arrow on each side that hides controls. `className` and `style` go on its outer box.
   */
  focusable?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ over: false, left: false, right: false, pin: sticky });

  // Measure after every render (content may have changed width) and on resize and scroll.
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = measure(el, sticky);
    setEdges((p) => (same(p, next) ? p : next));
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = measure(el, sticky);
      setEdges((p) => (same(p, next) ? p : next));
    };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    for (const c of Array.from(el.children)) ro?.observe(c);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      ro?.disconnect();
      el.removeEventListener('scroll', update);
    };
    // sticky is fixed for a scroller's life; the effect only wires listeners.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pinned = sticky && edges.pin;
  // A strip of controls hides its scrollbar, so a small arrow on each hidden side says "more this way" and scrolls
  // there on a click or tap. The controls themselves stay reachable by Tab (a focused tab scrolls into view), so the
  // arrows skip the tab order; screen readers still find them by name. The strip's fade is wider than a table's and
  // fully clear under the arrow, so the last tab fades out beside it instead of showing half a word behind it.
  // A strip scrolls, so it clips: 6 px of padding above and below (taken back by a negative margin) leave room for
  // the 40 px hit area of a 28 px tab or segment.
  const strip = !focusable;
  const nudge = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.6), behavior: 'smooth' });
  };

  const scroller = (
    <div
      ref={ref}
      className={`fd-scroll overflow-x-auto ${strip ? '-my-1.5 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : className}`}
      style={strip ? undefined : style}
      data-over={edges.over || undefined}
      data-fade-left={(edges.left && !pinned) || undefined}
      data-fade-right={edges.right || undefined}
      data-sticky={pinned || undefined}
      data-strip={strip || undefined}
      data-scrolled={edges.left || undefined}
      tabIndex={edges.over && focusable ? 0 : undefined}
      role={edges.over && focusable ? 'region' : undefined}
      aria-label={edges.over && focusable ? `${label}, scrolls sideways` : undefined}
    >
      {children}
    </div>
  );
  if (!strip) return scroller;
  return (
    <div className={`relative ${className}`} style={style}>
      {scroller}
      {edges.left && <StripArrow side="left" onClick={() => nudge(-1)} />}
      {edges.right && <StripArrow side="right" onClick={() => nudge(1)} />}
    </div>
  );
}

function StripArrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={side === 'left' ? 'Scroll tabs left' : 'Scroll tabs right'}
      title={side === 'left' ? 'Scroll tabs left' : 'Scroll tabs right'}
      onClick={onClick}
      className={`fd-strip-arrow absolute top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-stone-200/80 bg-white text-stone-500 shadow-card transition-colors duration-fast hover:text-ink before:absolute before:-inset-2 before:content-[''] ${side === 'left' ? 'left-0' : 'right-0'}`}
    >
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={side === 'left' ? 'rotate-180' : ''}>
        <path d="m9 6 6 6-6 6" />
      </svg>
    </button>
  );
}
