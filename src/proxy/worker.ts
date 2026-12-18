// The tracker proxy: a Worker on stats.<your domain>, in the site's own Cloudflare account, that serves the tracker
// from there and passes each visitor's address, location and network on to FounderData, signed with PROXY_SECRET.
// `npm run proxy` deploys it (scripts/proxy.mjs); docs/GUIDE.md, "Serve the tracker from your own domain", explains it.
// Wrangler bundles this file on its own. It imports nothing but the header contract, and it logs and stores nothing.
import { CLIENT_HEADER, PROXY_HEADER, VISITOR_TEXT_MAX, type ProxiedVisitor } from '../shared/proxy';

export interface ProxyEnv {
  /** The FounderData address, such as https://founderdata.example.com. */
  ORIGIN: string;
  PROXY_SECRET: string;
}

/**
 * What the proxy passes on, by path and method. Everything else answers 404, so the dashboard and its API never show
 * on stats.<your domain>. The replay, survey and map routes and scripts exist only in FounderData Pro. Core answers
 * those routes with 404, but answers a script it lacks with the dashboard page (the assets' single-page fallback), so a
 * `script` route passes on only an answer that is JavaScript and answers 404 otherwise.
 */
export const ROUTES: ReadonlyArray<{ path: RegExp; methods: readonly string[]; script?: true }> = [
  { path: /^\/js\/(script|replay|survey|map)\.js$/, methods: ['GET'], script: true },
  { path: /^\/api\/event$/, methods: ['POST', 'OPTIONS'] },
  { path: /^\/api\/rec\/[^/]+$/, methods: ['POST', 'OPTIONS'] },
  { path: /^\/api\/surveys\/[^/]+$/, methods: ['GET', 'OPTIONS'] },
  { path: /^\/api\/map\/[^/]+$/, methods: ['GET', 'OPTIONS'] },
  { path: /^\/api\/proxy-check$/, methods: ['GET'] },
];

/** The browser headers these routes read. Cookies, and any x-founderdata-* header a client made up, stay behind. */
const PASSED = [
  'user-agent',
  'accept-language',
  'origin',
  'referer',
  'content-type',
  'access-control-request-method',
  'access-control-request-headers',
  'if-none-match',
  'if-modified-since',
];

export async function proxy(request: Request, env: ProxyEnv, upstream: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const route = ROUTES.find((r) => r.path.test(url.pathname));
  if (!route?.methods.includes(request.method)) return new Response('Not found', { status: 404 });
  if (!env.ORIGIN || !env.PROXY_SECRET) return new Response('The proxy has no ORIGIN or PROXY_SECRET. Run npm run proxy again.', { status: 500 });
  const headers = new Headers();
  for (const name of PASSED) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  headers.set(PROXY_HEADER, env.PROXY_SECRET);
  headers.set(CLIENT_HEADER, encodeURIComponent(JSON.stringify(visitorOf(request))));
  const body = request.method === 'POST' ? request.body : null;
  // The answer goes back as it is, streamed: status, body and the CORS headers FounderData set.
  let answer: Response;
  try {
    answer = await upstream(env.ORIGIN.replace(/\/+$/, '') + url.pathname + url.search, { method: request.method, headers, body, redirect: 'manual' });
  } catch {
    return new Response("FounderData did not answer. Check that it is up and that the proxy's ORIGIN is its address.", { status: 502 });
  }
  // A 304 has no body and may have no content type: the browser keeps the script it already has.
  if (route.script && answer.status !== 304 && !/javascript/i.test(answer.headers.get('content-type') ?? '')) {
    await answer.body?.cancel();
    return new Response('Not found', { status: 404 });
  }
  return answer;
}

/** The visitor as Cloudflare saw it here: CF-Connecting-IP and request.cf. */
function visitorOf(request: Request): ProxiedVisitor {
  const cf = (request as { cf?: IncomingRequestCfProperties }).cf;
  // Cut by character, so a character outside the BMP, two UTF-16 units, is never split in half.
  const text = (v: unknown) => (typeof v === 'string' && v ? Array.from(v).slice(0, VISITOR_TEXT_MAX).join('') : null);
  // request.cf gives latitude and longitude as text.
  const number = (v: unknown) => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const asn = number(cf?.asn);
  return {
    ip: request.headers.get('cf-connecting-ip') ?? '',
    country: text(cf?.country),
    region: text(cf?.region),
    city: text(cf?.city),
    lat: number(cf?.latitude),
    lon: number(cf?.longitude),
    asn: asn !== null && Number.isInteger(asn) ? asn : null,
  };
}

export default { fetch: (request, env) => proxy(request, env) } satisfies ExportedHandler<ProxyEnv>;
