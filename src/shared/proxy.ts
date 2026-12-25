// The contract between the proxy Worker on stats.<your domain> (src/proxy/worker.ts) and the FounderData Worker
// (src/worker/client.ts). docs/GUIDE.md, "Serve the tracker from your own domain", explains the setup.

/**
 * Carries PROXY_SECRET. The FounderData Worker reads the visitor header only when this one matches its own secret.
 * "secret" is in the name because Cloudflare redacts such headers in Tail Workers.
 */
export const PROXY_HEADER = 'x-founderdata-proxy-secret';

/** The visitor as Cloudflare saw it at the proxy: encodeURIComponent(JSON.stringify(ProxiedVisitor)). */
export const CLIENT_HEADER = 'x-founderdata-client';

/** The longest `country`, `region` or `city` the proxy sends, in characters (Unicode code points, not UTF-16 units). */
export const VISITOR_TEXT_MAX = 100;

/**
 * The longest CLIENT_HEADER the FounderData Worker reads. Escaped, a character takes at most 12 (a 4-byte UTF-8
 * character is %XX four times), so the three texts take up to 3600. The rest of the object takes about 320 with a
 * 64-character ip and the longest numbers; 512 covers it.
 */
export const CLIENT_HEADER_MAX = 3 * VISITOR_TEXT_MAX * 12 + 512;

/** What the proxy knows about the visitor: CF-Connecting-IP and request.cf. null when Cloudflare gave none. */
export interface ProxiedVisitor {
  ip: string;
  country: string | null;
  region: string | null;
  city: string | null;
  lat: number | null;
  lon: number | null;
  asn: number | null;
}
