import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** The id of the spot right under every page header. The "Skip to content" link (App.tsx) moves focus there. */
export const CONTENT_ID = 'fd-content';

/**
 * A page header that stays at the top while the page scrolls. Its backing spans the whole window and is opaque (the
 * page colour), so nothing that scrolls under it shows through; a hairline under it appears once the page has scrolled,
 * so at rest it looks like part of the page. `frame` lines the header's contents up with the page below: pass the page
 * column's content width and its side padding (`pad`, the page's own). Without it the contents span the window.
 * `from="sm"` keeps it in the flow on phones, where a wrapped header would take too much of the screen.
 *
 * `sub` is a second row under the header (a site's section row). On a screen 800 px tall or more it stays pinned
 * under the header; on a shorter one (a 1280x720 laptop) it scrolls away and only the header stays, so the pinned part
 * takes 60 px instead of 113 (styles.css, `.fd-subbar`).
 */
export function StickyBar({
  children,
  sub,
  className = '',
  from = 'sm',
  frame,
  pad = 'px-3 sm:px-6',
}: {
  children: ReactNode;
  sub?: ReactNode;
  className?: string;
  from?: 'all' | 'sm';
  frame?: string;
  pad?: string;
}) {
  const [stuck, setStuck] = useState(false);
  const [height, setHeight] = useState(0);
  const raf = useRef(0);
  const head = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = () => {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => setStuck(window.scrollY > 4));
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      cancelAnimationFrame(raf.current);
      window.removeEventListener('scroll', on);
    };
  }, []);
  // The second row pins right under the header, whose height changes when its row wraps.
  useEffect(() => {
    const el = head.current;
    if (!sub || !el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!sub]);
  const sticky = from === 'sm' ? 'sm:sticky' : 'sticky';
  const sides = frame ? pad : 'px-4 sm:px-6 lg:px-8';
  const backing = from === 'sm' ? 'sm:block' : 'block';
  return (
    <>
      <header ref={head} data-stuck={stuck || undefined} data-split={sub ? '' : undefined} className={`group/bar relative top-0 z-40 -mt-3 mx-[calc(50%-50vw)] py-3 ${sides} ${sticky} ${className}`}>
        <div
          aria-hidden="true"
          className={`fd-bar-backing pointer-events-none absolute inset-0 hidden border-b border-transparent bg-paper transition-[border-color,box-shadow] duration-base group-data-[stuck]/bar:border-stone-200/80 group-data-[stuck]/bar:shadow-[0_1px_8px_rgb(20_20_19/0.04)] ${backing}`}
        />
        <div className={`relative ${frame ? `mx-auto ${frame}` : ''}`}>{children}</div>
      </header>
      {sub && (
        <div data-stuck={stuck || undefined} className={`fd-subbar relative z-30 mx-[calc(50%-50vw)] pb-3 ${sides}`} style={height ? ({ '--fd-bar-h': `${height}px` } as CSSProperties) : undefined}>
          <div aria-hidden="true" className={`fd-subbar-backing pointer-events-none absolute inset-0 hidden border-b border-transparent bg-paper transition-[border-color,box-shadow] duration-base ${backing}`} />
          <div className={`relative ${frame ? `mx-auto ${frame}` : ''}`}>{sub}</div>
        </div>
      )}
      <div id={CONTENT_ID} tabIndex={-1} className="scroll-mt-40 outline-none" />
    </>
  );
}
