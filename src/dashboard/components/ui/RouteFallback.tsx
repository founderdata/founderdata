import type { ReactNode } from 'react';
import { ACCOUNT_PAGE, SITE_PAGE } from '../../lib/layout';
import { AppBar, BAR_ICON, RightSkeleton } from './AppBar';

/**
 * What shows while a page chunk loads or the session check runs: the page's own outline in neutral tokens, so
 * the screen holds its shape and the content replaces it in place. The header is the shared bar itself, and the
 * static shell in index.html, which paints before any script runs, draws its logo where the bar does.
 */
export type FallbackKind = 'home' | 'site' | 'settings' | 'list' | 'section' | 'plain' | 'login' | 'live' | 'share';

const bar = 'rounded-full bg-ink/[0.05] motion-safe:animate-pulse';
const card = 'rounded-card bg-white';

/**
 * The shared bar (ui/AppBar) as the page will draw it: the same logo, nav and right cluster, stand-ins for the
 * controls, and for a site page the page row (switcher and section row) at its real height. Nothing moves when the
 * page's code arrives.
 */
function Header({ kind }: { kind: FallbackKind }) {
  const period = <span className={`${bar} h-12 w-full sm:h-9 sm:w-[340px]`} aria-hidden="true" />;
  const controls = kind === 'home' || kind === 'site' || kind === 'live' || kind === 'share' ? period : undefined;
  const context = kind === 'site' || kind === 'settings' || kind === 'share' ? <span className={`${bar} h-9 w-44 lg:w-[160px]`} aria-hidden="true" /> : undefined;
  const tabs =
    kind === 'site' ? (
      <span className="flex w-full items-center gap-2 overflow-hidden" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={`${bar} h-7 shrink-0 ${i % 3 ? 'w-16' : 'w-20'}`} />
        ))}
      </span>
    ) : undefined;
  return (
    <AppBar
      skeleton
      nav={kind !== 'share'}
      current={kind === 'share' ? null : undefined}
      right={kind === 'share' ? <span className={`${BAR_ICON} rounded-full bg-ink/[0.05]`} aria-hidden="true" /> : <RightSkeleton />}
      controls={controls}
      context={context}
      tabs={tabs}
    />
  );
}

const Tiles = ({ n, className = '' }: { n: number; className?: string }) => (
  <div className={`grid grid-cols-2 gap-3 sm:grid-cols-4 ${className}`}>
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className={`${card} h-[104px] p-5`}>
        <div className={`${bar} h-3 w-16`} />
        <div className={`${bar} mt-3 h-6 w-24`} />
      </div>
    ))}
  </div>
);

const Block = ({ h = 'h-64' }: { h?: string }) => <div className={`${card} ${h} p-5`}><div className={`${bar} h-4 w-32`} /></div>;

function Body({ kind }: { kind: FallbackKind }): ReactNode {
  switch (kind) {
    case 'home':
      return (
        <>
          <div className="mt-6 sm:mt-8">
            <div className={`${bar} h-7 w-56`} />
            <div className={`${bar} mt-2 h-4 w-80 max-w-full`} />
          </div>
          <Tiles n={8} className="mt-6 lg:grid-cols-4" />
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Block />
            <Block />
          </div>
        </>
      );
    case 'site':
      return (
        <>
          {/* The Overview's KPI card: four tiles, three under them, then the chart, in one panel of its loaded height. */}
          <div className={`${card} mt-4 overflow-hidden lg:h-[627px]`}>
            {[4, 3].map((n) => (
              <div key={n} className={`grid grid-cols-2 border-b border-stone-200/60 ${n === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
                {Array.from({ length: n }, (_, i) => (
                  <div key={i} className="h-[117px] px-5 py-4">
                    <div className={`${bar} h-3 w-16`} />
                    <div className={`${bar} mt-3 h-7 w-24`} />
                    <div className={`${bar} mt-3 h-4 w-12`} />
                  </div>
                ))}
              </div>
            ))}
            <div className="h-[300px] lg:h-auto" />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Block />
            <Block />
            <Block />
            <Block />
          </div>
        </>
      );
    case 'section':
      return (
        <div className="space-y-4">
          <Tiles n={4} />
          <Block h="h-[300px]" />
          <Block h="h-48" />
        </div>
      );
    case 'settings':
      return (
        <div className="mt-6 grid gap-6 lg:grid-cols-[200px_1fr]">
          <div className="hidden space-y-2 lg:block">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className={`${bar} h-6 w-32`} />)}
          </div>
          <div className="space-y-4">
            <Block h="h-56" />
            <Block h="h-40" />
            <Block h="h-40" />
          </div>
        </div>
      );
    case 'list':
      return (
        <div className="mt-6">
          <div className={`${bar} h-7 w-48`} />
          <div className={`${card} mt-5 divide-y divide-stone-100`}>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 p-4">
                <div className={`${bar} h-5 w-5 rounded-full`} />
                <div className={`${bar} h-4 w-40`} />
                <div className={`${bar} ml-auto h-4 w-16`} />
              </div>
            ))}
          </div>
        </div>
      );
    default:
      return null;
  }
}

export function RouteFallback({ kind = 'home' }: { kind?: FallbackKind }) {
  if (kind === 'login' || kind === 'plain') {
    return (
      <div className="flex min-h-screen items-center justify-center px-4" role="status" aria-label="Loading">
        <div className={`${card} h-[300px] w-full max-w-sm p-8`}>
          <div className={`${bar} h-7 w-28`} />
          <div className={`${bar} mt-6 h-6 w-40`} />
          <div className={`${bar} mt-6 h-9 w-full`} />
        </div>
      </div>
    );
  }
  // A section sits inside the Dashboard, which already has its header and toolbar.
  if (kind === 'section') return <div role="status" aria-label="Loading"><Body kind={kind} /></div>;
  const wide = kind === 'site' || kind === 'share' ? SITE_PAGE : ACCOUNT_PAGE;
  return (
    <div className={wide} role="status" aria-label="Loading">
      <Header kind={kind} />
      <Body kind={kind === 'share' ? 'site' : kind} />
    </div>
  );
}
