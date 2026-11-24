import { useState, type ReactNode } from 'react';

/**
 * What a card or a page shows when its data failed to load: the same place and size as the content, a title, the
 * server's message, and a "Try again" button that calls `retry`. `compact` is for inside a card (a breakdown, a table),
 * the default for a whole section. Use `ErrorLine` (site/primitives) instead when older data stays on screen under the
 * message. Never show an empty state for a failed request: "No payments" is a claim the page cannot make.
 */
export function ErrorState({
  title = 'This did not load',
  message,
  retry,
  compact = false,
  className = '',
  children,
  align = 'center',
}: {
  /** `start` lines it up on the left, for a narrow column beside other content. */
  align?: 'center' | 'start';
  title?: ReactNode;
  /** The server's message, shown as is. */
  message?: ReactNode;
  retry?: () => void | Promise<unknown>;
  compact?: boolean;
  className?: string;
  /** A second action next to Try again (a link to Settings). */
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const again = retry
    ? async () => {
        setBusy(true);
        try {
          await retry();
        } finally {
          // A retry that re-renders this state from new props leaves nothing to reset; one that keeps it does.
          setTimeout(() => setBusy(false), 400);
        }
      }
    : undefined;
  return (
    <div role="alert" className={`fd-reveal flex flex-col ${align === 'start' ? 'items-start text-left' : 'items-center text-center'} ${compact ? 'px-4 py-8' : 'px-6 py-14'} ${className}`}>
      <div className={`mb-3 flex items-center justify-center rounded-full bg-red-50 text-red-600 ${compact ? 'h-9 w-9' : 'h-11 w-11'}`} aria-hidden="true">
        <ErrorGlyph />
      </div>
      <div className={`font-medium text-ink ${compact ? 'text-sm' : 'text-title'}`}>{title}</div>
      {message && <div className={`mt-1 max-w-sm break-words text-stone-500 ${compact ? 'text-[13px]' : 'text-sm'}`}>{message}</div>}
      {(again || children) && (
        <div className={`mt-4 flex flex-wrap gap-2 ${align === 'start' ? '' : 'justify-center'}`}>
          {again && (
            <button type="button" className="btn btn-sm" onClick={(e) => (e.stopPropagation(), void again())} disabled={busy}>
              <RetryGlyph spinning={busy} />
              {busy ? 'Trying again' : 'Try again'}
            </button>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

export function ErrorGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.8v5M12 16.2h.01" />
    </svg>
  );
}

export function RetryGlyph({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={spinning ? 'animate-spin' : ''}>
      <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
    </svg>
  );
}
