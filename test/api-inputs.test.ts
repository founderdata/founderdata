// What the read API, the MCP tools, the payments API and the event endpoint do with input they cannot answer (UX round
// 1, kai F1, F3 to F7, F9, F11, F12, F14, F16; priya P24): a 400 that names the parameter instead of an answer to
// another question, the paging of a cut answer, and the tools a key's scopes open.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryError } from '../src/worker/agent-api';
import { eventError } from '../src/worker/collect';
import { namesFile } from '../src/worker/http-errors';
import { checkArgs } from '../src/worker/mcp-kit';
import { fit, pageAfterCut } from '../src/worker/mcp';
import { paymentFieldError } from '../src/worker/payments';
import { resetShareCachesForTests } from '../src/worker/share';
import { startWorker, type TestWorker } from './helpers/worker';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/129 Safari/537.36';
const NOW = Date.UTC(2026, 10, 21, 12);
const q = (s: string) => queryError(new URL(`https://fd.example/api/v1/stats/overview?${s}`), NOW);

describe('read parameters (queryError)', () => {
  it('refuses a day that is not one, from after to and from in the future', () => {
    expect(q('from=2026-13-45&to=2026-11-10')).toBe('from 2026-13-45 is not a day in the calendar');
    expect(q('from=2026-02-30')).toBe('from 2026-02-30 is not a day in the calendar');
    expect(q('to=11/10/2026')).toMatch(/^to is a day as YYYY-MM-DD/);
    expect(q('from=2026-11-20&to=2026-11-01')).toMatch(/^from 2026-11-20 is after to 2026-11-01/);
    expect(q('from=2026-11-30')).toMatch(/^from 2026-11-30 is in the future/);
    // Today in a timezone ahead of UTC is not the future, and a to after today ends the range now.
    expect(q('from=2026-11-22')).toBeNull();
    expect(q('from=2026-11-01&to=2026-12-31')).toBeNull();
    expect(q('period=bad')).toMatch(/^period is one of today, yesterday/);
  });

  it('refuses filters that are not an object of known keys with text values, naming the keys', () => {
    expect(q('filters=garbage')).toMatch(/^filters is a JSON object such as \{"country":"DE"\}\. Keys: channel, source/);
    expect(q(`filters=${encodeURIComponent('["country"]')}`)).toMatch(/^filters is a JSON object/);
    expect(q(`filters=${encodeURIComponent('{"zzz":"x"}')}`)).toMatch(/^filters has an unknown key zzz\. Keys: .*prop:<name>$/);
    expect(q(`filters=${encodeURIComponent('{"country":1}')}`)).toBe('Each filter value is text, such as {"country":"DE"}. Not text: country');
    expect(q(`filters=${encodeURIComponent('{"country":"US","prop:plan":"pro","page":""}')}`)).toBeNull();
  });

  it('refuses limits, offsets, granularities and timezones that are not ones', () => {
    expect(q('limit=abc')).toBe('limit is a whole number of at least 1');
    expect(q('limit=0')).toBe('limit is a whole number of at least 1');
    expect(q('limit=-3')).toBe('limit is a whole number of at least 1');
    expect(queryError(new URL('https://fd.example/api/v1/ai-answers?limit=0'), NOW)).toBeNull();
    expect(q('offset=-1')).toBe('offset is a whole number of at least 0');
    expect(q('granularity=zzz')).toBe('granularity is one of hour, day, week, month');
    expect(q('tz=Mars/Olympus')).toBe('tz is a timezone such as Europe/Berlin, not Mars/Olympus');
    expect(q('limit=50&offset=100&granularity=week&tz=Europe/Berlin')).toBeNull();
  });
});

describe('MCP arguments (checkArgs)', () => {
  const schema = {
    type: 'object',
    properties: {
      report: { type: 'string', enum: ['onboarding', 'paywall'] },
      limit: { type: 'integer', minimum: 1, maximum: 500 },
      offset: { type: 'integer', minimum: 0 },
      from: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
      filters: { type: 'object', additionalProperties: { type: 'string' } },
      due: { type: 'boolean' },
    },
    required: ['report'],
  };
  it('refuses what the schema refuses, by name', () => {
    expect(checkArgs(schema, {})).toBe('report is required: one of onboarding, paywall');
    expect(checkArgs(schema, { report: 'zzz' })).toBe('report is one of onboarding, paywall');
    expect(checkArgs(schema, { report: 'paywall', limit: 0 })).toBe('limit is a whole number from 1 to 500');
    expect(checkArgs(schema, { report: 'paywall', limit: -3 })).toBe('limit is a whole number from 1 to 500');
    expect(checkArgs(schema, { report: 'paywall', limit: 'ten' })).toBe('limit is a whole number from 1 to 500');
    expect(checkArgs(schema, { report: 'paywall', offset: -1 })).toBe('offset is a whole number of at least 0');
    expect(checkArgs(schema, { report: 'paywall', from: '2026-13-45' })).toBe('from 2026-13-45 is not a day in the calendar');
    expect(checkArgs(schema, { report: 'paywall', filters: 'source=x' })).toMatch(/^filters is an object such as \{"country":"DE"\}, not text/);
    expect(checkArgs(schema, { report: 'paywall', filters: { country: 1 } })).toMatch(/^Each value of filters is text/);
    expect(checkArgs(schema, { report: 'paywall', due: 'maybe' })).toBe('due is true or false');
  });
  it('turns a number or true/false sent as text into the value', () => {
    const a: Record<string, unknown> = { report: 'paywall', limit: '50', due: 'true' };
    expect(checkArgs(schema, a)).toBeNull();
    expect(a).toEqual({ report: 'paywall', limit: 50, due: true });
  });
});

describe('a cut answer pages on from the rows it kept (kai F1)', () => {
  const rows = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `pay_${from + i}`, note: 'x'.repeat(700) }));
  it('points next_offset at the first row left out, also on the last page', () => {
    // 162 rows of about 720 characters: the page of all of them keeps 81, and next_offset is 81, not null.
    const all = fit({ rows: rows(162), next_offset: null }, 60_000, undefined, pageAfterCut({ limit: 162 }));
    const kept = (all.value as any).rows.length;
    expect(kept).toBe(81);
    expect((all.value as any).next_offset).toBe(81);
    expect((all.value as any).trimmed).toMatch(/next_offset is 81: call again with offset 81/);
    // A page of 100 from offset 200 that keeps 50 goes on at 250, not 300.
    const page = fit({ rows: rows(100, 200), next_offset: 300 }, 60_000, undefined, pageAfterCut({ offset: 200, limit: 100 }));
    expect((page.value as any).next_offset).toBe(200 + (page.value as any).rows.length);
  });
  it('leaves an answer that fits, and one without next_offset, as they are', () => {
    expect(fit({ rows: rows(3), next_offset: null }, 60_000, undefined, pageAfterCut({})).value).toEqual({ rows: rows(3), next_offset: null });
    const plain = fit({ rows: rows(162) }, 60_000, 'Lower the limit.', pageAfterCut({}));
    expect(plain.value).not.toHaveProperty('next_offset');
    expect((plain.value as any).trimmed).toMatch(/Lower the limit\.$/);
  });
});

describe('event and payment fields', () => {
  const ev = { w: 'SITE_ID_1', t: 'pageview', u: 'https://acme.example/' };
  it('names the field an event gets wrong', () => {
    expect(eventError(null)).toMatch(/^The body is a JSON object/);
    expect(eventError({ ...ev, w: 'x' })).toMatch(/^w is the site id/);
    expect(eventError({ ...ev, t: 'click' })).toBe('t is one of pageview, goal, outbound, ping, identify, survey');
    expect(eventError({ ...ev, vid: 'abc' })).toMatch(/^vid is 8 to 64/);
    expect(eventError({ ...ev, vid: 'visitor-0001' })).toMatch(/^sid is 8 to 64/);
    expect(eventError({ ...ev, u: '/pricing' })).toMatch(/^u is the full page URL/);
    expect(eventError({ ...ev, t: 'goal' })).toBe('n is the goal name, and a goal needs one. The server keeps its first 64 characters');
    expect(eventError({ ...ev, t: 'outbound', n: ' ' })).toMatch(/^n is the link the visitor left by/);
    expect(eventError({ ...ev, t: 'goal', n: 'signup', vid: 'visitor-0001', sid: 'session-0001' })).toBeNull();
  });
  it('names the payment field that would be stored wrong', () => {
    const pay = { transaction_id: 'tx_1', amount: 29.99 };
    expect(paymentFieldError({ ...pay, amount: -5 })).toMatch(/^amount is negative/);
    expect(paymentFieldError({ ...pay, amount: -5, refunded: true })).toBeNull();
    expect(paymentFieldError({ ...pay, currency: 'ZZZ' })).toMatch(/^currency ZZZ is not an ISO 4217 code/);
    expect(paymentFieldError({ ...pay, currency: 'eur' })).toBeNull();
    expect(paymentFieldError({ ...pay, currency: '' })).toBeNull();
    expect(paymentFieldError({ ...pay, timestamp: 'yesterday' })).toMatch(/^timestamp is an ISO 8601 time/);
    expect(paymentFieldError({ ...pay, timestamp: 1763726400000 })).toMatch(/^timestamp is an ISO 8601 time/);
    expect(paymentFieldError({ ...pay, timestamp: '2026-11-20T14:30:00Z' })).toBeNull();
  });
  it('tells a missing file from a dashboard page', () => {
    for (const p of ['/robots.txt', '/llms-full.txt', '/.well-known/mcp.json', '/assets/index-old.js', '/wp-login.php']) expect(namesFile(p), p).toBe(true);
    for (const p of ['/', '/site/abc', '/site/abc/content/page/docs/guide.pdf', '/share/tok', '/mail', '/index.html']) expect(namesFile(p), p).toBe(false);
  });
});

describe('the routes', () => {
  let w: TestWorker;
  let site: any;
  let full = '';
  let reader = '';

  beforeAll(async () => {
    // The assets as Cloudflare serves them: the files they have, and the dashboard page for any other path.
    const ASSETS = {
      fetch: async (req: Request) =>
        new URL(req.url).pathname === '/llms.txt'
          ? new Response('# FounderData', { headers: { 'content-type': 'text/plain' } })
          : new Response('<!doctype html>dashboard', { headers: { 'content-type': 'text/html; charset=utf-8' } }),
    };
    w = await startWorker({ ASSETS } as any);
    site = await w.createSite({ domain: 'inputs.example.com', currency: 'USD' });
    full = (await w.admin('/api/v1/keys', { method: 'POST', json: { name: 'full', scopes: ['read', 'read:revenue', 'notes:write', 'payments:write'], sites: [site.id] } })).body.key;
    reader = (await w.admin('/api/v1/keys', { method: 'POST', json: { name: 'reader', scopes: ['read'], sites: [site.id] } })).body.key;
  });
  afterAll(() => w?.dispose());

  const get = (path: string, key = full) => w.fetch(path, { headers: { authorization: `Bearer ${key}`, cookie: '' } });
  let n = 0;
  const rpc = async (method: string, params: unknown, key = full) =>
    (await (await w.fetch('/mcp', { method: 'POST', headers: { authorization: `Bearer ${key}`, cookie: '', 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) })).json<any>()).result;

  it('answers 400 naming the parameter on /api/v1 and the CSV export (kai F3, F4, F11; priya P24)', async () => {
    resetShareCachesForTests();
    const bad = async (path: string, key = full) => {
      const res = await get(path, key);
      expect(res.status, path).toBe(400);
      return (await res.json<any>()).error as string;
    };
    expect(await bad(`/api/v1/stats/overview?site=${site.id}&from=2026-13-45&to=2026-11-10`)).toBe('from 2026-13-45 is not a day in the calendar');
    expect(await bad(`/api/v1/stats/overview?site=${site.id}&from=2026-11-20&to=2026-11-01`)).toMatch(/^from 2026-11-20 is after to 2026-11-01/);
    expect(await bad(`/api/v1/stats/overview?site=${site.id}&filters=${encodeURIComponent('{"zzz":"x"}')}`)).toMatch(/^filters has an unknown key zzz/);
    expect(await bad(`/api/v1/stats/timeseries?site=${site.id}&granularity=zzz`)).toBe('granularity is one of hour, day, week, month');
    expect(await bad(`/api/v1/customers?site=${site.id}&limit=abc`)).toBe('limit is a whole number of at least 1');
    expect((await get(`/api/v1/stats/overview?site=${site.id}&filters=${encodeURIComponent('{"country":"US"}')}`)).status).toBe(200);
    const csv = await w.admin(`/api/sites/${site.id}/export/payments.csv?period=bad`);
    expect(csv.status).toBe(400);
    expect(csv.body.error).toMatch(/^period is one of/);
  });

  it('answers 405 with Allow for a route called with another method (kai F14)', async () => {
    const res = await w.fetch(`/api/v1/stats/overview?site=${site.id}`, { method: 'POST', headers: { authorization: `Bearer ${full}`, cookie: '' } });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET');
    expect((await res.json<any>()).error).toBe('/api/v1/stats/overview takes GET, not POST.');
    // A route that takes the method, and an unknown path, answer as before.
    expect((await w.fetch(`/api/v1/payments?site=${site.id}`, { method: 'GET', headers: { authorization: `Bearer ${full}`, cookie: '' } })).status).toBe(405);
    expect((await get(`/api/v1/no-such-route?site=${site.id}`)).status).toBe(404);
  });

  it('answers 404 for a file that does not exist, not the dashboard (kai F16)', async () => {
    for (const p of ['/robots.txt', '/llms-full.txt', '/.well-known/mcp.json']) expect((await w.fetch(p, { headers: { cookie: '' } })).status, p).toBe(404);
    // A file that exists, and a dashboard page, come from the assets as before.
    expect(await (await w.fetch('/llms.txt', { headers: { cookie: '' } })).text()).toBe('# FounderData');
    expect(await (await w.fetch('/site/abc/content/page/notes.txt', { headers: { cookie: '' } })).text()).toBe('<!doctype html>dashboard');
  });

  it('refuses a payment that would count wrong, by field (kai F5)', async () => {
    const pay = async (json: Record<string, unknown>) => {
      const res = await w.fetch(`/api/v1/payments?site=${site.id}`, { method: 'POST', headers: { authorization: `Bearer ${full}`, cookie: '', 'content-type': 'application/json' }, body: JSON.stringify(json) });
      return { status: res.status, body: await res.json<any>() };
    };
    for (const json of [{ amount: -5 }, { amount: 5, currency: 'ZZZ' }, { amount: 5, timestamp: 'yesterday' }]) {
      const r = await pay({ transaction_id: 'tx_bad', ...json });
      expect(r.status, JSON.stringify(json)).toBe(400);
      expect(r.body.error).toMatch(/^(amount|currency|timestamp) /);
    }
    expect(await w.db.prepare("SELECT COUNT(*) AS n FROM payments WHERE id LIKE '%tx_bad%'").first('n')).toBe(0);
    expect((await pay({ transaction_id: 'tx_ok', amount: 29.99 })).status).toBe(200);
  });

  it('says why an event is refused, and still takes the tracker\'s (kai F7)', async () => {
    const send = async (body: string) => {
      const res = await w.fetch('/api/event', { method: 'POST', headers: { 'user-agent': UA, 'content-type': 'text/plain' }, body });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    };
    expect(await send('{bad')).toEqual({ status: 400, body: { error: 'The body is not JSON' } });
    const ev = { w: site.id, u: 'https://inputs.example.com/pricing', vid: 'visitor-0001', sid: 'session-0001' };
    expect(await send(JSON.stringify({ ...ev, t: 'goal' }))).toEqual({ status: 400, body: { error: 'n is the goal name, and a goal needs one. The server keeps its first 64 characters' } });
    expect((await send(JSON.stringify({ ...ev, t: 'pageview', w: 'nosuchsite1' }))).status).toBe(404);
    const other = await send(JSON.stringify({ ...ev, t: 'pageview', u: 'https://elsewhere.example/' }));
    expect(other).toEqual({ status: 403, body: { error: "u is not on this site's domain, inputs.example.com, or one of its subdomains" } });
    // 202, with the tracker config in Pro when the site records visits.
    expect((await send(JSON.stringify({ ...ev, t: 'pageview' }))).status).toBe(202);
    expect((await send(JSON.stringify({ ...ev, t: 'goal', n: 'signup' }))).status).toBe(202);
    // Cookieless: no ids in, the server's ids out.
    const anon = await send(JSON.stringify({ w: site.id, t: 'pageview', u: 'https://inputs.example.com/' }));
    expect(anon.status).toBe(202);
    expect(anon.body).toMatchObject({ vid: expect.any(String), sid: expect.any(String) });
    await w.flush();
  });

  it('lists the tools a key can run, and refuses arguments the schema refuses (kai F6, F9, F11)', async () => {
    const names = async (key: string) => ((await rpc('tools/list', {}, key)).tools as any[]).map((t) => t.name);
    const mine = await names(full);
    const read = await names(reader);
    expect(mine).toEqual(expect.arrayContaining(['whoami', 'get_overview', 'get_customers', 'add_note']));
    expect(read).toContain('get_overview');
    expect(read).not.toContain('get_customers');
    expect(read).not.toContain('add_note');
    expect(read.length).toBeLessThan(mine.length);
    const notesOnly = (await w.admin('/api/v1/keys', { method: 'POST', json: { name: 'notes', scopes: ['notes:write'], sites: [site.id] } })).body.key;
    expect((await names(notesOnly)).sort()).toEqual(['add_note', 'whoami', ...(mine.includes('review_change') ? ['review_change'] : [])].sort());
    // A tool left out still answers, with the scope it needs.
    const refused = await rpc('tools/call', { name: 'get_customers', arguments: {} }, reader);
    expect(refused.isError).toBe(true);
    expect(refused.content[0].text).toMatch(/read:revenue/);

    const text = async (name: string, args: Record<string, unknown>) => (await rpc('tools/call', { name, arguments: args })).content[0].text as string;
    // An argument the schema refuses reads like one the route refuses (round 2, kai N9d).
    expect(await text('get_breakdown', { dim: 'source', limit: 0 })).toBe('get_breakdown failed (400): limit is a whole number from 1 to 500. Fix the argument named above and call again.');
    expect(await text('get_customers', { limit: 'ten' })).toBe('get_customers failed (400): limit is a whole number from 1 to 1000. Fix the argument named above and call again.');
    expect(await text('get_overview', { filters: 'source=x' })).toMatch(/^get_overview failed \(400\): filters is an object such as/);
    expect(await text('get_overview', { from: '2026-11-30', to: '2026-11-01' })).toBe(
      'get_overview failed (400): from 2026-11-30 is after to 2026-11-01. Send the earlier day as from. Fix the argument named above and call again.',
    );
    expect(await text('get_overview', { filters: { zzz: 'x' } })).toMatch(/^get_overview failed \(400\): filters has an unknown key zzz\. Keys: /);
  });
});
