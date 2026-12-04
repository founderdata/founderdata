import type React from 'react';
import type { ReactNode } from 'react';
import { navigate } from '../../App';

/**
 * A Brief card's header as one link to the card's full page (round 2, decision 2): the title, its count, a muted note
 * and a chevron are one target with one hover state, so the whole top of the card opens the page, not a small "See all".
 * Rows inside the card open their own item and buttons stay separate targets: they are siblings of this link, never
 * inside it.
 *
 * Core's Brief cards use it, and FounderData Pro's Brief slots can too:
 *
 *   import { CardHeaderLink } from '<core>/src/dashboard/components/home/CardHeaderLink';
 *   <CardHeaderLink id="needs-title" title="Needs you" count={6} href={withPeriod('/needs-you')} />
 *
 * - `href`: where the header goes. In-app paths open in place (the period is the caller's to add, with withPeriod);
 *   a modified click keeps the browser's own behavior. Without `href` and `onOpen` the header is a plain heading.
 * - `onOpen`: an in-page action instead of a page (scroll to a list, expand it). The header then is a button.
 * - `count` and `tone`: the count badge; red only when the count holds something broken.
 * - `meta`: a short muted note on the right, before the chevron ("Most money at stake first").
 * - `tip`: an info button beside the link (outside it, so a button never sits inside a link).
 * - `label`: the link's accessible name when the visible words do not say where it goes.
 */
export interface CardHeaderLinkProps {
  id: string;
  title: ReactNode;
  href?: string | null;
  onOpen?: () => void;
  count?: number;
  tone?: 'ink' | 'red';
  meta?: ReactNode;
  tip?: ReactNode;
  label?: string;
  /** Extra classes on the row. */
  className?: string;
}

export function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  );
}

const TARGET =
  'group/head flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[14px] px-3 text-left outline-none transition-colors duration-fast hover:bg-ink/[0.04] focus-visible:ring-2 focus-visible:ring-focus active:bg-ink/[0.06] motion-reduce:transition-none';

export function CardHeaderLink({ id, title, href, onOpen, count, tone = 'ink', meta, tip, label, className = '' }: CardHeaderLinkProps) {
  const inner = (
    <>
      <span className="min-w-0 truncate text-[17px] font-medium tracking-[-0.02em] text-ink">{title}</span>
      {count !== undefined && count > 0 && (
        <span className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${tone === 'red' ? 'bg-red-50 text-red-700' : 'bg-ink/[0.07] text-stone-600'}`}>{count}</span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-2 pl-2">
        {meta && <span className="text-xs text-stone-400 max-sm:hidden">{meta}</span>}
        {(href || onOpen) && <Chevron className="text-stone-400 transition-[color,transform] duration-fast group-hover/head:translate-x-0.5 group-hover/head:text-ink motion-reduce:transition-none" />}
      </span>
    </>
  );
  const open = (e: React.MouseEvent) => {
    if (onOpen) {
      e.preventDefault();
      onOpen();
      return;
    }
    if (!href || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    // An address on another origin or an in-page anchor keeps the browser's own behavior.
    if (!href.startsWith('/')) return;
    e.preventDefault();
    navigate(href);
  };
  return (
    <div className={`flex min-h-12 items-center gap-1 px-2 pt-2 ${className}`}>
      <h2 id={id} className="min-w-0 flex-1">
        {href ? (
          <a href={href} onClick={open} className={TARGET} aria-label={label} title={label}>
            {inner}
          </a>
        ) : onOpen ? (
          <button type="button" onClick={open} className={TARGET} aria-label={label} title={label}>
            {inner}
          </button>
        ) : (
          <span className="flex min-h-11 items-center gap-2 px-3">{inner}</span>
        )}
      </h2>
      {tip && <span className="flex shrink-0 items-center pr-2">{tip}</span>}
    </div>
  );
}
