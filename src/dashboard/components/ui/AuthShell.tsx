import { useState, type ReactNode } from 'react';
import { ApiError } from '../../lib/api';
import { ThemeToggle } from '../ThemeToggle';
import { AuthBrand, AuthFrame } from './AuthFrame';
import { Spinner } from './Spinner';

/**
 * The frame of the screens before sign-in (Login, Join, a share link that no longer works): the brand line with the
 * mark drawn in once, one raised card, and a quiet backdrop (AuthFrame). Brand mint speaks here and nowhere else in
 * the chrome. The card rises in once; the backdrop drifts by transform only and stops under reduced motion.
 */
export function AuthShell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <AuthFrame corner={<ThemeToggle small />}>
      <div className="relative w-full max-w-[400px] normal-nums">
        <AuthBrand />
        <div
          className="fd-reveal rounded-[24px] bg-white p-6 shadow-[0_1px_2px_rgb(20_20_19/0.04),0_24px_56px_-20px_rgb(20_20_19/0.18)] ring-1 ring-ink/[0.05] sm:p-8 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_28px_72px_-16px_rgb(0_0_0/0.8)] dark:ring-white/[0.06]"
          style={{ ['--fd-delay' as string]: '120ms' }}
        >
          {children}
        </div>
        {footer && (
          <div className="fd-reveal mt-6 text-center text-xs text-stone-400" style={{ ['--fd-delay' as string]: '220ms' }}>
            {footer}
          </div>
        )}
      </div>
    </AuthFrame>
  );
}

/** An error under a form: an icon and the message, announced to screen readers. It shakes once on arrival. */
export function FormError({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <div id={id} role="alert" className="err-box mt-3 flex animate-shake items-start gap-2 px-3 py-2.5 text-[13px] leading-5">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="mt-[3px] shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5v.01" />
      </svg>
      <span>{children}</span>
    </div>
  );
}

/**
 * What a sign-in form says when its request fails. The server's own words for a wrong password or a lockout; a plain
 * sentence for a server or network failure, where the raw message ("Internal error", "Failed to fetch") helps nobody.
 */
export function authErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.status >= 500 ? 'The server did not answer. Try again in a moment.' : err.message;
  return 'FounderData could not be reached. Check your connection and try again.';
}

/**
 * A password field for the screens before sign-in: 44 px, a Show or Hide button inside its right edge, and a quiet
 * line when Caps Lock is on, so a wrong password has one less cause.
 */
export function PasswordField({
  id,
  value,
  onChange,
  invalid,
  describedBy,
  autoComplete,
  autoFocus,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  describedBy?: string;
  autoComplete: 'current-password' | 'new-password';
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const capsKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false);
  return (
    <>
      <div className="relative">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          className="input h-11 pr-12 text-[15px] tracking-[0.01em] sm:text-sm"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={capsKey}
          onKeyUp={capsKey}
          onBlur={() => setCaps(false)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={invalid || undefined}
          aria-describedby={[describedBy, caps ? `${id}-caps` : ''].filter(Boolean).join(' ') || undefined}
        />
        <button
          type="button"
          className="fd-hit absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-stone-400 transition-colors duration-fast hover:bg-ink/[0.055] hover:text-ink"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          aria-controls={id}
          disabled={disabled}
        >
          <EyeGlyph open={!shown} />
        </button>
      </div>
      {caps && (
        <p id={`${id}-caps`} className="mt-1.5 flex animate-fade items-center gap-1.5 text-xs text-amber-700">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m12 4 8 8h-4.5v4h-7v-4H4zM8.5 20h7" />
          </svg>
          Caps Lock is on.
        </p>
      )}
    </>
  );
}

function EyeGlyph({ open }: { open: boolean }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
      {!open && <path d="M4 20 20 4" />}
    </svg>
  );
}

/**
 * The one primary button of a sign-in form, 44 px. `state` walks idle, busy (a spinner and the verb), done (a check
 * while the app takes over), so the press always gets an answer and the button never flips back before the page changes.
 */
export function AuthSubmit({ state, disabled, idle, busy, done }: { state: 'idle' | 'busy' | 'done'; disabled?: boolean; idle: string; busy: string; done: string }) {
  return (
    // Busy and done keep the primary fill (aria-disabled, no pointer events): only an empty form looks disabled.
    <button
      type="submit"
      className={`btn-dark group/submit mt-6 h-11 w-full text-sm ${state !== 'idle' ? 'pointer-events-none' : ''}`}
      disabled={disabled && state === 'idle'}
      aria-disabled={state !== 'idle' || undefined}
      aria-live="polite"
    >
      {state === 'busy' ? (
        <>
          <Spinner /> {busy}
        </>
      ) : state === 'done' ? (
        <span className="flex animate-pop-in items-center gap-2">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          {done}
        </span>
      ) : (
        <>
          {idle}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-transform duration-base ease-out group-hover/submit:translate-x-0.5"
            aria-hidden="true"
          >
            <path d="M5 12h13M13 6l6 6-6 6" />
          </svg>
        </>
      )}
    </button>
  );
}

/** A screen before sign-in that cannot go on (an invite or a share link that no longer works): an icon, the title as the page's h1, why, and one way on. */
export function AuthNotice({ icon, title, children, action }: { icon: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.055] text-stone-500" aria-hidden="true">
        {icon}
      </div>
      <h1 className="text-[22px] font-[540] leading-7 tracking-[-0.03em] text-ink">{title}</h1>
      {children && <div className="mt-2 max-w-[300px] text-pretty text-sm text-stone-500">{children}</div>}
      {action && <div className="mt-6 flex w-full flex-col gap-2">{action}</div>}
    </div>
  );
}

/** A broken link, for AuthNotice. */
export const BrokenLinkGlyph = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 17H7a5 5 0 0 1 0-10h2M15 7h2a5 5 0 0 1 3.9 8.1M8 12h3M3 3l18 18" />
  </svg>
);
