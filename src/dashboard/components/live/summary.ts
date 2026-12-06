import { fmtNumber } from '../../lib/format';
import { eventAmount, placeLabel } from './shared';
import type { LiveEvent, LivePlace, LiveRevenue, LiveVisitor } from './types';

/**
 * The words and lists the Brief's Live card and the live page share: the count line, the legend, the top places, the
 * newest purchases, what a hovered globe marker says about its city, and the summary a screen reader hears in place of
 * the globe. Pure functions of the live answer, so tests can pin them.
 */

/** The legend under every globe, the same words on the Brief and on /live. `places` names the window of the blue dots. */
export function legendItems(placesText: string | null): { key: 'online' | 'places' | 'purchase' | 'signup'; label: string }[] {
  return [
    { key: 'online', label: 'Online now' },
    ...(placesText ? [{ key: 'places' as const, label: `Visitors ${placesText}` }] : []),
    { key: 'purchase', label: 'Purchases' },
    { key: 'signup', label: 'Trials and sign-ups' },
  ];
}

const plural = (n: number, one: string, many: string) => `${fmtNumber(n)} ${n === 1 ? one : many}`;

/**
 * "3 online now · 1,204 visitors and 9 purchases in 24 hours". Nobody online reads "Nobody online now", no purchase
 * reads "no purchases".
 */
export function countLine({ online, visitors, purchases, windowText = 'in 24 hours' }: { online: number; visitors: number; purchases: number; windowText?: string }): string {
  const now = online > 0 ? `${fmtNumber(online)} online now` : 'Nobody online now';
  const bought = purchases > 0 ? plural(purchases, 'purchase', 'purchases') : 'no purchases';
  return `${now} · ${plural(visitors, 'visitor', 'visitors')} and ${bought} ${windowText}`;
}

/**
 * A purchase's second line: the product's name, and the plan or item when the provider sent a readable one. An id
 * such as `shipkit_pro_monthly` is left out, since the product's name says it better.
 */
export function productLine(label: string | null, product: string): string {
  const readable = label && !/^[\w.-]+$/.test(label) ? label : null;
  if (!readable) return product;
  if (!product || readable.toLowerCase().includes(product.toLowerCase())) return readable;
  return `${product} · ${readable}`;
}

/** The busiest places of the window, most visitors first, at most `n`. */
export function topPlaces(places: LivePlace[], n = 3): LivePlace[] {
  return [...places].sort((a, b) => b.visitors - a.visitors || placeLabel(a).localeCompare(placeLabel(b))).slice(0, n);
}

/** The people online grouped by city, as places: the live page's top places when it shows Now. */
export function placesOfVisitors(visitors: LiveVisitor[]): LivePlace[] {
  const by = new Map<string, LivePlace>();
  for (const v of visitors) {
    if (!v.country && (v.lat == null || v.lon == null)) continue;
    const key = cityKey(v);
    const had = by.get(key);
    if (had) had.visitors += 1;
    else by.set(key, { key: `${v.country ?? ''}|${v.city ?? ''}|${v.lat ?? ''}|${v.lon ?? ''}`, country: v.country, city: v.city, lat: v.lat, lon: v.lon, visitors: 1 });
  }
  return [...by.values()];
}

/** The newest purchases of a list of events, at most `n`. */
export function latestPurchases(events: LiveEvent[], n = 5): LiveEvent[] {
  return events.filter((e) => e.kind === 'payment').sort((a, b) => b.ts - a.ts).slice(0, n);
}

/** How many purchases a window had: the server's count per currency, added up. */
export const purchaseCount = (revenue: LiveRevenue[]): number => revenue.reduce((n, r) => n + r.payments, 0);

/** One city on the globe: a place of the window, the visitors online there now and the purchases made from it. */
export interface Spot {
  title: string;
  visitors: number;
  online: number;
  purchases: number;
  /** The purchases' money per currency, formatted, largest first: "$98", "$98 + €20". */
  money: string | null;
}

const cityKey = (p: { country?: string | null; city?: string | null }) => `${p.country ?? ''}|${(p.city ?? '').toLowerCase()}`;

/**
 * What a hovered or tapped marker says: its city, the visitors the window had there, who is online there now and what
 * was bought from there. `id` is a place key, a visitor id or an event key, as the globe hands it over; null when it
 * is none of them.
 */
export function spotOf(id: string, data: { places: LivePlace[]; visitors: LiveVisitor[]; events: LiveEvent[] }): Spot | null {
  const at = data.places.find((p) => p.key === id) ?? data.visitors.find((v) => v.id === id) ?? data.events.find((e) => e.key === id);
  if (!at) return null;
  const key = cityKey(at);
  const place = data.places.filter((p) => cityKey(p) === key).reduce((n, p) => n + p.visitors, 0);
  const online = data.visitors.filter((v) => cityKey(v) === key).length;
  const bought = data.events.filter((e) => e.kind === 'payment' && cityKey(e) === key);
  const by = new Map<string, number>();
  for (const e of bought) if (e.amount != null && e.currency) by.set(e.currency, (by.get(e.currency) ?? 0) + e.amount);
  const money = [...by]
    .sort((a, b) => b[1] - a[1])
    .map(([currency, amount]) => eventAmount({ amount, currency } as LiveEvent))
    .filter(Boolean)
    .join(' + ');
  // A visitor online now who is not in the window's places yet (the places refresh less often) still counts once.
  return { title: placeLabel(at), visitors: Math.max(place, online), online, purchases: bought.length, money: money || null };
}

/**
 * The hover card's lines for a spot: visitors (and who is online), then the purchases in teal. `windowText` null means
 * the globe shows who is online now only, so the first line counts them alone.
 */
export function spotLines(s: Spot, windowText: string | null = 'in 24 hours'): { text: string; tone: 'muted' | 'money' }[] {
  const lines: { text: string; tone: 'muted' | 'money' }[] = [];
  const seen = `${plural(s.visitors, 'visitor', 'visitors')} ${windowText}`;
  if (windowText === null) lines.push({ text: `${fmtNumber(s.online)} online now`, tone: 'muted' });
  else lines.push({ text: s.online > 0 ? `${seen}, ${fmtNumber(s.online)} online now` : seen, tone: 'muted' });
  if (s.purchases > 0) lines.push({ text: `${plural(s.purchases, 'purchase', 'purchases')}${s.money ? `, ${s.money}` : ''}`, tone: 'money' });
  return lines;
}

/** What a screen reader hears in place of the globe: the counts, the top places and the newest purchase. */
export function globeSummary({ online, visitors, purchases, places, latest, windowText = 'in the last 24 hours' }: { online: number; visitors: number; purchases: number; places: LivePlace[]; latest: LiveEvent | null; windowText?: string }): string {
  const parts = [online > 0 ? `${plural(online, 'person', 'people')} online now.` : 'Nobody online now.'];
  parts.push(`${windowText[0].toUpperCase()}${windowText.slice(1)}: ${plural(visitors, 'visitor', 'visitors')} and ${purchases > 0 ? plural(purchases, 'purchase', 'purchases') : 'no purchases'}.`);
  if (places.length) {
    const named = places.map((p) => `${placeLabel(p)} (${fmtNumber(p.visitors)})`);
    const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0];
    parts.push(`Most visitors came from ${list}.`);
  }
  if (latest) parts.push(`Newest purchase: ${eventAmount(latest) ?? 'a purchase'} from ${placeLabel(latest)}.`);
  return parts.join(' ');
}
