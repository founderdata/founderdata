// A key kept to one site never writes to a site the call did not name (docs/API.md "API keys"). Every write route and
// every MCP write tool, called with a one-site key that names another site, answers 403 "This key does not cover the
// site ..." as the reads do, and writes no row. The lists below are checked against the app's routes and tools/list,
// so a new write route or tool fails here until it is added and refused.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/worker/index';
import { tools as allTools } from '../src/worker/mcp';
import { resetKeysForTests } from '../src/worker/keys';
import { resetShareCachesForTests } from '../src/worker/share';
import { isPro, itPro } from './helpers/edition';
import { startWorker, type TestWorker } from './helpers/worker';

const OTHER = '{other}';
const OWN = '{own}';

/** Each write route under /api/v1, with a body it takes. `pro`: the route exists in FounderData Pro only. */
const ROUTES: { method: string; path: string; body?: unknown; pro?: true }[] = [
  { method: 'POST', path: '/api/v1/payments', body: { transaction_id: 'tx-site-1', amount: 29.99 } },
  { method: 'DELETE', path: '/api/v1/payments/:transaction_id' },
  { method: 'POST', path: '/api/v1/goals', body: { name: 'signup', visitor_id: 'vid-site-0001' } },
  { method: 'POST', path: '/api/v1/notes', body: { text: 'Raised Pro to $24' } },
  { method: 'POST', path: '/api/v1/notes/:id/review', body: { outcome: 'kept' } },
  { method: 'POST', path: '/api/v1/erase', body: { email: 'someone@example.com' } },
  { method: 'DELETE', path: '/api/v1/visitors/:vid' },
  { method: 'POST', path: '/api/v1/alerts/rules', body: { metric: 'visitors', comparison: 'drops_below', threshold: 10 }, pro: true },
  { method: 'DELETE', path: '/api/v1/alerts/rules/:id', pro: true },
  { method: 'POST', path: '/api/v1/alerts/rules/:id/test', body: {}, pro: true },
  { method: 'POST', path: '/api/v1/spend', body: { rows: [{ day: '2026-11-01', channel: 'google_ads', amount: 1200, currency: 'USD' }] }, pro: true },
  { method: 'DELETE', path: '/api/v1/spend', pro: true },
  { method: 'POST', path: '/api/v1/aso/app-keywords', body: { country: 'us' }, pro: true },
  { method: 'POST', path: '/api/v1/ai-prompts', body: { prompts: ['best habit app'] }, pro: true },
  { method: 'POST', path: '/api/v1/links', body: { targets: [{ url: 'https://blog.example.net/best-habit-apps' }] }, pro: true },
  { method: 'POST', path: '/api/v1/dashboards', body: { name: 'Board' }, pro: true },
  { method: 'PATCH', path: '/api/v1/dashboards/:id', body: { name: 'Board' }, pro: true },
  { method: 'DELETE', path: '/api/v1/dashboards/:id', pro: true },
  { method: 'POST', path: '/api/v1/research', body: { kind: 'decision', title: 'Keep the price' }, pro: true },
  { method: 'POST', path: '/api/v1/ai-answers', body: { answers: [] }, pro: true },
  { method: 'PUT', path: '/api/v1/plan', body: { title: 'Grow' }, pro: true },
  { method: 'POST', path: '/api/v1/plan/tasks', body: { tasks: [{ title: 'Write the post' }] }, pro: true },
  { method: 'POST', path: '/api/v1/plan/sessions', body: { summary: 'Drafted the post', trigger: 'manual' }, pro: true },
  { method: 'POST', path: '/api/v1/plans/:site/sessions', body: { summary: 'Drafted the post', trigger: 'manual' }, pro: true },
  { method: 'POST', path: '/api/v1/plan/reviews', body: { title: 'Week 3', body: 'Steady.' }, pro: true },
  { method: 'POST', path: '/api/v1/ranks/keywords', body: { keywords: ['habit tracker'] }, pro: true },
  { method: 'POST', path: '/api/v1/ranks/keywords/remove', body: { keywords: ['habit tracker'] }, pro: true },
  { method: 'POST', path: '/api/v1/ranks/research', body: { mode: 'domain' }, pro: true },
];

/**
 * Write routes that name no site: keys are managed with the login, query and stripe-check read, and FounderData Pro's
 * mail belongs to the whole deployment. The setup routes take the site in the body, not in ?site=, and check its scope
 * themselves (the test "refuses an install check of another site" below).
 */
const NO_SITE = [/^\/api\/v1\/keys/, /^\/api\/v1\/query$/, /^\/api\/v1\/stripe-check$/, /^\/api\/v1\/mail\//, /^\/api\/v1\/setup\//];

/** Each MCP tool that writes, with arguments it takes. `site` is added per call. */
const TOOLS: { name: string; args: Record<string, unknown>; pro?: true }[] = [
  { name: 'add_note', args: { text: 'Raised Pro to $24' } },
  { name: 'review_change', args: { id: 'note-id', outcome: 'kept' }, pro: true },
  { name: 'add_research', args: { kind: 'decision', title: 'Keep the price' }, pro: true },
  { name: 'alert_rules', args: { action: 'create', metric: 'visitors', comparison: 'drops_below', threshold: 10 }, pro: true },
  { name: 'dashboards', args: { action: 'create', name: 'Board' }, pro: true },
  { name: 'add_ai_prompts', args: { prompts: ['best habit app'] }, pro: true },
  { name: 'link_building', args: { action: 'save', targets: [{ url: 'https://blog.example.net/best-habit-apps' }] }, pro: true },
  { name: 'research_keywords', args: { track: ['habit tracker'] }, pro: true },
  { name: 'update_plan', args: { title: 'Grow' }, pro: true },
  { name: 'update_tasks', args: { tasks: [{ title: 'Write the post' }] }, pro: true },
  { name: 'log_session', args: { summary: 'Drafted the post', trigger: 'manual' }, pro: true },
  { name: 'add_plan_review', args: { title: 'Week 3', body: 'Steady.', from: '2026-11-01', to: '2026-11-07' }, pro: true },
];
/** Write tools that name no site: mail belongs to the whole deployment. */
const NO_SITE_TOOLS = ['mail'];

const WRITE_SCOPES = ['read', 'read:revenue', 'notes:write', 'alerts:write', 'payments:write', 'seo:write', 'aso:write', 'research:write', 'spend:write', 'spend:ai', 'spend:seo', 'dashboards:write'];

describe('a key for one site writes to no other site', () => {
  let w: TestWorker;
  let own: any;
  let other: any;
  let oneSite = '';
  let twoSites = '';
  let n = 0;

  const as = (k: string) => ({ cookie: '', authorization: `Bearer ${k}` });
  const fill = (p: string) => p.replace(':site', other.id).replace(/:[a-z_]+/g, 'x1');
  const send = (k: string, method: string, path: string, body?: unknown) =>
    w.fetch(path, { method, headers: { ...as(k), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const mcp = async (name: string, args: Record<string, unknown>, k = oneSite) => {
    const res = await w.fetch('/mcp', {
      method: 'POST',
      headers: { ...as(k), 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }),
    });
    expect(res.status).toBe(200);
    return (await res.json<any>()).result;
  };
  /** Rows in every table but the keys' usage, so a refused write that stored anything shows. */
  const rows = async () => {
    const { results } = await w.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' AND name <> 'api_keys'").all<{ name: string }>();
    const out: Record<string, number> = {};
    for (const { name } of results) out[name] = (await w.db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).first<{ n: number }>())!.n;
    return out;
  };

  beforeAll(async () => {
    resetKeysForTests();
    resetShareCachesForTests();
    w = await startWorker();
    own = await w.createSite({ domain: 'own.example.com', name: 'Own' });
    other = await w.createSite({ domain: 'other.example.com', name: 'Other' });
    const make = async (name: string, sites: string[]) => {
      const r = await w.admin('/api/v1/keys', { method: 'POST', json: { name, scopes: WRITE_SCOPES, sites } });
      expect(r.status).toBe(200);
      return r.body.key as string;
    };
    oneSite = await make('one-site', [own.id]);
    twoSites = await make('two-sites', [own.id, other.id]);
  }, 120_000);
  afterAll(() => w?.dispose());

  it('lists every write route and write tool of the app', () => {
    const listed = new Set(ROUTES.map((r) => `${r.method} ${r.path}`));
    const writes = app.routes
      .filter((r) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method) && r.path.startsWith('/api/v1/'))
      .map((r) => `${r.method} ${r.path}`)
      .filter((r) => !NO_SITE.some((x) => x.test(r.split(' ')[1])));
    expect([...new Set(writes)].filter((r) => !listed.has(r))).toEqual([]);
    const names = new Set(TOOLS.map((t) => t.name));
    const writeTools = allTools().filter((t) => (t.annotations as { readOnlyHint?: boolean }).readOnlyHint === false && !NO_SITE_TOOLS.includes(t.name));
    expect(writeTools.map((t) => t.name).filter((x) => !names.has(x))).toEqual([]);
  });

  it('answers 403 on every write route that names another site with ?site=, and stores nothing', async () => {
    const before = await rows();
    for (const r of ROUTES) {
      if (r.pro && !isPro) continue;
      const path = fill(r.path);
      const res = await send(oneSite, r.method, path.includes(other.id) ? path : `${path}?site=${other.id}`, r.body);
      const body = await res.json<any>().catch(() => ({}));
      expect({ route: `${r.method} ${r.path}`, status: res.status, error: body.error }).toEqual({ route: `${r.method} ${r.path}`, status: 403, error: expect.stringContaining(`does not cover the site ${other.id}`) });
    }
    expect(await rows()).toEqual(before);
  }, 300_000);

  it('answers 403 when the JSON body names another site with site_id', async () => {
    const before = await rows();
    for (const r of ROUTES) {
      // Dashboards name their sites per widget and refuse site_id as an unknown field (400).
      if ((r.pro && !isPro) || !r.body || r.path.includes(':site') || r.path.includes('/dashboards')) continue;
      const res = await send(oneSite, r.method, fill(r.path), { ...(r.body as object), site_id: other.id });
      expect({ route: `${r.method} ${r.path}`, status: res.status }).toEqual({ route: `${r.method} ${r.path}`, status: 403 });
    }
    expect(await rows()).toEqual(before);
  }, 300_000);

  it('answers 403 on every MCP write tool whose site argument names another site, and stores nothing', async () => {
    const before = await rows();
    for (const t of TOOLS) {
      if (t.pro && !isPro) continue;
      const out = await mcp(t.name, { ...t.args, site: other.id });
      expect({ tool: t.name, isError: out.isError, text: out.content[0].text }).toEqual({ tool: t.name, isError: true, text: expect.stringContaining(`does not cover the site ${other.id}`) });
    }
    expect(await rows()).toEqual(before);
  }, 300_000);

  it('still writes to its own site, named or not', async () => {
    for (const path of ['/api/v1/notes', `/api/v1/notes?site=${own.id}`]) {
      const res = await send(oneSite, 'POST', path, { text: `Own note ${path.length}` });
      expect(res.status).toBe(200);
    }
    const out = await mcp('add_note', { text: 'Own note from MCP', site: own.id });
    expect(out.isError).toBeFalsy();
    const { results } = await w.db.prepare('SELECT site_id FROM notes').all<{ site_id: string }>();
    expect(results.map((r) => r.site_id)).toEqual([own.id, own.id, own.id]);
  }, 120_000);

  it('refuses an install check of another site, and stores nothing', async () => {
    const before = await rows();
    const res = await send(oneSite, 'POST', '/api/v1/setup/verify-install', { site: other.id });
    expect(res.status).toBe(403);
    expect((await res.json<any>()).error).toMatch(`does not cover the site ${other.id}`);
    expect(await rows()).toEqual(before);
  }, 120_000);

  it('the site API key (rt_) writes to its own site only', async () => {
    const refused = await send(own.api_key, 'POST', `/api/v1/notes?site=${other.id}`, { text: 'Not here' });
    expect(refused.status).toBe(403);
    expect((await refused.json<any>()).error).toMatch(`does not cover the site ${other.id}`);
    const ok = await send(own.api_key, 'POST', `/api/v1/notes?site=${own.id}`, { text: 'Here' });
    expect(ok.status).toBe(200);
  }, 120_000);

  it('a key for several sites takes the site from the body, and refuses two different names', async () => {
    const fromBody = await send(twoSites, 'POST', '/api/v1/notes', { text: 'On the other site', site_id: other.id });
    expect(fromBody.status).toBe(200);
    expect((await w.db.prepare('SELECT site_id FROM notes WHERE text = ?').bind('On the other site').first<{ site_id: string }>())?.site_id).toBe(other.id);
    const both = await send(twoSites, 'POST', `/api/v1/notes?site=${own.id}`, { text: 'Which one', site_id: other.id });
    expect(both.status).toBe(400);
    expect((await both.json<any>()).error).toMatch('name different sites');
  }, 120_000);

  it('a one-site read key (rtr_) that asks for another site gets 403, not its own numbers', async () => {
    const token: string = (await w.admin(`/api/sites/${own.id}/share`, { method: 'POST', json: { kind: 'api', label: 'reader' } })).body.token;
    expect(token).toMatch(/^rtr_/);
    expect((await send(token, 'GET', `/api/v1/stats/overview?period=7d&site=${own.id}`)).status).toBe(200);
    const res = await send(token, 'GET', `/api/v1/stats/overview?period=7d&site=${other.id}`);
    expect(res.status).toBe(403);
  }, 120_000);

  itPro('a dashboard write that names another site is refused before it is saved', async () => {
    const res = await send(oneSite, 'POST', `/api/v1/dashboards?site=${other.id}`, { name: 'Board' });
    expect(res.status).toBe(403);
  });
});
