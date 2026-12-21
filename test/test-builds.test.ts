// App sessions from debug and TestFlight builds (session property build_channel) stay out of every report
// (src/worker/datacenter.ts countedSql, docs/APP-API.md "Test builds").
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { countedAllSql, countedEventsSql, countedSql, TEST_BUILD_CHANNELS } from '../src/worker/datacenter';
import { startWorker, type TestWorker } from './helpers/worker';

const BUNDLE = 'com.example.testbuilds';
let w: TestWorker;
let site: any;

const open = (channel: string | null) => {
  const sid = crypto.randomUUID();
  return w.fetch('/api/app/events', {
    method: 'POST',
    json: {
      w: site.id,
      vid: crypto.randomUUID(),
      ctx: { bundle_id: BUNDLE, app_version: '1.0.1', os_version: '26.0' },
      events: [
        { t: 'session_start', sid, ...(channel ? { sp: { build_channel: channel } } : {}) },
        { t: 'screen', sid, n: channel ?? 'Home' },
        { t: 'goal', sid, n: 'signup' },
      ],
    },
  });
};

beforeAll(async () => {
  w = await startWorker();
  site = await w.createSite({ domain: 'testbuilds.example.com', app_bundle_id: BUNDLE });
  // One App Store session, one from a build too old to send build_channel, one TestFlight and one debug session.
  for (const channel of ['app_store', null, 'testflight', 'debug']) expect((await open(channel)).status).toBe(202);
});
afterAll(async () => {
  await w.dispose();
});

describe('test builds', () => {
  const overview = async (filters?: Record<string, string>) =>
    (await w.admin(`/api/sites/${site.id}/overview?period=7d${filters ? `&filters=${encodeURIComponent(JSON.stringify(filters))}` : ''}`)).body;
  const breakdown = async (dim: string, filters?: Record<string, string>) =>
    (await w.admin(`/api/sites/${site.id}/breakdown?dim=${dim}&period=7d${filters ? `&filters=${encodeURIComponent(JSON.stringify(filters))}` : ''}`))
      .body as any[];

  it('leaves debug and TestFlight sessions out of the numbers, and keeps sessions without build_channel', async () => {
    const o = await overview();
    expect(o.current).toMatchObject({ visitors: 2, sessions: 2 });
    expect((await breakdown('page')).map((r) => r.label).sort()).toEqual(['/Home', '/app_store']);
    expect(await breakdown('goal')).toMatchObject([{ label: 'signup', visitors: 2 }]);
    const goal = (await w.admin(`/api/sites/${site.id}/goal`)).body;
    expect(goal.options).toEqual([{ name: 'signup', visitors: 2 }]);
  });

  it('a build_channel filter shows the test builds it names', async () => {
    expect((await overview({ 'prop:build_channel': 'testflight' })).current).toMatchObject({ visitors: 1, sessions: 1 });
    expect((await breakdown('page', { 'prop:build_channel': 'debug' })).map((r) => r.label)).toEqual(['/debug']);
    expect((await overview({ 'prop:build_channel': 'app_store' })).current).toMatchObject({ visitors: 1 });
  });

  it('changes nothing for a site without an app, and has an opt-out', () => {
    const web = { show_datacenter: 0, app_bundle_id: null };
    expect(countedSql(web)).toBe(' AND s.datacenter = 0');
    expect(countedEventsSql(web)).toBe(' AND e.datacenter = 0');
    const app = { show_datacenter: 1, app_bundle_id: BUNDLE };
    expect(countedSql(app, 's')).toBe(` AND COALESCE(json_extract(s.props, '$.build_channel'), '') NOT IN ('debug', 'testflight')`);
    expect(countedSql(app, 's', { testBuilds: true })).toBe('');
    expect(countedEventsSql(app, 'e', { testBuilds: true })).toBe('');
    expect(countedEventsSql(app)).toContain('NOT EXISTS (SELECT 1 FROM sessions tb WHERE tb.site_id = e.site_id AND tb.id = e.session_id');
    expect(countedAllSql('s')).toContain(`NOT IN ('debug', 'testflight')`);
    expect(TEST_BUILD_CHANNELS).toEqual(['debug', 'testflight']);
  });
});
