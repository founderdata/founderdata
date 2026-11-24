import type { ReactNode } from 'react';
import { LogoMark, TRAIL_PATH } from '../Logo';

/**
 * The page behind every screen a person sees before they are signed in (sign-in, an invite, a share link that no
 * longer works): the plain page, one soft brand glow and the logo's trail drawn large and faint. It lives apart from
 * AuthShell so the loading fallback (RouteFallback) paints the same backdrop and nothing jumps when the page's code
 * arrives. Moves by transform only and stops under reduced motion.
 */
export function AuthFrame({ children, corner, label }: { children?: ReactNode; corner?: ReactNode; label?: string }) {
  return (
    <div className="relative isolate flex min-h-[100dvh] flex-col items-center overflow-hidden px-4 pb-10 pt-[max(56px,12vh)] sm:justify-center sm:pt-12" role={label ? 'status' : undefined} aria-label={label}>
      <AuthBackdrop />
      {corner && <div className="absolute right-4 top-4 z-10">{corner}</div>}
      {children}
    </div>
  );
}

/** The brand line above the card: the mark, drawn in once, and the word mark. */
export function AuthBrand({ animated = true }: { animated?: boolean }) {
  return (
    <div className="mb-8 flex items-center justify-center gap-3">
      <div className="relative">
        <div
          className="absolute -inset-5 rounded-full bg-brand/25 blur-2xl dark:bg-brand/20"
          style={animated ? { animation: 'fd-fade 900ms var(--ease-out) 300ms both' } : undefined}
          aria-hidden="true"
        />
        <LogoMark size={40} animated={animated} className="relative rounded-[22%] shadow-[0_6px_20px_-6px_rgb(10_16_34/0.55),0_0_0_1px_rgb(255_255_255/0.08)] dark:shadow-[0_6px_20px_-6px_rgb(0_0_0/0.8),0_0_0_1px_rgb(255_255_255/0.14)]" />
      </div>
      <span className="text-[19px] font-[560] tracking-[-0.025em] text-ink" style={animated ? { animation: 'fd-fade 480ms var(--ease-out) 200ms both' } : undefined}>
        FounderData
      </span>
    </div>
  );
}

function AuthBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      {/* One drifting glow in the brand mint and navy, centred behind the card. */}
      <div className="absolute left-1/2 top-[42%] h-[720px] w-[980px] -translate-x-1/2 -translate-y-1/2" style={{ animation: 'fd-drift 24s var(--ease-in-out) infinite alternate' }}>
        <div
          className="h-full w-full opacity-80 dark:opacity-100"
          style={{
            background:
              'radial-gradient(closest-side, rgb(var(--brand) / 0.13), transparent 72%), radial-gradient(closest-side at 32% 62%, rgb(46 74 140 / 0.12), transparent)',
          }}
        />
      </div>
      {/* The logo's trail, large and faint, rising across the lower half. */}
      <svg className="absolute -bottom-24 left-1/2 w-[1280px] max-w-none -translate-x-1/2 opacity-[0.07] dark:opacity-[0.06]" viewBox="120 180 800 640" fill="none">
        <path d={TRAIL_PATH} stroke="rgb(var(--brand-text))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
