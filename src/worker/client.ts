import { CLIENT_HEADER, CLIENT_HEADER_MAX, PROXY_HEADER, VISITOR_TEXT_MAX, type ProxiedVisitor } from '../shared/proxy';
import type { Env } from './env';
import { clientIp } from './identity';
import { passwordsMatch } from './lib/crypto';

// Who sent a tracker event, decided once per request. Three sources, in this order:
//
// 1. The signed proxy (src/proxy/worker.ts, `npm run proxy`). The request carries PROXY_SECRET and the visitor's
//    address, location and network as Cloudflare saw them at the proxy. A wrong or missing secret is refused, so a
//    misconfigured proxy fails loudly instead of storing the proxy's own address for every visitor.
// 2. TRUST_FORWARDED_FOR, for a rewrite on a host that sets X-Forwarded-For and x-vercel-ip-* (Vercel). Any client can
//    write those headers, so the switch is for deployments where every event comes through that rewrite.
// 3. Cloudflare itself: CF-Connecting-IP and request.cf, which the client can't set.

export interface Geo {
  country: string | null;
  region: string | null;
  city: string | null;
  /** Rounded to one decimal (coarseCoord), about 11 km; null when the lookup has none. Read by GET /api/live. */
  lat?: number | null;
  lon?: number | null;
}

/** Where the facts about the visitor came from. GET /api/proxy-check answers it. */
export type Via = 'proxy' | 'forwarded' | 'cloudflare';

export interface Client {
  via: Via;
  /** For the cookieless id hash only, never stored. */
  ip: string;
  geo: Geo;
  /** The visitor's network, for the datacenter flag; null when a rewrite hid it. */
  asn: number | null;
}

export type ClientResult = { ok: true; client: Client } | { ok: false; error: string };

export const PROXY_ERRORS = {
  noSecret: 'This Worker has no PROXY_SECRET, so it does not trust the proxy. Run npm run proxy again.',
  wrongSecret: "The proxy's secret does not match PROXY_SECRET on the Worker. Run npm run proxy again.",
  badClient: 'The proxy sent no valid x-founderdata-client header. Run npm run proxy again to deploy the current proxy.',
  noAddress:
    'Cloudflare gave the proxy no visitor address (CF-Connecting-IP). Turn off the "Remove visitor IP headers" managed transform, or the transform rule that removes the header, in the zone of the proxy\'s hostname.',
} as const;

export function clientOf(req: Request, env: Pick<Env, 'PROXY_SECRET' | 'TRUST_FORWARDED_FOR'>): ClientResult {
  const h = req.headers;
  const header = (name: string) => h.get(name) ?? undefined;
  const given = h.get(PROXY_HEADER);
  if (given !== null) return proxied(given, h.get(CLIENT_HEADER), env.PROXY_SECRET?.trim());
  const cf = cfOf(req);
  if (trustsForwardedFor(env.TRUST_FORWARDED_FOR)) {
    const first = h.get('x-forwarded-for')?.split(',')[0]?.trim();
    const direct = h.get('cf-connecting-ip')?.trim();
    const vercel = vercelGeo(header);
    // A proxy put the visitor's address first in X-Forwarded-For, or set its own location headers: the network
    // Cloudflare saw is the proxy's, not the visitor's.
    const forwarded = !!(first && direct && first !== direct) || !!(h.get('x-vercel-ip-country') || h.get('x-vercel-forwarded-for'));
    return {
      ok: true,
      client: { via: forwarded ? 'forwarded' : 'cloudflare', ip: first || direct || '', geo: vercel ?? cfGeoOf(req), asn: forwarded ? null : asnOf(cf?.asn) },
    };
  }
  return { ok: true, client: { via: 'cloudflare', ip: clientIp(header), geo: cfGeoOf(req), asn: asnOf(cf?.asn) } };
}

/** TRUST_FORWARDED_FOR is on: "1", "true", "on" or "yes". */
export function trustsForwardedFor(value: string | undefined): boolean {
  return /^(1|true|on|yes)$/i.test(value?.trim() ?? '');
}

function proxied(given: string, raw: string | null, secret: string | undefined): ClientResult {
  if (!secret) return { ok: false, error: PROXY_ERRORS.noSecret };
  if (!passwordsMatch(given, secret)) return { ok: false, error: PROXY_ERRORS.wrongSecret };
  const v = parseVisitor(raw);
  if (!v) return { ok: false, error: PROXY_ERRORS.badClient };
  if (!v.ip) return { ok: false, error: PROXY_ERRORS.noAddress };
  return {
    ok: true,
    client: { via: 'proxy', ip: v.ip, geo: { country: v.country, region: v.region, city: v.city, lat: coarseCoord(v.lat, 90), lon: coarseCoord(v.lon, 180) }, asn: v.asn },
  };
}

/** The x-founderdata-client header, or null when it is missing or any field has the wrong type or length. `ip` is empty when the proxy got none. */
function parseVisitor(raw: string | null): ProxiedVisitor | null {
  if (!raw || raw.length > CLIENT_HEADER_MAX) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const isText = (x: unknown) => x == null || (typeof x === 'string' && Array.from(x).length <= VISITOR_TEXT_MAX);
  const isNumber = (x: unknown) => x == null || (typeof x === 'number' && Number.isFinite(x));
  if (typeof o.ip !== 'string' || o.ip.length > 64) return null;
  if (![o.country, o.region, o.city].every(isText) || !isNumber(o.lat) || !isNumber(o.lon)) return null;
  if (!(o.asn == null || Number.isInteger(o.asn))) return null;
  const text = (x: unknown) => (x as string | null | undefined) || null;
  return {
    ip: o.ip,
    country: text(o.country),
    region: text(o.region),
    city: text(o.city),
    lat: (o.lat as number | null | undefined) ?? null,
    lon: (o.lon as number | null | undefined) ?? null,
    asn: (o.asn as number | null | undefined) ?? null,
  };
}

const cfOf = (req: Request) => (req as { cf?: IncomingRequestCfProperties }).cf;

function asnOf(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return v != null && v !== '' && Number.isInteger(n) ? n : null;
}

/** Vercel's location headers, or null without x-vercel-ip-country. */
function vercelGeo(header: (name: string) => string | undefined): Geo | null {
  const h = (n: string) => {
    const v = header(n);
    try {
      return v ? decodeURIComponent(v) : null;
    } catch {
      return v ?? null;
    }
  };
  if (!h('x-vercel-ip-country')) return null;
  return {
    country: h('x-vercel-ip-country'),
    region: h('x-vercel-ip-country-region'),
    city: h('x-vercel-ip-city'),
    lat: coarseCoord(h('x-vercel-ip-latitude'), 90),
    lon: coarseCoord(h('x-vercel-ip-longitude'), 180),
  };
}

/** Location from Cloudflare's request.cf only. The app API uses this: apps post directly, never through a proxy. */
export function cfGeoOf(req: Request): Geo {
  const cf = cfOf(req);
  return {
    country: (cf?.country as string) ?? null,
    region: (cf?.region as string) ?? null,
    city: (cf?.city as string) ?? null,
    lat: coarseCoord(cf?.latitude, 90),
    lon: coarseCoord(cf?.longitude, 180),
  };
}

/**
 * A latitude or longitude from the IP lookup, rounded to one decimal (about 11 km), so the stored point is never finer
 * than the city name stored beside it (docs/PRIVACY.md). Null for anything that is not a number in range.
 */
export function coarseCoord(v: unknown, max: number): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || Math.abs(n) > max) return null;
  // 0 rather than -0, so JSON and SQLite agree.
  return Math.round(n * 10) / 10 || 0;
}
