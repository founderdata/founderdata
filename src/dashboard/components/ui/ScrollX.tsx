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

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * A box that scrolls sideways and shows it. When its content is wider than the box, the edge that hides content fades
 * out, the box takes keyboard focus (arrow keys scroll it), and screen readers hear it as a region named `label`.
 * `sticky` pins the first column of a `.fd-table` inside it while it scrolls; the fade then shows on the right only.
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
  /** False for a strip of controls (tabs) that take focus themselves: it keeps the fade and skips the extra tab stop. */
  focusable?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<ScrollEdges>({ over: false, left: false, right: false });

  // Measure after every render (content may have changed width) and on resize and scroll.
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = scrollEdges(el.scrollLeft, el.clientWidth, el.scrollWidth);
    setEdges((p) => (p.over === next.over && p.left === next.left && p.right === next.right ? p : next));
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = scrollEdges(el.scrollLeft, el.clientWidth, el.scrollWidth);
      setEdges((p) => (p.over === next.over && p.left === next.left && p.right === next.right ? p : next));
    };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    for (const c of Array.from(el.children)) ro?.observe(c);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      ro?.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`fd-scroll overflow-x-auto ${className}`}
      style={style}
      data-over={edges.over || undefined}
      data-fade-left={(edges.left && !sticky) || undefined}
      data-fade-right={edges.right || undefined}
      data-sticky={sticky || undefined}
      data-scrolled={edges.left || undefined}
      tabIndex={edges.over && focusable ? 0 : undefined}
      role={edges.over && focusable ? 'region' : undefined}
      aria-label={edges.over && focusable ? `${label}, scrolls sideways` : undefined}
    >
      {children}
    </div>
  );
}
