import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flag } from '../Icons';
import { LiveGlobe, GlobePlaceholder } from '../live/Globe';
import { windowActivity } from '../live/adapter';
import { LiveStyles, eventAmount, placeLabel, shortAgo, useNow } from '../live/shared';
import { countLine, globeSummary, latestPurchases, productLine, purchaseCount, spotLines, spotOf, topPlaces } from '../live/summary';
import type { LiveData, LiveEvent } from '../live/types';
import { useLive } from '../live/useLive';
import { LiveDot } from '../ui/LiveDot';
import { ErrorState, Skeleton } from '../ui';
import { fmtNumber } from '../../lib/format';
import { navigate } from '../../lib/nav';
import { withPeriod } from '../shell/period';
import { CardHeaderLink } from './CardHeaderLink';
import { GlobeLegend } from '../live/GlobeLegend';

/** The card's window: the last 24 hours, so the globe always has the day's places and purchases on it. */
const DAY_MINUTES = 1440;
/** The card polls less often than the live page: twice a minute for who is online, the day's places every 5 minutes. */
const CARD_POLL_MS = 30_000;
const NONE: LiveData['places'] = [];

/**
 * True once the element has come within `margin` of the viewport (and stays true), and whether it is on screen now.
 * The globe's chunk loads on the first, and the card polls only while the second holds.
 */
function useNearView<T extends Element>(margin = '320px') {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNear(true);
      setOnScreen(true);
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      setOnScreen(entry.isIntersecting);
      if (entry.isIntersecting) setNear(true);
    }, { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return { ref, near, onScreen };
}

/** True from lg (1,024 px) up, where the Brief has two columns and the Live card heads the right one. */
export function useTwoColumns(): boolean {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return wide;
}

/**
 * The Brief's Live card: a globe of the last 24 hours (where visitors came from in blue, purchases in teal, trials and
 * sign-ups in gray) with the people online now as brighter blue pulses, the count line, the newest purchases and the
 * top places. Its header opens /live. It asks GET /api/live only while it is on screen and the tab is visible.
 */
export function LiveCard({ compact = false }: { compact?: boolean }) {
  const { ref, near, onScreen } = useNearView<HTMLElement>();
  const live = useLive({ placesMinutes: DAY_MINUTES, paused: !onScreen, pollMs: CARD_POLL_MS });
  const data = live.data;
  const [hover, setHover] = useState<string | null>(null);
  const now = useNow(15_000);

  const view = useMemo(() => {
    if (!data) return null;
    const day = windowActivity(data, DAY_MINUTES);
    const places = data.places ?? NONE;
    const purchases = purchaseCount(day.revenue);
    const visitors = Math.max(data.recentCount, data.online);
    const top = topPlaces(places, 3);
    const latest = latestPurchases(day.events, compact ? 3 : 4);
    return {
      places,
      events: day.events,
      purchases,
      visitors,
      top,
      latest,
      line: countLine({ online: data.online, visitors, purchases }),
      summary: globeSummary({ online: data.online, visitors, purchases, places: top, latest: latest[0] ?? null }),
    };
  }, [data, compact]);

  const describe = useCallback(
    (id: string) => {
      if (!data || !view) return null;
      const spot = spotOf(id, { places: view.places, visitors: data.visitors, events: view.events });
      return spot ? { title: spot.title, lines: spotLines(spot) } : null;
    },
    [data, view],
  );

  if (live.status === 'unsupported') return null;
  const siteName = (id: string) => data?.recentSites.find((s) => s.id === id)?.name ?? data?.sites.find((s) => s.id === id)?.name ?? '';
  const online = data?.online ?? 0;

  return (
    <section ref={ref} className="panel overflow-hidden" aria-labelledby="live-title" aria-describedby={view ? 'live-summary' : undefined}>
      <LiveStyles />
      <CardHeaderLink
        id="live-title"
        href="/live"
        label="Live: open the full-screen globe"
        title={
          <span className="inline-flex items-center gap-2">
            Live
            {online > 0 && <LiveDot on tone="visitors" size={7} />}
          </span>
        }
      />
      <div className="px-5">
        {view ? (
          <p className="text-[13px] leading-5 text-stone-500 [text-wrap:pretty]">
            {view.line}
          </p>
        ) : live.status === 'error' ? null : (
          <Skeleton className="mt-1 h-3.5 w-64 max-w-full" />
        )}
        {view && (
          <p id="live-summary" className="sr-only">
            {view.summary}
          </p>
        )}
      </div>

      {live.status === 'error' && !data ? (
        <div className="px-5 pb-5 pt-3">
          <ErrorState compact title="Live data did not load" message="The card asks again by itself." retry={live.refresh} />
        </div>
      ) : (
        <>
          <div className={`relative mx-2 mt-1 ${compact ? 'h-[264px]' : 'h-[300px] xl:h-[320px]'}`} aria-hidden="true">
            <div className="pointer-events-none absolute inset-[10%] rounded-full" style={{ background: 'radial-gradient(closest-side, rgb(var(--visitors) / 0.08), transparent)' }} />
            {near && data ? (
              <LiveGlobe
                visitors={data.visitors}
                places={view?.places ?? NONE}
                events={view?.events ?? []}
                eventMinutes={DAY_MINUTES}
                highlightId={hover}
                onHover={setHover}
                describe={describe}
                fill={0.86}
              />
            ) : (
              <GlobePlaceholder fill={0.86} />
            )}
            {view && view.visitors === 0 && online === 0 && (
              <p className="absolute inset-x-6 bottom-3 text-center text-[13px] text-stone-500">Nobody visited in the last 24 hours. A visitor shows up here about 15 seconds after opening a page.</p>
            )}
          </div>
          <GlobeLegend className="justify-center px-5 pt-1" placesText="in 24 hours" />

          <div className="mt-3 border-t border-stone-200/70 px-2 pb-2 pt-2">
            <h3 className="px-3 pb-1 pt-1 text-[12px] font-medium text-stone-400">Newest purchases</h3>
            {!view ? (
              <div className="space-y-2 px-3 py-1">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-8 rounded-lg" />
                ))}
              </div>
            ) : view.latest.length === 0 ? (
              <p className="px-3 pb-2 text-[13px] text-stone-500">No purchases in the last 24 hours.</p>
            ) : (
              <ul aria-label="Newest purchases">
                {view.latest.map((e) => (
                  <PurchaseRow key={e.key} e={e} product={productLine(e.label, siteName(e.siteId))} now={now} lit={hover === e.key} setHover={setHover} />
                ))}
              </ul>
            )}
          </div>

          {view && view.top.length > 0 && (
            <div className="px-5 pb-4 pt-1">
              <h3 className="pb-2 text-[12px] font-medium text-stone-400">Top places in 24 hours</h3>
              <ul className="flex flex-wrap gap-1.5" aria-label="Top places in 24 hours">
                {view.top.map((p) => (
                  <li
                    key={p.key}
                    onMouseEnter={() => setHover(p.key)}
                    onMouseLeave={() => setHover(null)}
                    className={`inline-flex h-7 max-w-full items-center gap-1.5 rounded-full px-2.5 text-[12px] transition-colors duration-fast ${hover === p.key ? 'bg-ink/[0.08]' : 'bg-ink/[0.045]'}`}
                  >
                    <Flag cc={p.country} size={13} />
                    <span className="min-w-0 truncate text-ink">{p.city ?? placeLabel(p)}</span>
                    <span className="tabular-nums font-medium text-visitors">{fmtNumber(p.visitors)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** A purchase: flag, city, product, the amount in teal and how long ago. It opens the product; hover or focus lights its marker. */
function PurchaseRow({ e, product, now, lit, setHover }: { e: LiveEvent; product: string; now: number; lit: boolean; setHover: (id: string | null) => void }) {
  const href = withPeriod(`/site/${e.siteId}`);
  const ago = shortAgo(now - e.ts);
  const amount = eventAmount(e) ?? 'Purchase';
  return (
    <li>
      <a
        href={href}
        onClick={(ev) => {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
          ev.preventDefault();
          navigate(href);
        }}
        onMouseEnter={() => setHover(e.key)}
        onMouseLeave={() => setHover(null)}
        onFocus={() => setHover(e.key)}
        onBlur={() => setHover(null)}
        aria-label={`${amount} from ${placeLabel(e)}${product ? `, ${product}` : ''}, ${ago === 'now' ? 'just now' : `${ago} ago`}`}
        className={`flex min-h-11 items-center gap-3 rounded-[12px] px-3 py-1.5 outline-none transition-colors duration-fast hover:bg-stone-50 focus-visible:ring-2 focus-visible:ring-focus dark:hover:bg-ink/[0.03] ${lit ? 'bg-stone-50 dark:bg-ink/[0.03]' : ''}`}
      >
        <Flag cc={e.country} size={16} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-medium text-ink">{e.city ?? placeLabel(e)}</span>
          {product && <span className="mt-0.5 block truncate text-xs text-stone-400">{product}</span>}
        </span>
        <span className="shrink-0 text-[13px] font-medium tabular-nums text-revenue">{amount}</span>
        <span className="w-10 shrink-0 text-right text-xs tabular-nums text-stone-400">{ago}</span>
      </a>
    </li>
  );
}
