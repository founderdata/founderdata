import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { CLIENT_HEADER, PROXY_HEADER } from '../src/shared/proxy';
import { PROXY_ERRORS } from '../src/worker/client';

// npm run proxy as an agent runs it. Wrangler, DNS and the proxy's answers are fakes, so nothing here touches a
// Cloudflare account or the network.
const SCRIPT = '../scripts/proxy.mjs';
const ACCOUNT = '0123456789abcdef0123456789abcdef';
const ORIGIN = 'https://founderdata.example.com';
const HOST = 'stats.acme.example';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A repository with the proxy's code and an installed Wrangler, and a config folder with the dashboard address. */
function sandbox({ secret }: { secret?: string } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'fd-proxy-'));
  dirs.push(root);
  const cwd = join(root, 'repo');
  mkdirSync(join(cwd, 'src', 'proxy'), { recursive: true });
  mkdirSync(join(cwd, 'node_modules', 'wrangler'), { recursive: true });
  writeFileSync(join(cwd, 'node_modules', 'wrangler', 'package.json'), '{"version":"4.164.0"}');
  writeFileSync(join(cwd, 'src', 'proxy', 'worker.ts'), '');
  const configDir = join(root, 'config');
  mkdirSync(configDir);
  writeFileSync(join(configDir, 'url'), `${ORIGIN}\n`);
  if (secret) writeFileSync(join(configDir, 'proxy-secret'), `${secret}\n`);
  return { cwd, configDir };
}

interface FakeOpts {
  secrets?: string[];
  /** What `wrangler secret list` printed, in place of the JSON of `secrets`. */
  secretListOut?: (json: string) => string;
  /** Whether `wrangler secret put` succeeds. */
  putOk?: boolean;
  /** Whether the proxy Worker exists: true for any name, or the names that exist. */
  proxyExists?: boolean | string[];
  /** `wrangler deployments list` fails with this output for another reason than a missing Worker. */
  deploymentsError?: string;
  /** Whether the hostname has a DNS record. */
  resolves?: boolean;
  /** The DNS lookup fails with this code instead. */
  dnsError?: string;
  deployOk?: boolean;
  deployOut?: string;
  /** The answers of /api/proxy-check in order; the last repeats. */
  answers?: (() => Response)[];
  /** FounderData's own answer to /api/proxy-check, asked directly. By default it has this code and takes any secret. */
  origin?: (headers: Headers) => Response;
}

/** A FounderData Worker with this code, whose PROXY_SECRET is `secret`. */
const originWith = (secret: string) => (headers: Headers) => {
  const given = headers.get(PROXY_HEADER);
  if (given === null) return Response.json({ via: 'cloudflare', country: 'DE' });
  if (given !== secret) return Response.json({ error: PROXY_ERRORS.wrongSecret }, { status: 403 });
  return JSON.parse(decodeURIComponent(headers.get(CLIENT_HEADER) ?? 'null'))?.ip
    ? Response.json({ via: 'proxy', country: null })
    : Response.json({ error: PROXY_ERRORS.badClient }, { status: 403 });
};

function deps(box: { cwd: string; configDir: string }, o: FakeOpts = {}) {
  const calls: { args: string[]; input?: string }[] = [];
  const proxyCalls: { args: string[]; account: string; config?: string; secrets?: string }[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const checks: string[] = [];
  const originChecks: { headers: Headers; redirect?: string }[] = [];
  let clock = 0;
  const answers = [...(o.answers ?? [() => Response.json({ via: 'proxy', country: 'DE' })])];
  return {
    d: {
      cwd: box.cwd,
      env: {},
      configDir: box.configDir,
      wrangler: (args: string[], opts: { input?: string } = {}) => {
        calls.push({ args, input: opts.input });
        const cmd = args.join(' ');
        if (cmd.startsWith('whoami')) return { ok: true, status: 0, out: JSON.stringify({ loggedIn: true, accounts: [{ id: ACCOUNT, name: 'Acme' }] }) };
        if (cmd.startsWith('secret list')) {
          const list = JSON.stringify((o.secrets ?? ['ADMIN_PASSWORD']).map((name) => ({ name, type: 'secret_text' })), null, '  ');
          return { ok: true, status: 0, out: o.secretListOut ? o.secretListOut(list) : list };
        }
        if (cmd.startsWith('secret put') && o.putOk === false) return { ok: false, status: 1, out: '✘ [ERROR] A request to the Cloudflare API failed. fetch failed' };
        return { ok: true, status: 0, out: '' };
      },
      proxyWrangler: async (args: string[], { account }: { account: string }) => {
        const at = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
        const config = at('--config');
        const secrets = at('--secrets-file');
        proxyCalls.push({ args, account, config: config && readFileSync(config, 'utf8'), secrets: secrets && readFileSync(secrets, 'utf8') });
        if (args[0] === 'deployments') {
          if (o.deploymentsError) return { ok: false, out: o.deploymentsError };
          const name = at('--name')!;
          if (Array.isArray(o.proxyExists) ? o.proxyExists.includes(name) : o.proxyExists) return { ok: true, out: '[]' };
          // Wrangler 4.164 on a Worker that does not exist.
          return { ok: false, out: `\n✘ [ERROR] A request to the Cloudflare API (/accounts/${account}/workers/scripts/${name}/deployments) failed.\n\n  This Worker does not exist on your account. [code: 10007]\n` };
        }
        if (args[0] === 'deploy') return { ok: o.deployOk ?? true, out: o.deployOut ?? 'Deployed' };
        return { ok: true, out: '' };
      },
      hasDnsRecord: async () => {
        if (o.dnsError) throw Object.assign(new Error(`queryA ${o.dnsError} x`), { code: o.dnsError });
        return !!o.resolves;
      },
      fetch: (async (url: string, init: RequestInit = {}) => {
        if (url === `${ORIGIN}/api/proxy-check`) {
          const headers = new Headers(init.headers);
          originChecks.push({ headers, redirect: init.redirect });
          return (o.origin ?? ((h: Headers) => originWith(h.get(PROXY_HEADER) ?? '')(h)))(headers);
        }
        checks.push(url);
        return (answers.length > 1 ? answers.shift()! : answers[0])();
      }) as unknown as typeof fetch,
      now: () => clock,
      sleep: async (ms: number) => {
        clock += ms;
      },
      stdout: (t: string) => out.push(t),
      stderr: (t: string) => err.push(t),
    },
    calls,
    proxyCalls,
    out,
    err,
    checks,
    originChecks,
  };
}

const json = (out: string[]) => JSON.parse(out[out.length - 1]);
const mutating = (calls: { args: string[] }[]) => calls.map((c) => c.args.join(' ')).filter((c) => /^(secret put|deploy)/.test(c));

describe('npm run proxy, the parts', () => {
  it('takes hostnames, and refuses what is not one', async () => {
    const { parseHostname } = await import(/* @vite-ignore */ SCRIPT);
    expect(parseHostname('stats.acme.example')).toBe('stats.acme.example');
    expect(parseHostname(' https://Stats.Acme.Example/ ')).toBe('stats.acme.example');
    expect(parseHostname('stats.acme.co.uk')).toBe('stats.acme.co.uk');
    for (const bad of ['', 'localhost', 'stats', '192.168.1.1', 'stats.acme.example/path', '-stats.acme.example', 'stats..acme.example', 'st_ats.acme.example', '*.acme.example', 'stats.acme.example:8443']) {
      expect(parseHostname(bad), bad).toBeNull();
    }
  });

  it('names one Worker per hostname, a valid Worker name of at most 63 characters', async () => {
    const { proxyWorkerName } = await import(/* @vite-ignore */ SCRIPT);
    expect(proxyWorkerName('stats.acme.example')).toBe('founderdata-proxy-stats-acme-example-57facbe6');
    const long = proxyWorkerName('analytics-and-statistics.marketing.very-long-company-name.example');
    expect(long).toMatch(/^founderdata-proxy-analytics-and-statistics-[a-z0-9-]+-[0-9a-f]{8}$/);
    const hosts = [
      'stats.acme.example',
      // The same letters, the dots in other places: dots as dashes alone would give both one name.
      'stats.my-app.example',
      'stats-my.app.example',
      'analytics-and-statistics.marketing.very-long-company-name.example',
      'analytics-and-statistics.marketing.very-long-company-name.example2',
      `${'a'.repeat(63)}.${'b'.repeat(63)}.example`,
    ];
    const names: string[] = hosts.map((h) => proxyWorkerName(h));
    expect(new Set(names).size).toBe(hosts.length);
    for (const name of names) expect(name, name).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])$/);
  });

  it('counts an A, AAAA or CNAME record as taken, a CNAME to a dead target too', async () => {
    const { hasDnsRecord } = await import(/* @vite-ignore */ SCRIPT);
    const no = (code: string) => () => Promise.reject(Object.assign(new Error(`query ${code} ${HOST}`), { code }));
    const yes = (answer: string) => () => Promise.resolve([answer]);
    const dns = (a: () => Promise<string[]>, aaaa: () => Promise<string[]>, cname: () => Promise<string[]>) => ({ resolve4: a, resolve6: aaaa, resolveCname: cname });
    // stats.acme.example CNAME gone.hosting.example, which no longer exists: no address, but a record.
    expect(await hasDnsRecord(HOST, dns(no('ENOTFOUND'), no('ENOTFOUND'), yes('gone.hosting.example')))).toBe(true);
    expect(await hasDnsRecord(HOST, dns(yes('192.0.2.1'), no('ENODATA'), no('ENODATA')))).toBe(true);
    expect(await hasDnsRecord(HOST, dns(no('ENODATA'), yes('2001:db8::1'), no('ENODATA')))).toBe(true);
    expect(await hasDnsRecord(HOST, dns(no('ENOTFOUND'), no('ENOTFOUND'), no('ENOTFOUND')))).toBe(false);
    expect(await hasDnsRecord(HOST, dns(no('ENODATA'), no('ENODATA'), no('ENOTFOUND')))).toBe(false);
    // A timeout says nothing either way.
    await expect(hasDnsRecord(HOST, dns(no('ETIMEOUT'), no('ENOTFOUND'), no('ENOTFOUND')))).rejects.toMatchObject({ code: 'ETIMEOUT' });
    expect(await hasDnsRecord(HOST, dns(no('ETIMEOUT'), no('ENOTFOUND'), yes('gone.hosting.example')))).toBe(true);
  });

  it('writes a Wrangler config for the custom domain in the given account, with logs off', async () => {
    const { proxyConfig } = await import(/* @vite-ignore */ SCRIPT);
    const config = JSON.parse(proxyConfig({ host: HOST, account: ACCOUNT, origin: ORIGIN, main: '/repo/src/proxy/worker.ts' }));
    expect(config).toMatchObject({
      name: 'founderdata-proxy-stats-acme-example-57facbe6',
      main: '/repo/src/proxy/worker.ts',
      account_id: ACCOUNT,
      workers_dev: false,
      routes: [{ pattern: HOST, custom_domain: true }],
      vars: { ORIGIN },
      observability: { enabled: false },
    });
    expect(config.compatibility_flags).toContain('global_fetch_strictly_public');
    // The secret goes in the secrets file, never in the config.
    expect(JSON.stringify(config)).not.toMatch(/SECRET/);
  });
});

describe('npm run proxy for agents', () => {
  it('without installed dependencies, still answers --help and says to install them', () => {
    const box = sandbox();
    rmSync(join(box.cwd, 'node_modules'), { recursive: true });
    const run = (args: string[]) =>
      spawnSync(process.execPath, [fileURLToPath(new URL(SCRIPT, import.meta.url)), ...args], {
        cwd: box.cwd,
        encoding: 'utf8',
        env: { ...process.env, FOUNDERDATA_CONFIG_DIR: box.configDir, FOUNDERDATA_URL: '' },
      });
    const help = run(['--help']);
    expect(help.status, help.stderr).toBe(0);
    expect(help.stdout).toContain('Usage: npm run proxy');
    const r = run([HOST, '--account', ACCOUNT, '--json']);
    expect(r.status, r.stderr).toBe(1);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false, need: 'dependencies', command: 'npm install' });
  });

  it('--dry-run lists every action and changes nothing', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const f = deps(box);
    const code = await runProxy([HOST, '--account', ACCOUNT, '--dry-run', '--json'], f.d);
    expect(code).toBe(0);
    const r = json(f.out);
    expect(r).toMatchObject({ ok: true, dry_run: true, host: HOST, worker: 'founderdata-proxy-stats-acme-example-57facbe6', origin: ORIGIN });
    expect(r.script_tag).toBe(`<script defer data-website-id="SITE_ID" src="https://${HOST}/js/script.js"></script>`);
    expect(r.actions.map((a: { action: string }) => a.action)).toEqual([
      'set PROXY_SECRET on the FounderData Worker',
      `save the proxy secret in ${join(box.configDir, 'proxy-secret')}`,
      `deploy the Worker founderdata-proxy-stats-acme-example-57facbe6 in account ${ACCOUNT} on https://${HOST}, forwarding to ${ORIGIN}`,
      `check https://${HOST}/api/proxy-check`,
    ]);
    expect(mutating(f.calls)).toEqual([]);
    expect(f.proxyCalls.map((c) => c.args[0])).toEqual(['deployments']);
    expect(f.checks).toEqual([]);
    expect(existsSync(join(box.configDir, 'proxy-secret'))).toBe(false);
    expect(existsSync(join(box.configDir, 'agent-log.jsonl'))).toBe(false);
  });

  it('creates the secret, sets it on the Worker, deploys the proxy with it and checks it', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    // The certificate takes a while: two failed checks, then the answer.
    const f = deps(box, {
      answers: [
        () => {
          throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
        },
        () => new Response('', { status: 525 }),
        () => Response.json({ via: 'proxy', country: 'DE' }),
      ],
    });
    const code = await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d);
    expect(code).toBe(0);
    const secret = readFileSync(join(box.configDir, 'proxy-secret'), 'utf8').trim();
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(statSync(join(box.configDir, 'proxy-secret')).mode & 0o777).toBe(0o600);
    expect(f.calls.find((c) => c.args.join(' ') === 'secret put PROXY_SECRET')?.input).toBe(secret);
    const deploy = f.proxyCalls.find((c) => c.args[0] === 'deploy')!;
    expect(deploy.account).toBe(ACCOUNT);
    expect(JSON.parse(deploy.config!)).toMatchObject({ account_id: ACCOUNT, routes: [{ pattern: HOST, custom_domain: true }], vars: { ORIGIN } });
    expect(JSON.parse(deploy.secrets!)).toEqual({ PROXY_SECRET: secret });
    expect(f.checks).toEqual([`https://${HOST}/api/proxy-check`, `https://${HOST}/api/proxy-check`, `https://${HOST}/api/proxy-check`]);
    expect(json(f.out)).toMatchObject({ ok: true, country: 'DE', script_tag: expect.stringContaining(`https://${HOST}/js/script.js`) });
    // The secret is in no output and no log line.
    expect([...f.out, ...f.err, readFileSync(join(box.configDir, 'agent-log.jsonl'), 'utf8')].join('\n')).not.toContain(secret);
  });

  it('run again, it keeps the secret and leaves PROXY_SECRET alone', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const secret = 'a'.repeat(64);
    const box = sandbox({ secret });
    const f = deps(box, { secrets: ['ADMIN_PASSWORD', 'PROXY_SECRET'], proxyExists: true, resolves: true });
    expect(await runProxy([HOST, '--account', ACCOUNT], f.d)).toBe(0);
    expect(mutating(f.calls)).toEqual([]);
    expect(readFileSync(join(box.configDir, 'proxy-secret'), 'utf8').trim()).toBe(secret);
    expect(JSON.parse(f.proxyCalls.find((c) => c.args[0] === 'deploy')!.secrets!)).toEqual({ PROXY_SECRET: secret });
  });

  it("never replaces the Worker's PROXY_SECRET from a machine without the secret file, unless --new-secret", async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    // Another machine ran npm run proxy: the Worker has PROXY_SECRET and its proxies send it. This one has no file.
    for (const extra of [[], ['--dry-run']]) {
      const f = deps(box, { secrets: ['ADMIN_PASSWORD', 'PROXY_SECRET'], proxyExists: true });
      expect(await runProxy([HOST, '--account', ACCOUNT, '--json', ...extra], f.d), extra.join(' ')).toBe(2);
      const r = json(f.out);
      expect(r).toMatchObject({ ok: false, need: 'secret' });
      expect(r.error).toContain(join(box.configDir, 'proxy-secret'));
      expect(r.error).toMatch(/machine that ran npm run proxy/);
      expect(r.error).toMatch(/--new-secret.*every proxy hostname.*npm run proxy again/s);
      expect(mutating(f.calls)).toEqual([]);
      expect(f.proxyCalls.map((c) => c.args[0])).not.toContain('deploy');
      expect(existsSync(join(box.configDir, 'proxy-secret'))).toBe(false);
    }

    const g = deps(box, { secrets: ['ADMIN_PASSWORD', 'PROXY_SECRET'], proxyExists: true });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--new-secret'], g.d)).toBe(0);
    const secret = readFileSync(join(box.configDir, 'proxy-secret'), 'utf8').trim();
    expect(g.calls.find((c) => c.args.join(' ') === 'secret put PROXY_SECRET')?.input).toBe(secret);
    expect(JSON.parse(g.proxyCalls.find((c) => c.args[0] === 'deploy')!.secrets!)).toEqual({ PROXY_SECRET: secret });
    expect(g.out.join('\n')).toContain('npm run proxy again for every other proxy hostname');
  });

  it('stops before deploying a saved secret that FounderData refuses', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const stale = 'a'.repeat(64);
    const box = sandbox({ secret: stale });
    // Another machine ran --new-secret: the proxy on this hostname works with the new one.
    for (const extra of [[], ['--dry-run']]) {
      const f = deps(box, { secrets: ['PROXY_SECRET'], proxyExists: true, resolves: true, origin: originWith('b'.repeat(64)) });
      expect(await runProxy([HOST, '--account', ACCOUNT, '--json', ...extra], f.d), extra.join(' ')).toBe(2);
      const r = json(f.out);
      expect(r).toMatchObject({ ok: false, need: 'secret' });
      expect(r.error).toContain(join(box.configDir, 'proxy-secret'));
      expect(r.error).toMatch(/--new-secret/);
      expect(mutating(f.calls)).toEqual([]);
      expect(f.proxyCalls.map((c) => c.args[0])).not.toContain('deploy');
      expect(f.checks).toEqual([]);
      expect([...f.out, ...f.err].join('\n')).not.toContain(stale);
      // A redirect must not carry the secret to another host.
      expect(f.originChecks.map((c) => c.redirect)).toEqual(['manual', 'manual']);
    }

    // --new-secret is the way out, so the stale file must not stop it.
    const g = deps(box, { secrets: ['PROXY_SECRET'], proxyExists: true, origin: originWith('b'.repeat(64)) });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--new-secret'], g.d)).toBe(0);
  });

  it('says to deploy FounderData first when it has no /api/proxy-check, and changes nothing', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    for (const secret of [undefined, 'a'.repeat(64)]) {
      for (const extra of [[], ['--new-secret'], ['--dry-run']]) {
        const box = sandbox({ secret });
        const f = deps(box, { origin: () => Response.json({ error: 'Not found' }, { status: 404 }) });
        expect(await runProxy([HOST, '--account', ACCOUNT, '--json', ...extra], f.d), extra.join(' ')).toBe(1);
        expect(json(f.out)).toMatchObject({ ok: false, need: 'deploy', command: 'npm run deploy' });
        expect(f.originChecks).toHaveLength(1);
        expect(f.originChecks[0].headers.has(PROXY_HEADER)).toBe(false);
        expect(mutating(f.calls)).toEqual([]);
        expect(f.proxyCalls).toEqual([]);
        expect(existsSync(join(box.configDir, 'proxy-secret'))).toBe(!!secret);
      }
    }
  });

  it('says to deploy FounderData first when it leaves the secret header unread', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const f = deps(sandbox({ secret: 'a'.repeat(64) }), { secrets: ['PROXY_SECRET'], proxyExists: true, origin: () => Response.json({ via: 'cloudflare', country: 'DE' }) });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d)).toBe(1);
    expect(json(f.out)).toMatchObject({ need: 'deploy' });
    expect(f.proxyCalls).toEqual([]);
  });

  it('changes nothing when FounderData does not answer the check', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const down = () => {
      throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
    };
    for (const [origin, why] of [
      [down, 'ECONNREFUSED'],
      [() => new Response('', { status: 503 }), 'HTTP 503'],
      [() => new Response('', { status: 301, headers: { location: 'https://other.example/' } }), 'HTTP 301'],
      [() => new Response('<!doctype html>', { status: 200 }), 'not a FounderData answer'],
    ] as const) {
      const f = deps(sandbox(), { origin });
      expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d), why).toBe(4);
      expect(json(f.out)).toMatchObject({ need: 'origin', error: expect.stringContaining(why) });
      expect(mutating(f.calls)).toEqual([]);
      expect(f.proxyCalls).toEqual([]);
    }
  });

  it("finds PROXY_SECRET in Wrangler's secret list when Wrangler also prints a warning", async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const warning = '▲ [WARNING] Processing wrangler.jsonc configuration:\n\n    - "unsafe" fields are experimental and may change or break at any time.\n';
    for (const secretListOut of [(list: string) => `${list}\n${warning}`, (list: string) => `${warning}\n${list}\n`]) {
      const f = deps(box, { secrets: ['ADMIN_PASSWORD', 'PROXY_SECRET'], proxyExists: true, secretListOut });
      expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d)).toBe(2);
      expect(json(f.out)).toMatchObject({ need: 'secret' });
      expect(mutating(f.calls)).toEqual([]);
      expect(existsSync(join(box.configDir, 'proxy-secret'))).toBe(false);
    }
  });

  it("stops and changes nothing when Wrangler's secret list has no list in it", async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    for (const secretListOut of [() => '', () => '▲ [WARNING] Something went sideways\n', (list: string) => list.slice(0, 20)]) {
      const f = deps(box, { secrets: ['PROXY_SECRET'], proxyExists: true, secretListOut });
      expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d)).toBe(4);
      expect(json(f.out)).toMatchObject({ need: 'retry', error: expect.stringMatching(/secret list/) });
      expect(mutating(f.calls)).toEqual([]);
      expect(f.proxyCalls).toEqual([]);
      expect(existsSync(join(box.configDir, 'proxy-secret'))).toBe(false);
    }
  });

  it('--new-secret replaces a secret this machine has too, on both sides', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const old = 'c'.repeat(64);
    const box = sandbox({ secret: old });
    const f = deps(box, { secrets: ['PROXY_SECRET'], proxyExists: true });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--new-secret'], f.d)).toBe(0);
    const secret = readFileSync(join(box.configDir, 'proxy-secret'), 'utf8').trim();
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(secret).not.toBe(old);
    expect(f.calls.find((c) => c.args.join(' ') === 'secret put PROXY_SECRET')?.input).toBe(secret);
    expect([...f.out, ...f.err].join('\n')).not.toContain(secret);
  });

  it('keeps the secret file as it was when the Worker refuses the new secret', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const old = 'd'.repeat(64);
    const box = sandbox({ secret: old });
    const f = deps(box, { secrets: ['PROXY_SECRET'], proxyExists: true, putOk: false });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--new-secret', '--json'], f.d)).toBe(4);
    expect(json(f.out)).toMatchObject({ need: 'retry' });
    expect(readFileSync(join(box.configDir, 'proxy-secret'), 'utf8').trim()).toBe(old);
    expect(f.proxyCalls.map((c) => c.args[0])).not.toContain('deploy');

    // A first run: no file is left behind for a secret the Worker never got.
    const fresh = sandbox();
    const g = deps(fresh, { putOk: false });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], g.d)).toBe(4);
    expect(existsSync(join(fresh.configDir, 'proxy-secret'))).toBe(false);
  });

  it('stops before replacing a DNS record the hostname already has, unless --replace', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const f = deps(box, { resolves: true });
    expect(await runProxy([HOST, '--account', ACCOUNT], f.d)).toBe(2);
    expect(f.err.join('\n')).toMatch(/already has a DNS record.*--replace/s);
    expect(mutating(f.calls)).toEqual([]);
    expect(f.proxyCalls.map((c) => c.args[0])).toEqual(['deployments']);
    expect(existsSync(join(box.configDir, 'proxy-secret'))).toBe(false);

    const g = deps(box, { resolves: true });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--replace'], g.d)).toBe(0);
    expect(g.proxyCalls.map((c) => c.args[0])).toEqual(['deployments', 'deploy']);
  });

  it("does not take over another hostname's proxy whose name differs only in the dots", async () => {
    const { runProxy, proxyWorkerName } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    // stats.my-app.example has its proxy; stats-my.app.example has a DNS record of its own.
    const f = deps(box, { proxyExists: [proxyWorkerName('stats.my-app.example')], resolves: true });
    expect(await runProxy(['stats-my.app.example', '--account', ACCOUNT, '--json'], f.d)).toBe(2);
    expect(json(f.out)).toMatchObject({ need: 'hostname', worker: proxyWorkerName('stats-my.app.example') });
    expect(f.proxyCalls.map((c) => c.args[0])).toEqual(['deployments']);
    expect(mutating(f.calls)).toEqual([]);
  });

  it('stops when it cannot tell whether the proxy Worker exists, instead of asking for --replace', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox({ secret: 'e'.repeat(64) });
    // A rerun: the proxy exists, so its own record is on the hostname. Wrangler cannot reach the API.
    const f = deps(box, { secrets: ['PROXY_SECRET'], proxyExists: true, resolves: true, deploymentsError: '✘ [ERROR] fetch failed\n' });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d)).toBe(4);
    const r = json(f.out);
    expect(r).toMatchObject({ need: 'retry' });
    expect(r.error).not.toMatch(/--replace/);
    expect(f.proxyCalls.map((c) => c.args[0])).toEqual(['deployments']);
    expect(mutating(f.calls)).toEqual([]);
  });

  it('stops when it cannot tell whether the hostname has a DNS record', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const f = deps(box, { dnsError: 'ETIMEOUT' });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d)).toBe(4);
    expect(json(f.out)).toMatchObject({ need: 'retry', error: expect.stringContaining('ETIMEOUT') });
    expect(f.proxyCalls.map((c) => c.args[0])).toEqual(['deployments']);
    expect(mutating(f.calls)).toEqual([]);
  });

  it('takes an account id typed in capitals', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const f = deps(box);
    expect(await runProxy([HOST, '--account', ACCOUNT.toUpperCase(), '--json'], f.d)).toBe(0);
    const deploy = f.proxyCalls.find((c) => c.args[0] === 'deploy')!;
    expect(deploy.account).toBe(ACCOUNT);
    expect(JSON.parse(deploy.config!).account_id).toBe(ACCOUNT);
  });

  it('asks for what is missing with exit 2', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const run = async (args: string[]) => {
      const f = deps(box);
      const code = await runProxy([...args, '--json'], f.d);
      return { code, need: json(f.out).need, mutating: mutating(f.calls) };
    };
    expect(await run(['--account', ACCOUNT])).toMatchObject({ code: 2, need: 'hostname' });
    expect(await run(['not a host', '--account', ACCOUNT])).toMatchObject({ code: 2, need: 'hostname' });
    expect(await run([HOST])).toMatchObject({ code: 2, need: 'account' });
    expect(await run([HOST, '--account', 'acme'])).toMatchObject({ code: 2, need: 'account' });
    expect(await run([HOST, '--account', 'f'.repeat(32)])).toMatchObject({ code: 2, need: 'account' });
    expect(await run(['founderdata.example.com', '--account', ACCOUNT])).toMatchObject({ code: 2, need: 'hostname' });
    expect(await run([HOST, '--account', ACCOUNT, '--origin', 'http://founderdata.example.com'])).toMatchObject({ code: 2, need: 'origin' });
    rmSync(join(box.configDir, 'url'));
    expect(await run([HOST, '--account', ACCOUNT])).toMatchObject({ code: 2, need: 'origin' });
  });

  it('says plainly when the zone is not in the account', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const f = deps(box, { deployOk: false, deployOut: '✘ [ERROR] A request to the Cloudflare API failed. Could not find zone for stats.acme.example [code: 100117]' });
    expect(await runProxy([HOST, '--account', ACCOUNT], f.d)).toBe(4);
    expect(f.err.join('\n')).toContain(`needs the hostname's zone in account ${ACCOUNT}`);
    expect(f.checks).toEqual([]);
  });

  it("reports the Worker's refusal of the secret, after giving the new secret time to arrive", async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox({ secret: 'b'.repeat(64) });
    const f = deps(box, {
      secrets: ['PROXY_SECRET'],
      proxyExists: true,
      answers: [() => Response.json({ error: "The proxy's secret does not match PROXY_SECRET on the Worker. Run npm run proxy again." }, { status: 403 })],
    });
    expect(await runProxy([HOST, '--account', ACCOUNT], f.d)).toBe(4);
    expect(f.err.join('\n')).toMatch(/does not match PROXY_SECRET.*--new-secret/s);
    // One check at once and one every 10 seconds until a minute passed.
    expect(f.checks).toHaveLength(7);
  });

  it('a proxy that does not answer within 3 minutes exits 1 and says to run it again', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const f = deps(box, { answers: [() => new Response('', { status: 522 })] });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d)).toBe(1);
    expect(json(f.out).next).toMatch(/HTTP 522.*Run the same command again/);
  });

  it('names the DNS cache when this machine cannot resolve the new hostname yet', async () => {
    const { runProxy } = await import(/* @vite-ignore */ SCRIPT);
    const box = sandbox();
    const notFound = () => {
      throw new TypeError('fetch failed', { cause: Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }) });
    };
    const f = deps(box, { answers: [notFound] });
    expect(await runProxy([HOST, '--account', ACCOUNT, '--json'], f.d)).toBe(1);
    expect(json(f.out).next).toMatch(/ENOTFOUND.*DNS cache.*30 minutes/);
  });
});
