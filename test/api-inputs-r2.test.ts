// Inputs the API answered with a wrong 200 after round 1 (UX round 2, kai N1 to N9, F12, F14): to without from, the
// owner's routes, impossible days inside ISO times, payments dated ahead, period all, the period before, argument errors
// in MCP, definitions by topic, 401 texts and the webhook URL mask.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryError, rangeError } from '../src/worker/agent-api';
import { maskUrl } from '../src/worker/alerts';
import { hasCalendarDay } from '../src/worker/lib/time';
import { paymentFieldError } from '../src/worker/payments';
import { resetShareCachesForTests } from '../src/worker/share';
import { startWorker, type TestWorker } from './helpers/worker';

const NOW = Date.UTC(2026, 10, 21, 12);
const DAY = 86_400_000;

describe('ranges', () => {
  it('refuses to without from on a read, and keeps it for DELETE /api/v1/spend', () => {
    const url = (s: string) => new URL(`https://fd.example/api/v1/stats/overview?${s}`);
    expect(queryError(url('to=2026-11-05'), NOW)).toMatch(/^to needs from/);
    expect(queryError(new URL('https://fd.example/api/v1/spend?channel=tiktok&to=2026-11-05'), NOW, 'DELETE')).toBeNull();
    expect(queryError(url('from=2026-11-01&to=2026-11-05'), NOW)).toBeNull();
    expect(rangeError('2026-11-20', '2026-11-01', NOW)).toMatch(/^from 2026-11-20 is after to 2026-11-01/);
    expect(rangeError('2030-01-01', '2030-01-05', NOW)).toMatch(/^from 2030-01-01 is in the future/);
    expect(rangeError('2026-13-45', undefined, NOW)).toBe('from 2026-13-45 is not a day in the calendar');
    expect(rangeError(undefined, undefined, NOW)).toBeNull();
  });
});

describe('ISO times', () => {
  it('finds a day that is not in the calendar at the start of a time', () => {
    expect(hasCalendarDay('2026-02-30T10:00:00Z')).toBe(false);
    expect(hasCalendarDay('2026-04-31')).toBe(false);
    expect(hasCalendarDay('2028-02-29T00:00:00+01:00')).toBe(true);
    expect(hasCalendarDay('2026-11-20T14:30:00Z')).toBe(true);
    expect(hasCalendarDay('Fri, 20 Nov 2026 14:30:00 GMT')).toBe(true);
  });

  it('refuses a payment on a day that is not one, or more than a day ahead', () => {
    const pay = { transaction_id: 'tx_1', amount: 29.99 };
    expect(paymentFieldError({ ...pay, timestamp: '2026-02-30T10:00:00Z' }, NOW)).toBe('timestamp 2026-02-30T10:00:00Z has a day that is not in the calendar');
    expect(paymentFieldError({ ...pay, timestamp: '2030-01-01T00:00:00Z' }, NOW)).toMatch(/^timestamp is more than one day ahead of now/);
    expect(paymentFieldError({ ...pay, timestamp: new Date(NOW + 20 * 3_600_000).toISOString() }, NOW)).toBeNull();
  });
});

describe('webhook URL mask', () => {
  it('shows the host once and the end of a long path only', () => {
    expect(maskUrl('https://hooks.slack.com/services/T000/B000/secretpart1234')).toBe('hooks.slack.com/••••1234');
    expect(maskUrl('http://localhost:9/x')).toBe('localhost:9/••••');
    expect(maskUrl('https://hooks.example.com/abcd')).toBe('hooks.example.com/••••');
    expect(maskUrl('not a url')).toBe('••••');
  });
});

describe('the routes', () => {
  let w: TestWorker;
  let site: any;
  let full = '';
  let n = 0;

  beforeAll(async () => {
    w = await startWorker();
    site = await w.createSite({ domain: 'inputs-r2.example.com', currency: 'USD' });
    full = (await w.admin('/api/v1/keys', { method: 'POST', json: { name: 'full', scopes: ['read', 'read:revenue', 'notes:write', 'payments:write'], sites: [site.id] } })).body.key;
  });
  afterAll(() => w?.dispose());

  const get = (path: string, auth: string | null = `Bearer ${full}`) => w.fetch(path, { headers: { ...(auth === null ? {} : { authorization: auth }), cookie: '' } });
  const post = (path: string, json: unknown) =>
    w.fetch(path, { method: 'POST', headers: { authorization: `Bearer ${full}`, cookie: '', 'content-type': 'application/json' }, body: JSON.stringify(json) });
  const rpc = async (method: string, params: unknown) =>
    (await (await w.fetch('/mcp', { method: 'POST', headers: { authorization: `Bearer ${full}`, cookie: '', 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) })).json<any>()).result;

  it('answers the owner routes with the 400s of /api/v1 (kai N6)', async () => {
    const owner = (q: string) => w.admin(`/api/sites/${site.id}/overview?${q}`);
    for (const [q, error] of [
      ['period=custom&from=2026-13-45&to=2026-11-01', /^from 2026-13-45 is not a day in the calendar/],
      ['period=custom&from=2026-11-20&to=2026-11-01', /^from 2026-11-20 is after to 2026-11-01/],
      ['filters=garbage', /^filters is a JSON object/],
      ['to=2026-11-05', /^to needs from/],
    ] as const) {
      const res = await owner(q);
      expect(res.status, q).toBe(400);
      expect(res.body.error, q).toMatch(error);
    }
    // What the dashboard sends still answers.
    const days = new Date(Date.now() - 3 * DAY).toISOString().slice(0, 10);
    for (const q of ['period=30d', `period=custom&from=${days}&to=${days}`, `period=7d&filters=${encodeURIComponent('{"country":"US","prop:plan":"pro"}')}`]) {
      expect((await owner(q)).status, q).toBe(200);
    }
    expect((await w.admin(`/api/sites/${site.id}/breakdown?period=30d&dim=source&limit=10`)).status).toBe(200);
  });

  it('starts period all at the first recorded day, not the day the site was added (kai N5)', async () => {
    const at = Date.now() - 40 * DAY;
    expect((await post(`/api/v1/payments?site=${site.id}`, { transaction_id: 'tx_old', amount: 297, timestamp: new Date(at).toISOString() })).status).toBe(200);
    resetShareCachesForTests();
    const all = await (await get(`/api/v1/stats/overview?site=${site.id}&period=all`)).json<any>();
    expect(Date.parse(all.from)).toBeLessThanOrEqual(at);
    expect(all.revenue).toBe(29700);
    const owner = await w.admin(`/api/sites/${site.id}/overview?period=all`);
    expect(owner.status).toBe(200);
    expect(owner.body.range.from).toBeLessThanOrEqual(at);
  });

  it('compares with the same days before, from a midnight and for the same length (kai F12)', async () => {
    resetShareCachesForTests();
    const o = await (await get(`/api/v1/stats/overview?site=${site.id}&period=30d`)).json<any>();
    expect(Date.parse(o.from) - Date.parse(o.previous_from)).toBe(30 * DAY);
    expect(Date.parse(o.previous_to) - Date.parse(o.previous_from)).toBe(Date.parse(o.to) - Date.parse(o.from));
    expect(Date.parse(o.previous_to)).toBeLessThanOrEqual(Date.parse(o.from));
    // A finished range ends its period before at its own start.
    const y = await (await get(`/api/v1/stats/overview?site=${site.id}&period=yesterday`)).json<any>();
    expect(y.previous_to).toBe(y.from);
  });

  it('refuses ISO times on a day that is not one in notes and payments (kai N4)', async () => {
    const note = await post(`/api/v1/notes?site=${site.id}`, { text: 'Rolled over', timestamp: '2026-02-30T10:00:00Z' });
    expect(note.status).toBe(400);
    expect((await note.json<any>()).error).toBe('timestamp 2026-02-30T10:00:00Z has a day that is not in the calendar');
    const pay = await post(`/api/v1/payments?site=${site.id}`, { transaction_id: 'tx_ahead', amount: 5, timestamp: '2030-01-01T00:00:00Z' });
    expect(pay.status).toBe(400);
  });

  it('names an MCP argument error like a route error (kai N9d)', async () => {
    const r = await rpc('tools/call', { name: 'get_overview', arguments: { from: '2026-02-30', to: '2026-03-02' } });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe('get_overview failed (400): from 2026-02-30 is not a day in the calendar. Fix the argument named above and call again.');
  });

  it('answers definitions by topic (kai N8)', async () => {
    const one = await (await get(`/api/v1/definitions?site=${site.id}&topic=money,revenue`)).json<any>();
    expect(Object.keys(one.definitions)).toEqual(['money', 'revenue']);
    expect(one.topics).toContain('attribution');
    expect(one.currency).toBe('USD');
    const bad = await get(`/api/v1/definitions?site=${site.id}&topic=nope`);
    expect(bad.status).toBe(400);
    expect((await bad.json<any>()).error).toMatch(/^topic nope is not a definition\. Topics: money, /);
    const tool = await rpc('tools/call', { name: 'get_definitions', arguments: { topic: 'money' } });
    expect(Object.keys(tool.structuredContent.definitions)).toEqual(['money']);
    const all = await (await get(`/api/v1/definitions?site=${site.id}`)).json<any>();
    expect(Object.keys(all.definitions).length).toBeGreaterThan(10);
    expect(all.topics).toBeUndefined();
  });

  it('tells a missing, a malformed and an unknown key apart (kai F14)', async () => {
    const error = async (auth: string | null) => {
      const res = await get(`/api/v1/stats/overview?site=${site.id}`, auth);
      expect(res.status).toBe(401);
      return (await res.json<any>()).error as string;
    };
    expect(await error(null)).toMatch(/^Send an API key with the read scope/);
    expect(await error('Token abc')).toMatch(/^The Authorization header holds no FounderData key/);
    expect(await error(`Bearer fdk_${'0'.repeat(48)}`)).toMatch(/^This API key does not exist, expired or was revoked/);
    expect(await error(`Bearer ${site.api_key}`)).toMatch(/^The site API key \(rt_\.\.\.\) can't do this/);
  });
});
