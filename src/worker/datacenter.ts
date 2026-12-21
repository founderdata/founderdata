// Visits from hosting networks (docs/GUIDE.md, "Datacenter visits"). A browser with a normal user agent that runs on a
// cloud server is almost always a bot: an uptime check, a scraper, a headless browser, an AI agent. Cloudflare names the
// network of every request (request.cf.asn) on every plan, so the flag costs nothing to read and rides on the session row.
//
// The list keeps to networks that rent servers. It leaves out networks that carry people: iCloud Private Relay and
// Cloudflare WARP (Cloudflare, Akamai, Fastly), consumer VPNs, and mobile and home ISPs.

/** Autonomous system numbers of hosting networks, with the name shown in docs. */
export const DATACENTER_ASNS: ReadonlyMap<number, string> = new Map([
  [16509, 'Amazon AWS'],
  [14618, 'Amazon AWS'],
  [396982, 'Google Cloud'],
  [8075, 'Microsoft Azure'],
  [14061, 'DigitalOcean'],
  [24940, 'Hetzner'],
  [213230, 'Hetzner Cloud'],
  [16276, 'OVHcloud'],
  [63949, 'Linode (Akamai Cloud)'],
  [31898, 'Oracle Cloud'],
  [20473, 'Vultr'],
  [51167, 'Contabo'],
  [12876, 'Scaleway'],
  [45102, 'Alibaba Cloud'],
  [132203, 'Tencent Cloud'],
  [60781, 'Leaseweb'],
]);

/**
 * 1 when the request came straight from a hosting network, else 0. A request that a proxy forwarded (the tracker served
 * through your own domain, docs/GUIDE.md "Proxy the script") has the proxy's network, often AWS, so it is not flagged
 * when the first X-Forwarded-For address differs from the address Cloudflare saw. Any client can write those headers, so
 * they count only with TRUST_FORWARDED_FOR on (`trustForwarded`), the same rule as the cookieless id.
 */
export function datacenterOf(asn: unknown, header: (name: string) => string | undefined, trustForwarded = false): 0 | 1 {
  const n = typeof asn === 'number' ? asn : Number(asn);
  if (!Number.isInteger(n) || !DATACENTER_ASNS.has(n)) return 0;
  if (!trustForwarded) return 1;
  const cf = header('cf-connecting-ip')?.trim();
  const first = header('x-forwarded-for')?.split(',')[0]?.trim();
  if (first && cf && first !== cf) return 0;
  // A proxy's own geo headers mean the same.
  if (header('x-vercel-ip-country') || header('x-vercel-forwarded-for')) return 0;
  return 1;
}

/**
 * Session property `build_channel` of an app build that is not the App Store release (docs/APP-API.md, "Test builds").
 * Sessions with one of these never count, so device tests stay out of every report; a build_channel filter or
 * `testBuilds` brings them back. Sessions without the property count, as they did before apps sent it.
 */
export const TEST_BUILD_CHANNELS: readonly string[] = ['debug', 'testflight'];
const TEST_LIST = TEST_BUILD_CHANNELS.map((c) => `'${c}'`).join(', ');

/** What the counting rule reads from a site: its datacenter switch and, for test builds, whether it has an app. */
export type CountedSite = { show_datacenter?: number | null; app_bundle_id: string | null };

export interface CountedOpts {
  /** Count sessions of debug and TestFlight builds too: Drop-off's include_test=1, or a build_channel filter. */
  testBuilds?: boolean;
}

/** SQL that is true for a session row `alias` whose build is a test build. Web sessions never have the property. */
export const testBuildSql = (alias: string) => `json_extract(${alias}.props, '$.build_channel') IN (${TEST_LIST})`;

/** ` AND` SQL that keeps a session row `alias` unless it is a test build: no props, no build_channel or a NULL row pass. */
export const notTestBuildSql = (alias: string) => ` AND COALESCE(json_extract(${alias}.props, '$.build_channel'), '') NOT IN (${TEST_LIST})`;

/**
 * SQL that keeps the sessions `alias` a site counts: datacenter visits only with show_datacenter on, and no session of
 * a debug or TestFlight build. Only a site with an app can have those, so a web site's SQL does not change.
 */
export const countedSql = (site: CountedSite, alias = 's', opts: CountedOpts = {}) =>
  (site.show_datacenter ? '' : ` AND ${alias}.datacenter = 0`) +
  (site.app_bundle_id && !opts.testBuilds ? notTestBuildSql(alias) : '');

/**
 * The same rule for event rows `alias` (events: page views, screens, goals), which copy the datacenter flag but not
 * the session's properties: for a site with an app, an event counts when its session is not a test build. That reads
 * one session row per event, so only app sites pay it.
 */
export const countedEventsSql = (site: CountedSite, alias = 'e', opts: CountedOpts = {}) =>
  (site.show_datacenter ? '' : ` AND ${alias}.datacenter = 0`) +
  (site.app_bundle_id && !opts.testBuilds
    ? ` AND NOT EXISTS (SELECT 1 FROM sessions tb WHERE tb.site_id = ${alias}.site_id AND tb.id = ${alias}.session_id AND ${testBuildSql('tb')})`
    : '');

/**
 * The same as countedSql for queries over many sites: a site that shows datacenter visits keeps them. The subquery runs
 * once and reads the sites table only. Test builds stay out on every site.
 */
export const countedAllSql = (alias = 's') =>
  ` AND (${alias}.datacenter = 0 OR ${alias}.site_id IN (SELECT id FROM sites WHERE show_datacenter = 1))${notTestBuildSql(alias)}`;
