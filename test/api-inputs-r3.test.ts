// Inputs and texts the API still got wrong after round 2 (UX round 3, kai N3, N4, N6, N8): a value outside a
// parameter's list answered the default, Home's period all started at the oldest site, /mcp and /api/v1/keys gave one
// 401 text, and three MCP messages were off. The period before a finished range is in core.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetShareCachesForTests } from '../src/worker/share';
import { startWorker, type TestWorker } from './helpers/worker';

const DAY = 86_400_000;

describe('round 3 inputs', () => {
  let w: TestWorker;
  let site: any;
  let full = '';
  let n = 0;

  beforeAll(async () => {
    w = await startWorker();
    site = await w.createSite({ domain: 'inputs-r3.example.com', currency: 'USD' });
    full = (await w.admin('/api/v1/keys', { method: 'POST', json: { name: 'full', scopes: ['read', 'read:revenue', 'payments:write'], sites: [site.id] } })).body.key;
  });
  afterAll(() => w?.dispose());
  beforeEach(() => resetShareCachesForTests());

  const get = (path: string, auth: string | null = `Bearer ${full}`) => w.fetch(path, { headers: { ...(auth === null ? {} : { authorization: auth }), cookie: '' } });
  const mcp = async (body: unknown, auth: string | null = `Bearer ${full}`) =>
    w.fetch('/mcp', { method: 'POST', headers: { ...(auth === null ? {} : { authorization: auth }), cookie: '', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const rpc = async (method: string, params?: unknown) => (await mcp({ jsonrpc: '2.0', id: ++n, method, ...(params === undefined ? {} : { params }) })).json<any>();

  it('answers 400 with the list for a value outside it, and keeps the values that are in it (kai N4)', async () => {
    const bad = async (path: string, error: string) => {
      const res = await get(path);
      expect(res.status, path).toBe(400);
      expect((await res.json<any>()).error, path).toBe(error);
    };
    await bad(`/api/v1/stats/breakdown?site=${site.id}&dim=source&model=zz`, 'model is one of last, first');
    await bad(`/api/v1/notes?site=${site.id}&due=maybe`, 'due is one of true, false');
    for (const path of [
      `/api/v1/stats/breakdown?site=${site.id}&dim=source&model=first`,
      `/api/v1/stats/breakdown?site=${site.id}&dim=source`,
      `/api/v1/notes?site=${site.id}&due=true`,
      `/api/v1/notes?site=${site.id}&due=false`,
      `/api/v1/notes?site=${site.id}`,
    ]) {
      expect((await get(path)).status, path).toBe(200);
    }
    // The dashboard's own route takes the same model values.
    expect((await w.admin(`/api/sites/${site.id}/breakdown?period=30d&dim=source&model=first`)).status).toBe(200);
  });

  it("starts Home's period all at the first recorded day of any site (kai N3)", async () => {
    const at = Date.now() - 40 * DAY;
    const pay = await w.fetch(`/api/v1/payments?site=${site.id}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${full}`, cookie: '', 'content-type': 'application/json' },
      body: JSON.stringify({ transaction_id: 'tx_r3_old', amount: 49, timestamp: new Date(at).toISOString() }),
    });
    expect(pay.status).toBe(200);
    const home = await w.admin('/api/home?period=all');
    expect(home.status).toBe(200);
    expect(home.body.range.from).toBeLessThanOrEqual(at);
    expect(home.body.range.from).toBeGreaterThan(at - DAY);
  });

  it('gives /mcp the four 401 texts of /api/v1 (kai N6)', async () => {
    const error = async (auth: string | null) => {
      const res = await mcp({ jsonrpc: '2.0', id: ++n, method: 'tools/list' }, auth);
      expect(res.status).toBe(401);
      return (await res.json<any>()).error.message as string;
    };
    expect(await error(null)).toBe('Send an API key: Authorization: Bearer fdk_... (Settings, Agents)');
    expect(await error('Bearer abc')).toMatch(/^The Authorization header holds no FounderData key/);
    expect(await error(`Bearer fdk_${'0'.repeat(48)}`)).toMatch(/^This API key does not exist, expired or was revoked/);
    expect(await error(`Bearer ${site.api_key}`)).toMatch(/^The site API key \(rt_\.\.\.\) can't do this/);
  });

  it('tells a key on /api/v1/keys that keys take the dashboard login (kai N6)', async () => {
    for (const auth of [`Bearer ${full}`, null]) {
      const res = await get('/api/v1/keys', auth);
      expect(res.status).toBe(401);
      expect((await res.json<any>()).error).toMatch(/^This route takes the dashboard login\. An API key can't list, create or revoke keys\. Sign in/);
    }
    expect((await w.admin('/api/v1/keys')).status).toBe(200);
  });

  it('says whoami takes no arguments and a tools/call needs a name (kai N8)', async () => {
    const who = (await rpc('tools/call', { name: 'whoami', arguments: { extra: 1 } })).result;
    expect(who.isError).toBe(true);
    expect(who.content[0].text).toBe('Unknown argument extra. whoami takes no arguments.');
    for (const params of [undefined, {}, { name: '' }]) {
      expect((await rpc('tools/call', params)).error.message).toBe('name is required. tools/list names the tools.');
    }
    expect((await rpc('tools/call', { name: 'nope' })).error.message).toBe('Unknown tool: nope. tools/list names the tools.');
  });
});
