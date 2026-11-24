import { useEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../../App';
import { Favicon, Flag } from '../Icons';
import { ErrorState, Skeleton } from '../ui';
import { GlobePlaceholder, LiveGlobe } from './Globe';
import { LiveDot, LiveStyles, TickingNumber, eventVerb, placeLabel, recentEvents, shortAgo, siteName, useNow, usePresence, visitorLine } from './shared';
import type { LiveData, LiveEvent, LiveVisitor } from './types';
import { useLive } from './useLive';

/** One line of the card's ticker: an arrival or an event, newest first. */
export type Activity = { key: string; at: number; visitor?: LiveVisitor; event?: LiveEvent };

/** Arrivals and events of the last poll, newest first. */
export function activity(data: LiveData | null, limit: number): Activity[] {
  if (!data) return [];
  const rows: Activity[] = [
    ...data.events.map((e) => ({ key: `e:${e.key}`, at: e.ts, event: e })),
    ...data.visitors.map((v) => ({ key: `v:${v.id}`, at: v.startedAt, visitor: v })),
  ];
  return rows.sort((a, b) => b.at - a.at).slice(0, limit);
}

/**
 * The live globe panel for Home: how many people are online now across every site, on which sites, the latest
 * arrivals and payments, and the globe with each of them on it. A click opens /live (keeping ?demo=1).
 *
 * From 560 px wide the text takes the left column and the whole globe the right one (360 px tall, the money card's
 * height beside it). Narrower, the globe sits on top and the text under it. The globe's code loads only when the panel
 * comes near the screen, and GlobeView stops drawing while it is off screen or the tab is hidden.
 */
export function LiveCard({ className = '', demo }: { className?: string; demo?: boolean }) {
  const live = useLive({ demo });
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const near = useNear(box);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data = live.data;
  // The globe glows only where people are online now and where something happened in the same minutes.
  const recent = useMemo(() => (data ? recentEvents(data.events, data.now, data.windowMinutes) : []), [data]);
  const open = () => navigate(live.demo ? '/live?demo=1' : '/live');
  const wide = width === 0 || width >= 560;
  const dim = live.status === 'unsupported' || live.status === 'error';
  // The sphere fills its square; the square is the card's height on a wide card and a 248 px band on a narrow one.
  const globeSize = wide ? Math.min(340, Math.max(240, width * 0.46)) : 248;

  return (
    <div
      ref={box}
      role="link"
      tabIndex={0}
      aria-label="Open the live view"
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
      className={`card card-hover group relative cursor-pointer overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-focus/60 ${wide ? 'h-[360px]' : ''} ${className}`}
    >
      <LiveStyles />
      {/* A soft mint light behind the globe: the one brand glow on Home. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute"
        style={
          wide
            ? { right: -globeSize * 0.15, top: '50%', width: globeSize * 1.5, height: globeSize * 1.5, transform: 'translateY(-50%)', background: 'radial-gradient(closest-side, rgb(var(--brand) / 0.10), transparent)' }
            : { left: '50%', top: -40, width: 360, height: 340, transform: 'translateX(-50%)', background: 'radial-gradient(closest-side, rgb(var(--brand) / 0.10), transparent)' }
        }
      />
      <div className={wide ? 'relative grid h-full grid-cols-[minmax(0,1fr)_auto]' : 'relative flex flex-col'}>
        <div className={`flex min-w-0 flex-col p-5 ${wide ? 'h-full' : 'order-2 pt-0'}`}>
          <div className="flex items-center gap-2 text-[13px] font-medium text-stone-500">
            <LiveDot quiet={live.status !== 'ready' || !data?.online} />
            Live
            {live.demo && <span className="chip chip-sm">Demo data</span>}
            {live.stale && <span className="text-[12px] font-normal text-amber-700">Reconnecting</span>}
          </div>
          <CardBody live={live} />
        </div>
        <div className={`relative ${wide ? 'self-center' : 'order-1 mx-auto -mb-2'}`} style={{ width: globeSize, height: globeSize, marginRight: wide ? 12 : undefined }}>
          <div className="h-full w-full transition-transform duration-slower ease-out group-hover:scale-[1.03] motion-reduce:transform-none">
            {near ? (
              <LiveGlobe visitors={data?.visitors ?? []} events={recent} interactive={false} labels={wide} followPayments fill={0.9} className={dim ? 'opacity-50' : ''} />
            ) : (
              <GlobePlaceholder fill={0.9} />
            )}
          </div>
        </div>
      </div>

      <span className="btn btn-sm absolute right-3 top-3 z-10 bg-raised/80 backdrop-blur group-hover:text-ink">
        Open live view
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </div>
  );
}

/** True once the element is within 300 px of the screen: the globe's chunk waits for it, off Home's first paint. */
function useNear(ref: React.RefObject<HTMLElement>) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') return setNear(true);
    let idle = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      // After the first paint and the page's own requests: the globe is never what Home waits for.
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) idle = w.requestIdleCallback(() => setNear(true), { timeout: 600 });
      else idle = window.setTimeout(() => setNear(true), 200);
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => {
      io.disconnect();
      const w = window as Window & { cancelIdleCallback?: (n: number) => void };
      if (w.cancelIdleCallback) w.cancelIdleCallback(idle);
      clearTimeout(idle);
    };
  }, [ref, near]);
  return near;
}

function CardBody({ live }: { live: ReturnType<typeof useLive> }) {
  const now = useNow(5000);
  const data = live.data;
  const rows = usePresence(activity(data, 3), (a) => a.key, 260);

  if (live.status === 'loading') {
    return (
      <div className="mt-4" role="status" aria-busy="true">
        <span className="sr-only">Loading</span>
        <Skeleton className="h-11 w-32 rounded-lg" />
        <Skeleton className="mt-2.5 h-3 w-44" />
        <div className="mt-6 space-y-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-3" style={{ width: `${72 - i * 14}%` }} />
          ))}
        </div>
      </div>
    );
  }
  if (live.status === 'unsupported') {
    return (
      <div className="mt-4 max-w-xs">
        <div className="text-[17px] font-semibold text-ink">Live view needs a newer server</div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-stone-500">This server has no live endpoint yet. Deploy the latest FounderData to see who is on your sites right now.</p>
      </div>
    );
  }
  if (live.status === 'error' || !data) {
    return (
      <ErrorState
        compact
        align="start"
        className="px-0 py-3"
        title="Live data did not load"
        message="The panel asks again by itself, less often each time."
        retry={() => live.refresh()}
      />
    );
  }

  const top = data.sites.filter((s) => s.online > 0).slice(0, 3);
  const max = Math.max(1, ...top.map((s) => s.online));
  return (
    <>
      {data.online > 0 ? (
        <div className="mt-3">
          <div className="flex items-baseline gap-2">
            <span className="text-[48px] font-[520] leading-none tracking-[-0.045em] text-ink">
              <TickingNumber value={data.online} />
            </span>
            <span className="text-[15px] font-medium text-stone-500">online</span>
          </div>
          <div className="mt-1.5 text-[12.5px] text-stone-400">Active in the last {data.windowMinutes} minutes</div>
        </div>
      ) : (
        <div className="mt-3">
          <div className="text-[24px] font-[520] leading-tight tracking-[-0.03em] text-ink">Nobody online right now</div>
          <div className="mt-1.5 max-w-[17rem] text-[12.5px] leading-relaxed text-stone-400">
            A visitor shows up here about 15 seconds after opening a page.
          </div>
        </div>
      )}

      {top.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {top.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-[13px]">
              <Favicon domain={s.domain} size={14} />
              <span className="min-w-0 flex-1 truncate text-stone-700">{s.name}</span>
              <span className="h-1 w-14 overflow-hidden rounded-full bg-stone-100">
                <span className="block h-full origin-left rounded-full bg-visitors transition-transform duration-slower ease-out" style={{ transform: `scaleX(${s.online / max})` }} />
              </span>
              <span className="w-6 text-right font-medium tabular-nums text-ink">{s.online}</span>
            </li>
          ))}
        </ul>
      )}

      <ul className="mt-auto space-y-1 pt-3" aria-label="Latest arrivals and payments">
        {rows.length === 0 && <li className="text-[12.5px] text-stone-400">No arrivals in the last {data.windowMinutes} minutes</li>}
        {rows.map(({ item, key, leaving }) => (
          <li key={key} className={`flex h-[22px] items-center gap-2 text-[12.5px] ${leaving ? 'fd-live-out' : 'fd-live-in'}`}>
            {item.event ? (
              <>
                <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-revenue" />
                <span className={`shrink-0 font-semibold ${item.event.kind === 'payment' ? 'text-revenue' : 'text-ink'}`}>{eventVerb(item.event)}</span>
                <span className="min-w-0 truncate text-stone-500">
                  {placeLabel(item.event)}
                  {siteName(data.sites, item.event.siteId) ? ` · ${siteName(data.sites, item.event.siteId)}` : ''}
                </span>
              </>
            ) : (
              <>
                <Flag cc={item.visitor!.country} size={14} />
                <span className="min-w-0 truncate text-stone-600">{visitorLine(item.visitor!)}</span>
              </>
            )}
            <span className="ml-auto shrink-0 pl-1 tabular-nums text-stone-400">{shortAgo(now - item.at)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
