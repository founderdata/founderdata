// The contract between the proxy Worker on stats.<your domain> (src/proxy/worker.ts) and the FounderData Worker
// (src/worker/client.ts). docs/GUIDE.md, "Serve the tracker from your own domain", explains the setup.

/** Carries PROXY_SECRET. The FounderData Worker reads the visitor header only when this one matches its own secret. */
export const PROXY_HEADER = 'x-founderdata-proxy';

/** The visitor as Cloudflare saw it at the proxy: encodeURIComponent(JSON.stringify(ProxiedVisitor)). */
export const CLIENT_HEADER = 'x-founderdata-client';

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
