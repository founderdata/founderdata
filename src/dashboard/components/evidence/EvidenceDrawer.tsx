import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { navigate } from '../../lib/nav';
import { ExportButton } from '../ExportButton';
import { InfoGlyph } from '../InfoTip';
import { ProSlot } from '../ProSlot';

/**
 * The evidence behind one number: what was counted, against what, from where, up to when, and by which rule. Every
 * KPI tile's (i) opens it, so a founder can check a number before acting on it, and hand the question to the agent.
 */
export interface Evidence {
  siteId: string;
  /** A stable key: revenue, visitors, conversion_rate. The agent slot gets it as `metric`. */
  metric: string;
  /** The tile's label: "Revenue". */
  title: string;
  /** The number as the tile shows it. */
  value: string;
  /** The window, in words: "Nov 5 to Dec 4". */
  period: string;
  /** The URL's ?period= ("30d", "custom"). The agent slot gets it as `period`. */
  periodKey: string;
  /** The same number for the window before, and the change as the tile shows it. */
  previous?: { value: string; period: string; change?: string | null } | null;
  /** A rate or a ratio: what it divides. */
  numerator?: { label: string; value: string } | null;
  denominator?: { label: string; value: string } | null;
  /** Where the rows come from: "Website tracker", "Stripe", "Apple's sales report". */
  sources: string[];
  /** The newest data the number holds: "Dec 4, 10:42" or "Dec 2" for a source that lags. */
  through?: string | null;
  /** The counting rule, one or two sentences. */
  rule: string;
  /** Longer fine print in place of `rule`: a card's full methodology, moved out of its tooltip. */
  body?: ReactNode;
  /** Extra fine print under the rule, such as why rows add up to more than the total. */
  notes?: string[];
  /** Where the rows behind the number are listed. */
  rows?: { label: string; href: string } | null;
  /** A CSV route of the rows (docs/API.md, "CSV export"). */
  csv?: string | null;
  /**
   * What moved the number against the period before: the sources or pages with the largest change in the direction of
   * the change, at most three. Each row may link to where it is listed.
   */
  movers?: { label: string; change: string; detail?: string; href?: string }[] | null;
  /** The lens that owns the number, for "Open Traffic". */
  lens?: { label: string; href: string } | null;
}

const EvidenceCtx = createContext<(e: Evidence, opener?: HTMLElement | null) => void>(() => undefined);

/** Holds the one drawer a page has and lets anything under it open the drawer with useEvidence(). */
export function EvidenceProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Evidence | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const show = useCallback((e: Evidence, from?: HTMLElement | null) => {
    opener.current = from ?? (document.activeElement as HTMLElement | null);
    setOpen(e);
  }, []);
  const close = useCallback(() => {
    setOpen(null);
    const back = opener.current;
    if (back && document.contains(back)) back.focus({ preventScroll: true });
  }, []);
  return (
    <EvidenceCtx.Provider value={show}>
      <InProvider.Provider value>{children}</InProvider.Provider>
      {open && <EvidenceDrawer evidence={open} onClose={close} />}
    </EvidenceCtx.Provider>
  );
}

export const useEvidence = () => useContext(EvidenceCtx);

const InProvider = createContext(false);

/**
 * For a tooltip whose fine print runs past two lines: opens the drawer with that text under the card's name. Null
 * outside a page with the drawer, where the tooltip keeps all of it.
 */
export function useFinePrint(): ((title: string, body: ReactNode, opener?: HTMLElement | null) => void) | null {
  const show = useContext(EvidenceCtx);
  const on = useContext(InProvider);
  return on ? (title, body, opener) => show({ siteId: '', metric: '', title, value: '', period: '', periodKey: '', sources: [], rule: '', body }, opener) : null;
}

/** The (i) on a tile or a card title that opens its evidence. `get` builds it at the click, from the numbers on screen. */
export function EvidenceButton({ label, get, className = '' }: { label: string; get: () => Evidence | null; className?: string }) {
  const show = useEvidence();
  return (
    <button
      type="button"
      className={`fd-hit inline-flex shrink-0 items-center justify-center rounded-full p-0.5 align-middle text-stone-400 transition-colors duration-fast hover:text-stone-700 ${className}`}
      aria-label={`How ${label.toLowerCase()} is counted`}
      aria-haspopup="dialog"
      title="How this is counted"
      onClick={(e) => {
        e.stopPropagation();
        const ev = get();
        if (ev) show(ev, e.currentTarget);
      }}
    >
      <InfoGlyph size={14} />
    </button>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A side drawer on a wide screen, a bottom sheet on a phone. It keeps Tab inside, closes on Escape, a press on the
 * backdrop or the close button, and the provider gives focus back to the (i) that opened it.
 */
export function EvidenceDrawer({ evidence: e, onClose }: { evidence: Evidence; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const box = panel.current;
    box?.focus({ preventScroll: true });
    // In from the right on a wide screen, up from the bottom on a phone. No motion for people who ask for none.
    if (box?.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const phone = window.matchMedia('(max-width: 639px)').matches;
      box.animate([{ transform: phone ? 'translateY(32px)' : 'translateX(32px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        close.current();
        return;
      }
      if (ev.key !== 'Tab' || !box) return;
      const items = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return ev.preventDefault();
      const first = items[0];
      const last = items[items.length - 1];
      if (ev.shiftKey && (document.activeElement === first || document.activeElement === box)) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (gap) document.body.style.paddingRight = `${gap}px`;
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    };
  }, []);
  const go = (href: string) => (ev: MouseEvent) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
    ev.preventDefault();
    onClose();
    navigate(href);
  };
  const ratio = e.numerator && e.denominator;
  return createPortal(
    <div className="fixed inset-0 z-50" role="presentation">
      <div
        className="absolute inset-0 bg-stone-900/20 dark:bg-black/55"
        style={{ animation: 'fd-fade var(--dur-base) var(--ease-out) both' }}
        onMouseDown={(ev) => {
          ev.preventDefault();
          onClose();
        }}
        aria-hidden="true"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="fd-evidence absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-[20px] bg-white shadow-overlay outline-none sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[420px] sm:rounded-none sm:rounded-l-[20px]"
      >
        {/* The sheet's grabber on a phone: a hint that it is a sheet, not a control. */}
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-stone-300" />
        </div>
        <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-3 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <p className="text-[13px] text-stone-500">{e.movers?.length ? 'What moved it and how it is counted' : "How it's counted"}</p>
            <h2 id={titleId} className="mt-0.5 text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink">
              {e.title}
            </h2>
          </div>
          <button className="btn-ghost btn-icon -mr-2 -mt-1 shrink-0 text-stone-400 hover:text-ink" onClick={onClose} aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-6">
          {/* The number now and before, side by side. A card's fine print alone has no number. */}
          {e.value !== '' && (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-inset bg-stone-200/70">
            <div className="bg-white py-3 pr-3">
              <dt className="text-[12px] text-stone-500">{e.period}</dt>
              <dd className="mt-0.5 text-[22px] font-semibold tabular-nums leading-7 text-ink">{e.value}</dd>
            </div>
            <div className="bg-white py-3 pl-4">
              <dt className="text-[12px] text-stone-500">{e.previous ? e.previous.period : 'The period before'}</dt>
              <dd className="mt-0.5 text-[22px] font-semibold tabular-nums leading-7 text-stone-500">{e.previous ? e.previous.value : '–'}</dd>
              {e.previous?.change && <dd className="mt-0.5 text-[12px] text-stone-500">{e.previous.change}</dd>}
            </div>
          </dl>
          )}

          {!!e.movers?.length && (
            <Section title="What moved it">
              <ol className="divide-y divide-stone-200/70 overflow-hidden rounded-inset border border-stone-200/70">
                {e.movers.slice(0, 3).map((m) => {
                  const body = (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-ink">{m.label}</span>
                        {m.detail && <span className="block truncate text-[12px] text-stone-500">{m.detail}</span>}
                      </span>
                      <span className="shrink-0 font-medium tabular-nums text-ink">{m.change}</span>
                    </>
                  );
                  return (
                    <li key={m.label}>
                      {m.href ? (
                        <a className="flex min-h-11 items-center gap-3 px-3 py-2 text-[13px] transition-colors duration-fast hover:bg-ink/[0.03]" href={m.href} onClick={go(m.href)}>
                          {body}
                        </a>
                      ) : (
                        <div className="flex min-h-11 items-center gap-3 px-3 py-2 text-[13px]">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
              {e.lens && (
                <a className="mt-2 inline-flex min-h-9 items-center gap-1 text-[13px] font-medium text-stone-600 underline-offset-2 hover:text-ink hover:underline" href={e.lens.href} onClick={go(e.lens.href)}>
                  Open {e.lens.label}
                  <span aria-hidden="true">→</span>
                </a>
              )}
            </Section>
          )}

          {ratio && (
            <Section title="What was counted">
              <div className="rounded-inset bg-ink/[0.035] px-3.5 py-3 text-[13px]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-stone-600">{e.numerator!.label}</span>
                  <span className="font-medium tabular-nums text-ink">{e.numerator!.value}</span>
                </div>
                <div className="my-2 h-px bg-stone-300/80" aria-hidden="true" />
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-stone-600">{e.denominator!.label}</span>
                  <span className="font-medium tabular-nums text-ink">{e.denominator!.value}</span>
                </div>
              </div>
            </Section>
          )}
          {!ratio && e.numerator && (
            <Section title="What was counted">
              <p className="text-[13px] text-stone-600">
                {e.numerator.value} {e.numerator.label.toLowerCase()}.
              </p>
            </Section>
          )}

          <Section title="The rule">
            {e.body ? <div className="space-y-2 text-[13px] leading-relaxed text-stone-600">{e.body}</div> : <p className="text-[13px] leading-relaxed text-stone-600">{e.rule}</p>}
            {e.notes?.map((n) => (
              <p key={n} className="mt-2 text-[13px] leading-relaxed text-stone-600">
                {n}
              </p>
            ))}
          </Section>

          {e.sources.length > 0 && (
          <Section title="Sources">
            <ul className="space-y-1.5 text-[13px] text-stone-600">
              {e.sources.map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-stone-400" aria-hidden="true" />
                  {s}
                </li>
              ))}
              {e.through && (
                <li className="pt-1">
                  <span className="inline-flex h-[22px] items-center rounded-full bg-ink/[0.05] px-2 text-xs font-medium text-stone-600">Through {e.through}</span>
                </li>
              )}
            </ul>
          </Section>
          )}

          {e.metric !== '' && (
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-stone-200/70 pt-4">
            {e.rows && (
              <a className="btn btn-sm" href={e.rows.href} onClick={go(e.rows.href)}>
                {e.rows.label}
              </a>
            )}
            {e.csv && <ExportButton url={e.csv} className="btn btn-sm disabled:cursor-progress" label="Download CSV" />}
            <ProSlot name="askAgentWhy" siteId={e.siteId} metric={e.metric} period={e.periodKey} />
          </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-[13px] font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}
