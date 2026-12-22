// The tracker proxy on stats.<your domain> (src/proxy/worker.ts) and how the FounderData Worker trusts it
// (src/worker/client.ts, docs/GUIDE.md "Serve the tracker from your own domain").
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { proxy, type ProxyEnv } from '../src/proxy/worker';
import { app } from '../src/worker/index';
import { CLIENT_HEADER, CLIENT_HEADER_MAX, PROXY_HEADER, type ProxiedVisitor } from '../src/shared/proxy';
import { startWorker, type TestWorker } from './helpers/worker';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const SECRET = 'test-proxy-secret-0123456789abcdef';
const ORIGIN = 'https://founderdata.example.com';
const ENV: ProxyEnv = { ORIGIN, PROXY_SECRET: SECRET };

/** A request as Cloudflare hands it to a Worker, with request.cf. */
function cfRequest(url: string, init: RequestInit, cf: Record<string, unknown>) {
  const req = new Request(url, init);
  Object.defineProperty(req, 'cf', { value: cf });
  return req;
}

/** A fake upstream that records what the proxy sent and answers `answer`. */
function recorder(answer = (_url: string) => new Response('ok', { status: 202, headers: { 'access-control-allow-origin': '*' } })) {
  const sent: { url: string; method: string; headers: Headers; body: string; redirect?: string }[] = [];
  const upstream = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    sent.push({
      url: String(input),
      method: init.method ?? 'GET',
      headers: new Headers(init.headers),
      body: init.body ? await new Response(init.body).text() : '',
      redirect: init.redirect,
    });
    return answer(String(input));
  }) as typeof fetch;
  return { sent, upstream };
}

const visitorIn = (headers: Headers) => JSON.parse(decodeURIComponent(headers.get(CLIENT_HEADER)!)) as ProxiedVisitor;

describe('the proxy Worker', () => {
  const visitorCf = { country: 'DE', region: 'Berlin', city: 'Berlin', latitude: '52.52437', longitude: '13.41053', asn: 3320 };

  it('forwards an event with the secret and the visitor, without cookies or made-up founderdata headers', async () => {
    const { sent, upstream } = recorder();
    const body = JSON.stringify({ w: 'site1234', t: 'pageview', u: 'https://acme.example/' });
    const req = cfRequest(
      'https://stats.acme.example/api/event',
      {
        method: 'POST',
        body,
        headers: {
          'user-agent': UA,
          'accept-language': 'de-DE,de;q=0.9',
          origin: 'https://acme.example',
          referer: 'https://acme.example/account?token=abc',
          'content-type': 'text/plain',
          cookie: 'session=abc',
          'cf-connecting-ip': '198.51.100.7',
          [PROXY_HEADER]: 'guess',
          [CLIENT_HEADER]: encodeURIComponent(JSON.stringify({ ip: '1.1.1.1', country: 'KP' })),
          'x-founderdata-other': 'x',
        },
      },
      visitorCf,
    );
    const res = await proxy(req, ENV, upstream);
    expect(res.status).toBe(202);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(sent).toHaveLength(1);
    const [s] = sent;
    expect(s).toMatchObject({ url: `${ORIGIN}/api/event`, method: 'POST', body, redirect: 'manual' });
    expect(s.headers.get('user-agent')).toBe(UA);
    expect(s.headers.get('accept-language')).toBe('de-DE,de;q=0.9');
    expect(s.headers.get('origin')).toBe('https://acme.example');
    expect(s.headers.get('content-type')).toBe('text/plain');
    expect(s.headers.get('cookie')).toBeNull();
    expect(s.headers.get('referer')).toBeNull();
    expect(s.headers.get('x-founderdata-other')).toBeNull();
    expect(s.headers.get(PROXY_HEADER)).toBe(SECRET);
    expect(visitorIn(s.headers)).toEqual({ ip: '198.51.100.7', country: 'DE', region: 'Berlin', city: 'Berlin', lat: 52.52437, lon: 13.41053, asn: 3320 });
  });

  it('forwards the scripts and the Pro routes with their query, and the CORS preflight', async () => {
    const { sent, upstream } = recorder(
      (url) => new Response('ok', { status: 202, headers: { 'content-type': new URL(url).pathname.startsWith('/js/') ? 'text/javascript; charset=utf-8' : 'application/json' } }),
    );
    const at = (path: string, method = 'GET') => proxy(cfRequest(`https://stats.acme.example${path}`, { method, body: method === 'POST' ? 'x' : undefined }, {}), ENV, upstream);
    for (const p of ['/js/script.js', '/js/replay.js?v=3', '/js/survey.js', '/js/map.js', '/api/surveys/site1234', '/api/map/site1234?p=%2F', '/api/proxy-check']) {
      expect((await at(p)).status).toBe(202);
    }
    expect((await at('/api/rec/site1234?s=abc&n=0', 'POST')).status).toBe(202);
    expect((await at('/api/event', 'OPTIONS')).status).toBe(202);
    expect(sent.map((s) => `${s.method} ${s.url.slice(ORIGIN.length)}`)).toEqual([
      'GET /js/script.js',
      'GET /js/replay.js?v=3',
      'GET /js/survey.js',
      'GET /js/map.js',
      'GET /api/surveys/site1234',
      'GET /api/map/site1234?p=%2F',
      'GET /api/proxy-check',
      'POST /api/rec/site1234?s=abc&n=0',
      'OPTIONS /api/event',
    ]);
    // Without Cloudflare's facts, the visitor's fields are null rather than missing.
    expect(visitorIn(sent[0].headers)).toEqual({ ip: '', country: null, region: null, city: null, lat: null, lon: null, asn: null });
  });

  it('answers 404 for a script FounderData answers with a page, as core does for the Pro scripts', async () => {
    // Core's assets answer a file they lack with the dashboard page (single-page fallback), 200 text/html.
    const page = () => new Response('<!doctype html><html><title>FounderData</title></html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    const { upstream } = recorder(page);
    for (const p of ['/js/replay.js', '/js/survey.js', '/js/map.js', '/js/script.js']) {
      const res = await proxy(cfRequest(`https://stats.acme.example${p}`, { method: 'GET' }, {}), ENV, upstream);
      expect(res.status, p).toBe(404);
      expect(await res.text(), p).not.toContain('<html');
    }
    const js = recorder(() => new Response('/*! tracker */', { status: 200, headers: { 'content-type': 'text/javascript; charset=utf-8' } }));
    const script = await proxy(cfRequest('https://stats.acme.example/js/replay.js', { method: 'GET' }, {}), ENV, js.upstream);
    expect(script.status).toBe(200);
    expect(await script.text()).toBe('/*! tracker */');
  });

  it('passes on a 304 for a script the browser already has, with or without a content type', async () => {
    const notModified = recorder(() => new Response(null, { status: 304, headers: { etag: '"v1"' } }));
    const res = await proxy(cfRequest('https://stats.acme.example/js/script.js', { method: 'GET', headers: { 'if-none-match': '"v1"' } }, {}), ENV, notModified.upstream);
    expect(res.status).toBe(304);
    expect(res.headers.get('etag')).toBe('"v1"');
  });

  it('answers 502 with a plain message when FounderData does not answer', async () => {
    const down = (async () => {
      throw new TypeError('Network connection lost.');
    }) as typeof fetch;
    for (const [path, method] of [
      ['/js/script.js', 'GET'],
      ['/api/event', 'POST'],
    ]) {
      const res = await proxy(cfRequest(`https://stats.acme.example${path}`, { method, body: method === 'POST' ? '{}' : undefined }, {}), ENV, down);
      expect(res.status, path).toBe(502);
      expect(await res.text()).toMatch(/FounderData did not answer/);
    }
  });

  it('answers 404 for the dashboard, its API and any other method, without asking FounderData', async () => {
    const { sent, upstream } = recorder();
    const at = (path: string, method = 'GET') => proxy(cfRequest(`https://stats.acme.example${path}`, { method }, {}), ENV, upstream);
    for (const [path, method] of [
      ['/', 'GET'],
      ['/settings', 'GET'],
      ['/api/sites', 'GET'],
      ['/api/auth/login', 'POST'],
      ['/api/live', 'GET'],
      ['/api/v1/stats/overview', 'GET'],
      ['/mcp', 'POST'],
      ['/js/other.js', 'GET'],
      ['/api/event', 'GET'],
      ['/api/event/extra', 'POST'],
      ['/api/rec/a/b', 'POST'],
      ['/api/proxy-check', 'POST'],
    ]) {
      expect((await at(path, method)).status, `${method} ${path}`).toBe(404);
    }
    expect(sent).toEqual([]);
  });
});

describe('the FounderData Worker behind the proxy', () => {
  let w: TestWorker;
  let site: any;
  /** What the FounderData Worker sees: the proxy's own address and network, here an AWS host. */
  const proxyHop = { 'cf-connecting-ip': '3.3.3.3' };
  const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as any;

  /** A browser request to stats.acme.example, through the proxy, into the Worker under test. */
  const viaProxy = (path: string, init: RequestInit, visitor: { ip?: string; cf: Record<string, unknown> }, secret = SECRET) => {
    const upstream = (async (input: RequestInfo | URL, fwd: RequestInit = {}) => {
      const headers = new Headers(fwd.headers);
      for (const [k, v] of Object.entries(proxyHop)) headers.set(k, v);
      const body = fwd.body ? await new Response(fwd.body).text() : undefined;
      return app.fetch(cfRequest(String(input), { method: fwd.method, headers, body }, { asn: 16509, country: 'US', city: 'Ashburn' }), w.env as any, ctx);
    }) as typeof fetch;
    const req = cfRequest(`https://stats.acme.example${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), ...(visitor.ip === undefined ? {} : { 'cf-connecting-ip': visitor.ip }) } }, visitor.cf);
    return proxy(req, { ORIGIN, PROXY_SECRET: secret }, upstream);
  };
  const pageview = (visitor: { ip?: string; cf: Record<string, unknown> }, secret?: string) =>
    viaProxy(
      '/api/event',
      { method: 'POST', body: JSON.stringify({ w: site.id, t: 'pageview', u: `https://${site.domain}/` }), headers: { 'user-agent': UA, 'content-type': 'text/plain' } },
      visitor,
      secret,
    );
  const sessionOf = (vid: string) => w.db.prepare('SELECT country, region, city, lat, lon, datacenter FROM sessions WHERE site_id = ? AND visitor_id = ?').bind(site.id, vid).first<any>();
  const rows = async () => (await w.db.prepare('SELECT COUNT(*) AS n FROM events WHERE site_id = ?').bind(site.id).first<{ n: number }>())!.n;

  beforeAll(async () => {
    w = await startWorker({ PROXY_SECRET: SECRET });
    site = await w.createSite({ domain: 'acme.example', remember_visitors: 0, record_visits: 0 });
  });
  afterAll(() => w.dispose());

  it("gives each visitor their own id, location and network, not the proxy's", async () => {
    const berlin = { ip: '198.51.100.7', cf: { country: 'DE', region: 'Berlin', city: 'Berlin', latitude: '52.52437', longitude: '13.41053', asn: 3320 } };
    const lyon = { ip: '203.0.113.9', cf: { country: 'FR', region: 'Auvergne-Rhône-Alpes', city: 'Lyon', latitude: '45.764', longitude: '4.8357', asn: 3215 } };
    const a = await pageview(berlin);
    const b = await pageview(lyon);
    expect(a.status).toBe(202);
    expect(b.status).toBe(202);
    const va = (await a.json<any>()).vid;
    const vb = (await b.json<any>()).vid;
    expect(va).not.toBe(vb);
    // The same visitor again: the same id.
    expect((await (await pageview(berlin)).json<any>()).vid).toBe(va);
    expect(await sessionOf(va)).toEqual({ country: 'DE', region: 'Berlin', city: 'Berlin', lat: 52.5, lon: 13.4, datacenter: 0 });
    expect(await sessionOf(vb)).toEqual({ country: 'FR', region: 'Auvergne-Rhône-Alpes', city: 'Lyon', lat: 45.8, lon: 4.8, datacenter: 0 });
  });

  it("flags a visitor on a hosting network by the visitor's network, whatever the proxy's is", async () => {
    const res = await pageview({ ip: '18.0.0.1', cf: { country: 'US', asn: 16509 } });
    const { vid } = await res.json<any>();
    expect((await sessionOf(vid)).datacenter).toBe(1);
  });

  it('keeps a long place name of any script, cut to 100 whole characters', async () => {
    // 𠀋 is one character in two UTF-16 units and 4 UTF-8 bytes: 12 characters once escaped for the header.
    const wide = '𠀋'.repeat(150);
    const res = await pageview({ ip: '198.51.100.31', cf: { country: wide, region: `a${wide}`, city: wide, asn: 3320 } });
    expect(res.status).toBe(202);
    const { vid } = await res.json<any>();
    expect(await sessionOf(vid)).toMatchObject({ country: '𠀋'.repeat(100), region: `a${'𠀋'.repeat(99)}`, city: '𠀋'.repeat(100) });
  });

  it('refuses a wrong secret with 403 and stores nothing', async () => {
    const before = await rows();
    const res = await pageview({ ip: '198.51.100.70', cf: { country: 'DE' } }, 'not-the-secret');
    expect(res.status).toBe(403);
    expect((await res.json<any>()).error).toMatch(/does not match PROXY_SECRET/);
    expect(await rows()).toBe(before);
  });

  it('refuses a proxy when the Worker has no PROXY_SECRET, and a malformed visitor header', async () => {
    const before = await rows();
    const direct = (headers: Record<string, string>) =>
      w.fetch('/api/event', { method: 'POST', json: { w: site.id, t: 'pageview', u: `https://${site.domain}/` }, headers: { 'user-agent': UA, ...proxyHop, ...headers } });
    const good = encodeURIComponent(JSON.stringify({ ip: '198.51.100.8', country: 'DE', region: null, city: null, lat: null, lon: null, asn: null }));
    for (const bad of [
      undefined,
      'not json',
      encodeURIComponent('[]'),
      encodeURIComponent(JSON.stringify({ country: 'DE' })),
      encodeURIComponent(JSON.stringify({ ip: 'x'.repeat(65) })),
      encodeURIComponent(JSON.stringify({ ip: '198.51.100.8', country: 7 })),
      encodeURIComponent(JSON.stringify({ ip: '198.51.100.8', city: 'x'.repeat(101) })),
      encodeURIComponent(JSON.stringify({ ip: '198.51.100.8', city: '𠀋'.repeat(101) })),
      encodeURIComponent(JSON.stringify({ ip: '198.51.100.8' })) + '%20'.repeat(Math.ceil(CLIENT_HEADER_MAX / 3)),
      encodeURIComponent(JSON.stringify({ ip: '198.51.100.8', lat: '52.5' })),
      encodeURIComponent(JSON.stringify({ ip: '198.51.100.8', asn: 1.5 })),
      '%E0%A4%A',
    ]) {
      const res = await direct({ [PROXY_HEADER]: SECRET, ...(bad === undefined ? {} : { [CLIENT_HEADER]: bad }) });
      expect(res.status, String(bad)).toBe(403);
      expect((await res.json<any>()).error).toMatch(/x-founderdata-client/);
    }
    delete w.env.PROXY_SECRET;
    try {
      const res = await direct({ [PROXY_HEADER]: SECRET, [CLIENT_HEADER]: good });
      expect(res.status).toBe(403);
      expect((await res.json<any>()).error).toMatch(/no PROXY_SECRET/);
    } finally {
      w.env.PROXY_SECRET = SECRET;
    }
    expect(await rows()).toBe(before);
  });

  it("names the zone's transform when Cloudflare gave the proxy no visitor address, and stores nothing", async () => {
    const before = await rows();
    // "Remove visitor IP headers" on the proxy's zone removes CF-Connecting-IP before the proxy runs.
    const removed = { cf: { country: 'DE' } };
    for (const res of [await pageview(removed), await viaProxy('/api/proxy-check', { method: 'GET' }, removed)]) {
      expect(res.status).toBe(403);
      expect((await res.json<any>()).error).toMatch(/CF-Connecting-IP.*Remove visitor IP headers/);
    }
    expect(await rows()).toBe(before);
  });

  it('ignores the visitor header without the secret, so a scraper cannot pick its id or location', async () => {
    const send = (ip: string, country: string) =>
      w
        .fetch('/api/event', {
          method: 'POST',
          json: { w: site.id, t: 'pageview', u: `https://${site.domain}/` },
          headers: { 'user-agent': UA, 'cf-connecting-ip': '192.0.2.44', [CLIENT_HEADER]: encodeURIComponent(JSON.stringify({ ip, country, asn: null })) },
        })
        .then((r) => r.json<any>());
    const a = await send('198.51.100.1', 'KP');
    const b = await send('198.51.100.2', 'IR');
    expect(a.vid).toBe(b.vid);
    expect((await sessionOf(a.vid)).country).toBeNull();
  });

  it('answers /api/proxy-check with where the visitor facts came from, and no address', async () => {
    const check = (headers: Record<string, string>, cf: Record<string, unknown> = {}) =>
      Promise.resolve(app.fetch(cfRequest('http://localhost/api/proxy-check', { headers }, cf), w.env as any, ctx));

    const proxied = await viaProxy('/api/proxy-check', { method: 'GET' }, { ip: '198.51.100.7', cf: { country: 'DE' } });
    expect(proxied.status).toBe(200);
    expect(proxied.headers.get('cache-control')).toBe('no-store');
    expect(await proxied.json()).toEqual({ via: 'proxy', country: 'DE' });

    expect(await (await check({ 'cf-connecting-ip': '198.51.100.7' }, { country: 'NL' })).json()).toEqual({ via: 'cloudflare', country: 'NL' });

    const wrong = await viaProxy('/api/proxy-check', { method: 'GET' }, { ip: '198.51.100.7', cf: {} }, 'not-the-secret');
    expect(wrong.status).toBe(403);
    expect(JSON.stringify(await wrong.json())).not.toContain('198.51.100.7');

    w.env.TRUST_FORWARDED_FOR = '1';
    try {
      const fwd = await check({ 'cf-connecting-ip': '3.3.3.3', 'x-forwarded-for': '198.51.100.7, 3.3.3.3', 'x-vercel-ip-country': 'SE' });
      expect(await fwd.json()).toEqual({ via: 'forwarded', country: 'SE' });
    } finally {
      delete w.env.TRUST_FORWARDED_FOR;
    }
  });

  it("does not let a page on another site read a visitor's country from /api/proxy-check (no CORS)", async () => {
    const origin = { origin: 'https://other.example' };
    for (const res of [
      await viaProxy('/api/proxy-check', { method: 'GET', headers: origin }, { ip: '198.51.100.7', cf: { country: 'DE' } }),
      await Promise.resolve(app.fetch(cfRequest('http://localhost/api/proxy-check', { headers: { ...origin, 'cf-connecting-ip': '198.51.100.7' } }, { country: 'NL' }), w.env as any, ctx)),
    ]) {
      expect(res.status).toBe(200);
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      expect(Object.keys(await res.json()).sort()).toEqual(['country', 'via']);
    }
  });

  it('lets a page on the site read the answers through the proxy (CORS)', async () => {
    const pre = await viaProxy('/api/event', { method: 'OPTIONS', headers: { origin: 'https://acme.example', 'access-control-request-method': 'POST' } }, { ip: '198.51.100.7', cf: {} });
    expect(pre.status).toBeLessThan(300);
    expect(pre.headers.get('access-control-allow-origin')).toBe('*');
    expect(pre.headers.get('access-control-allow-methods')).toContain('POST');
    const res = await pageview({ ip: '198.51.100.99', cf: {} });
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });
});
