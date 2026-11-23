// UX round 4, kai's findings on the API and MCP contracts: one `limit` rule on every route (F3), the OpenAPI file's
// enums and answer fields match the server (F6), write tools refuse what their siblings refuse (F7), and list_notes
// says how to get the notes it left out (F10).
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHANGE_KINDS } from '../src/worker/notes';
import { NOTE_METRICS } from '../src/worker/note-metrics';
import { resetKeysForTests } from '../src/worker/keys';
import { resetShareCachesForTests } from '../src/worker/share';
import { itPro, proModule } from './helpers/edition';
import { startWorker, type TestWorker } from './helpers/worker';

const spec = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/openapi.json'), 'utf8'));
const bodyOf = (p: string, m: string) => spec.paths[p][m].requestBody.content['application/json'].schema;
const answerOf = (p: string) => spec.paths[p].get.responses['200'].content['application/json'].schema;

describe('OpenAPI matches the server (kai r4 F6)', () => {
  it('lists every note kind and metric, and the fields POST /api/v1/notes takes', () => {
    const notes = bodyOf('/api/v1/notes', 'post').properties;
    expect(notes.kind.enum).toEqual([...CHANGE_KINDS]);
    expect(notes.metric.enum).toEqual([...NOTE_METRICS]);
    for (const k of ['window_days', 'group', 'ends_at', 'site_id']) expect(notes, k).toHaveProperty(k);
  });

  itPro('lists every alert rule metric', async () => {
    const { RULE_METRICS } = await proModule('worker/alert-rules');
    expect(bodyOf('/api/v1/alerts/rules', 'post').properties.metric.enum).toEqual([...RULE_METRICS]);
  });

  it('declares the answer fields and types the server sends', () => {
    const ov = answerOf('/api/v1/stats/overview').properties;
    for (const k of ['previous_from', 'previous_to', 'previous_reason', 'data_since', 'outages']) expect(ov, k).toHaveProperty(k);
    expect(ov.previous.type).toContain('null');
    expect(spec.paths['/api/v1/customers'].get.responses['200'].headers).toHaveProperty('X-App-Store-Report');
    expect(answerOf('/api/v1/aso').properties.reviewCounts.type).toBe('array');
    expect(answerOf('/api/v1/dropoff').properties.exits.type).toContain('object');
    expect(answerOf('/api/v1/notes/actors').properties.window_days.type).toContain('null');
    expect(answerOf('/api/v1/app/onboarding').properties.completionRate.type).toContain('null');
    expect(answerOf('/api/v1/app/paywall').properties.conversionRate.type).toContain('null');
  });
});

describe('API and MCP contracts, round 4', () => {
  let w: TestWorker;
  let site: any;
  let key = '';
  let n = 0;
  const get = (p: string) => w.fetch(p, { headers: { cookie: '', authorization: `Bearer ${key}` } });
  const post = (p: string, json: unknown) =>
    w.fetch(p, { method: 'POST', headers: { cookie: '', authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(json) });
  const mcp = async (name: string, args: Record<string, unknown>) => {
    const res = await w.fetch('/mcp', {
      method: 'POST',
      headers: { cookie: '', authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }),
    });
    return (await res.json<any>()).result;
  };

  beforeAll(async () => {
    resetKeysForTests();
    resetShareCachesForTests();
    w = await startWorker();
    site = await w.createSite({ domain: 'contract.example.com', name: 'Contract' });
    const scopes = ['read', 'read:revenue', 'notes:write', 'alerts:write', 'research:write'];
    key = (await w.admin('/api/v1/keys', { method: 'POST', json: { name: 'contract', scopes, sites: [site.id] } })).body.key;
  }, 120_000);
  afterAll(() => w?.dispose());

  it('cuts a limit above the maximum to it, on core routes (F3)', async () => {
    for (const p of ['/api/v1/notes?limit=100000', '/api/v1/vitals?limit=100000', '/api/v1/customers?limit=100000']) {
      expect((await get(p)).status, p).toBe(200);
    }
    expect((await get('/api/v1/notes?limit=0')).status).toBe(400);
  }, 120_000);

  itPro('cuts a limit above the maximum to it, on the routes that answered 400 (F3)', async () => {
    for (const p of ['/api/v1/research?limit=100000', '/api/v1/people?limit=100000', '/api/v1/recordings?limit=100000', '/api/v1/errors?limit=100000', '/api/v1/ai-answers?limit=100000']) {
      const res = await get(p);
      expect({ p, status: res.status }).toEqual({ p, status: 200 });
    }
  }, 120_000);

  it('refuses an SEO note whose target is no page and no keyword, and text that is a number (F7)', async () => {
    const res = await post('/api/v1/notes', { text: 'New title', kind: 'seo', target: 'pricing' });
    expect(res.status).toBe(400);
    expect((await res.json<any>()).error).toBe('target for kind seo is a page path that starts with /, such as /pricing, or keyword:<term>');
    expect((await post('/api/v1/notes', { text: 'New title', kind: 'seo', target: '/pricing' })).status).toBe(200);
    const numberText = await mcp('add_note', { text: 5 });
    expect(numberText.isError).toBe(true);
    expect(numberText.content[0].text).toMatch(/text is text, not a number/);
    // An id sent as a number still reads as its text.
    expect((await mcp('add_note', { text: 'Raised the price', target: 1438388363 })).isError).toBeFalsy();
  }, 120_000);

  itPro('refuses values the sibling fields refuse: research days and currencies, falls_pct over 100, a failed run without cause (F7)', async () => {
    const research = { kind: 'decision', title: 'Keep the price' };
    const bad = async (p: string, body: unknown, error: RegExp) => {
      const res = await post(p, body);
      expect({ p, status: res.status }).toEqual({ p, status: 400 });
      expect((await res.json<any>()).error).toMatch(error);
    };
    await bad('/api/v1/research', { ...research, valid_until: '2026-02-30' }, /valid_until 2026-02-30 has a day that is not in the calendar/);
    await bad('/api/v1/research', { ...research, cost_minor: 100, cost_currency: 'ZZZ' }, /cost_currency ZZZ is not an ISO 4217 code/);
    expect((await post('/api/v1/research', { ...research, valid_until: '2026-03-01', cost_minor: 100, cost_currency: 'usd' })).status).toBe(200);
    await bad('/api/v1/alerts/rules', { metric: 'visitors', comparison: 'falls_pct', threshold: 500 }, /falls_pct is a percent from above 0 to 100/);
    await bad('/api/v1/plan/sessions', { status: 'failed' }, /cause is required with status failed/);
    const { parseGoal } = await proModule('worker/goal');
    expect(parseGoal({ target: 100, currency: 'ZZZ' })).toEqual({ error: 'goal.currency ZZZ is not an ISO 4217 code, such as EUR or USD' });
    expect(parseGoal({ target: 100, currency: 'eur' })).toMatchObject({ currency: 'EUR' });
  }, 120_000);

  it('list_notes says how to reach the notes it left out (F10)', async () => {
    for (let i = 0; i < 3; i++) expect((await post('/api/v1/notes', { text: `Change ${i}` })).status).toBe(200);
    const out = await mcp('list_notes', { limit: 2 });
    expect(out.structuredContent).toMatchObject({ truncated: true, more: 'Older notes were left out. Raise limit (up to 500), or narrow the range with from and to.' });
  }, 120_000);
});
