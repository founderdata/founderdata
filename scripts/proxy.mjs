#!/usr/bin/env node
// Serves the tracker from a hostname on your own domain, such as stats.acme.example, through a small proxy Worker in the
// Cloudflare account that holds that domain (src/proxy/worker.ts, docs/GUIDE.md "Serve the tracker from your own domain"):
//
//   npm run proxy -- stats.acme.example --account <cloudflare account id>
//   npm run proxy -- stats.acme.example --account <id> --dry-run    # list every action and change nothing
//   npm run proxy -- stats.acme.example --account <id> --origin https://founderdata.example.com
//   npm run proxy -- stats.acme.example --account <id> --replace    # the hostname has a DNS record: replace it
//   npm run proxy -- stats.acme.example --account <id> --new-secret # replace the shared secret on purpose
//   npm run proxy -- stats.acme.example --account <id> --json       # one JSON object on stdout, the progress on stderr
//
// Exit codes (scripts/lib/cli.mjs): 0 done, 1 something is left to do (deploy FounderData first, or the proxy is
// deployed but does not answer yet: run it again to check), 2 a decision or input is missing (the hostname, the account,
// a hostname that already has a DNS record, the secret file of the machine that set PROXY_SECRET), 3 only the person can act (the Cloudflare login), 4 an error. Each action
// is appended to ~/.config/founderdata/agent-log.jsonl as { at, cmd, action, ok }, by name, never with a secret.
//
// 1. Reads the FounderData address from --origin, FOUNDERDATA_URL or ~/.config/founderdata/url (npm run setup saves it).
// 2. Reads the shared secret from ~/.config/founderdata/proxy-secret, or creates it (32 random bytes, mode 600) when
//    the FounderData Worker has no PROXY_SECRET yet, and sets it there. When the Worker has one and this machine has
//    no file, it stops and changes nothing: the other proxies send the Worker's secret. --new-secret creates a new one
//    and replaces PROXY_SECRET with it; every proxy hostname then needs npm run proxy again. The secret goes to
//    Wrangler on stdin and is never printed. When Wrangler's secret list can't be read, it stops with exit 4 instead of
//    guessing whether the Worker has PROXY_SECRET. A new secret is saved to the file only after the Worker took it.
//    Before any change it asks <origin>/api/proxy-check: a 404 means FounderData has no proxy support yet, so it says to
//    deploy FounderData first. It sends a saved secret there too, and stops when FounderData refuses it: deploying it
//    would break a proxy that works.
// 3. Deploys the Worker founderdata-proxy-<hostname with dashes>-<hash of the hostname> into --account, on the hostname
//    as a custom domain, with ORIGIN and PROXY_SECRET. A custom domain needs the hostname's zone in that account. When
//    the hostname has an A, AAAA or CNAME record and the proxy Worker does not exist yet, it stops: the custom domain
//    would replace that record. Pass --replace to replace it. When Cloudflare can't say whether the proxy Worker exists,
//    it stops with exit 4.
// 4. Polls https://<hostname>/api/proxy-check for up to 3 minutes, until it answers via "proxy", then prints the
//    script tag.
//
// Running it again is safe: it reuses the secret, leaves PROXY_SECRET alone and deploys the current proxy. Without
// --new-secret it never replaces a PROXY_SECRET the Worker has.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  appendAgentLog,
  configDir,
  dependenciesInstalled,
  Exit,
  EXIT,
  makeWrangler,
  parseFlags,
  parseSecretList,
  readSaved,
  resolveUrl,
  shortDir,
  wranglerLogin,
  writeSaved,
} from './lib/cli.mjs';

/** The proxy Worker's code, from the repository root. */
export const PROXY_MAIN = 'src/proxy/worker.ts';
/** The secret's file in the config folder. */
export const SECRET_FILE = 'proxy-secret';
/** The headers of src/shared/proxy.ts, which Node can't import from here. test/proxy-cli.test.ts fails when they differ. */
const PROXY_HEADER = 'x-founderdata-proxy-secret';
const CLIENT_HEADER = 'x-founderdata-client';
const COMPATIBILITY_DATE = '2025-09-01';
/** How long the check waits for a new hostname's certificate, and how often it asks. */
const CHECK_MS = 180_000;
const CHECK_EVERY_MS = 10_000;
/** A 403 right after PROXY_SECRET was set can come from a Worker instance that has not picked it up yet. */
const SECRET_SETTLE_MS = 60_000;

export const HELP = `Serve the FounderData tracker from a hostname on your own domain.

Usage: npm run proxy -- <hostname> --account <cloudflare account id> [flags]

  <hostname>        Where the tracker will load from, such as stats.acme.example. Its zone must be on Cloudflare.
  --account <id>    The Cloudflare account that holds the hostname's zone (32 hex characters, on the zone's Overview page).
  --origin <url>    The FounderData address. Default: FOUNDERDATA_URL, else the one npm run setup saved.
  --replace         The hostname already has a DNS record: let the proxy's custom domain replace it.
  --new-secret      Make a new shared secret and replace PROXY_SECRET on the FounderData Worker with it. Every proxy
                    hostname then needs npm run proxy again.
  --dry-run         List every action and change nothing.
  --json            Print one JSON object on stdout at the end; the progress goes to stderr.
  --help            This text.`;

/** A hostname as typed (an https:// prefix and a trailing slash are fine), lowercased; null when it is not one. */
export function parseHostname(input) {
  const host = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  const labels = host.split('.');
  if (host.length > 253 || labels.length < 2 || /^\d+$/.test(labels[labels.length - 1])) return null;
  return labels.every((l) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) ? host : null;
}

/** A Cloudflare account id: 32 hex characters. */
export const isAccountId = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/i.test(v);

/**
 * The proxy Worker's name: founderdata-proxy-<hostname with dashes>-<8 hex of the hostname's SHA-256>, at most 63
 * characters. The hash keeps names apart that only differ in where the dots are, such as stats.my-app.example and
 * stats-my.app.example, so one hostname's deploy never takes over another's Worker.
 */
export function proxyWorkerName(host) {
  const hash = createHash('sha256').update(host).digest('hex').slice(0, 8);
  return `${`founderdata-proxy-${host.replaceAll('.', '-')}`.slice(0, 54).replace(/-+$/, '')}-${hash}`;
}

/**
 * The proxy's Wrangler config. `global_fetch_strictly_public` sends its requests to FounderData over the public
 * internet, so the proxy reaches the FounderData Worker even when both are in one account. Logs are off: the proxy
 * sees every visitor's IP address.
 */
export function proxyConfig({ host, account, origin, main }) {
  const config = {
    name: proxyWorkerName(host),
    main,
    account_id: account,
    compatibility_date: COMPATIBILITY_DATE,
    compatibility_flags: ['global_fetch_strictly_public'],
    workers_dev: false,
    preview_urls: false,
    routes: [{ pattern: host, custom_domain: true }],
    vars: { ORIGIN: origin },
    observability: { enabled: false },
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

/** DNS answers that mean the hostname has no record of that type. */
const NO_RECORD = new Set(['ENOTFOUND', 'ENODATA']);

/**
 * Cloudflare's public resolver, asked directly. The system resolver would cache "no such name" for the new hostname,
 * often for 30 minutes (the zone's SOA minimum), and the check after the deploy would then fail on this machine while
 * the proxy works everywhere else.
 */
function publicResolver() {
  const r = new Resolver({ timeout: 5_000, tries: 2 });
  r.setServers(['1.1.1.1', '1.0.0.1', '2606:4700:4700::1111']);
  return r;
}

/**
 * Whether the hostname has a DNS record a custom domain would replace: an A, AAAA or CNAME answer. A CNAME counts even
 * when its target does not resolve. Only ENOTFOUND or ENODATA for all three means no record; any other failure (a
 * timeout, no network) is thrown, since it says nothing either way. `dns` is a node:dns/promises Resolver.
 */
export async function hasDnsRecord(host, dns = publicResolver()) {
  const answers = await Promise.allSettled([dns.resolve4(host), dns.resolve6(host), dns.resolveCname(host)]);
  if (answers.some((a) => a.status === 'fulfilled' && a.value.length > 0)) return true;
  const failed = answers.find((a) => a.status === 'rejected' && !NO_RECORD.has(a.reason?.code));
  if (failed) throw failed.reason;
  return false;
}

/** The script tag for a site, with the tracker on the proxy's hostname. */
export const scriptTag = (host, siteId = 'SITE_ID') => `<script defer data-website-id="${siteId}" src="https://${host}/js/script.js"></script>`;

/** What a failed proxy deploy needs, from Wrangler's output. */
export function deployError(out, host, account) {
  if (/zone/i.test(out)) {
    return `Cloudflare could not put the proxy on ${host}. A custom domain needs the hostname's zone in account ${account}: check that the domain is on Cloudflare in that account, and that --account is the account id, not the zone id.`;
  }
  return 'The proxy deploy failed. If Wrangler printed `fetch failed` or a Cloudflare API error, run npm run proxy again.';
}

/**
 * Runs Wrangler with the proxy's own config, in its account. `show` streams the output, so prompts work. Wrangler is
 * looked up when it runs, after runProxy checked that the dependencies are installed.
 */
function realProxyWrangler(cwd) {
  return (args, { account, show = false, toStderr = false }) =>
    new Promise((resolve) => {
      let out = '';
      const bin = join(dirname(createRequire(join(cwd, 'package.json')).resolve('wrangler/package.json')), 'bin', 'wrangler.js');
      const child = spawn(process.execPath, [bin, ...args], {
        cwd,
        env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account },
        stdio: [show ? 'inherit' : 'ignore', 'pipe', 'pipe'],
      });
      child.stdout.on('data', (chunk) => {
        out += chunk;
        if (show) (toStderr ? process.stderr : process.stdout).write(chunk);
      });
      child.stderr.on('data', (chunk) => {
        out += chunk;
        if (show) process.stderr.write(chunk);
      });
      child.on('close', (code) => resolve({ ok: code === 0, out }));
    });
}

/** What runProxy uses from the machine. The tests pass fakes. */
export function realDeps(cwd = process.cwd()) {
  return {
    cwd,
    env: process.env,
    configDir: configDir(),
    wrangler: makeWrangler(cwd),
    proxyWrangler: realProxyWrangler(cwd),
    hasDnsRecord: (host) => hasDnsRecord(host),
    fetch,
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    stdout: (t) => process.stdout.write(`${t}\n`),
    stderr: (t) => process.stderr.write(`${t}\n`),
  };
}

/**
 * The whole command. Returns the exit code (EXIT in scripts/lib/cli.mjs). With --json, stdout gets one object at the
 * end and the progress goes to stderr. With --dry-run it reads (the login, the Worker's secret names, FounderData's
 * /api/proxy-check, whether the proxy and a DNS record exist) and changes nothing.
 */
export async function runProxy(args, d) {
  const json = args.includes('--json');
  const dry = args.includes('--dry-run');
  const say = json ? d.stderr : d.stdout;
  const actions = [];
  const did = (action, ok = true) => {
    actions.push({ action, ok: !!ok });
    if (!dry) appendAgentLog(d.configDir, { cmd: 'proxy', action, ok });
  };
  const plan = (action) => {
    actions.push({ action });
    say(`  would ${action}`);
  };
  const result = { ok: false, code: EXIT.ERROR, dry_run: dry, host: null, worker: null, origin: null, script_tag: null, actions, next: null };
  const finish = (code, extra = {}) => {
    Object.assign(result, extra, { code, ok: code === EXIT.DONE });
    if (json) d.stdout(JSON.stringify(result));
    return code;
  };
  try {
    return finish(...(await proxySteps(args, d, { dry, json, say, did, plan, result })));
  } catch (e) {
    if (!(e instanceof Exit)) throw e;
    d.stderr(`\n✗ ${e.message}`);
    if (!dry && e.code !== EXIT.DECIDE) appendAgentLog(d.configDir, { cmd: 'proxy', action: `stopped: ${e.extra.need ?? 'error'}`, ok: false });
    return finish(e.code, { error: e.message, ...e.extra });
  }
}

async function proxySteps(args, d, { dry, json, say, did, plan, result }) {
  if (args.includes('--help') || args.includes('-h')) {
    d.stdout(HELP);
    return [EXIT.DONE];
  }
  const { flags, positionals } = parseFlags(args, { values: ['--account', '--origin'] });
  const usage = 'npm run proxy -- stats.acme.example --account <cloudflare account id>';
  if (!positionals.length) throw new Exit(EXIT.DECIDE, `Name the hostname for the tracker: ${usage}`, { need: 'hostname' });
  const host = parseHostname(positionals[0]);
  if (!host) throw new Exit(EXIT.DECIDE, `${positionals[0]} is not a hostname. Use one such as stats.acme.example: ${usage}`, { need: 'hostname' });
  // Wrangler and the API know account ids in lower case; an id typed in capitals is the same account.
  const account = flags['--account']?.toLowerCase();
  if (!account) throw new Exit(EXIT.DECIDE, `--account needs the Cloudflare account that holds ${host}'s zone. Its id is on the zone's Overview page: ${usage}`, { need: 'account' });
  if (!isAccountId(account)) throw new Exit(EXIT.DECIDE, `--account is a Cloudflare account id, 32 hex characters, not ${account}.`, { need: 'account' });
  const { url: origin } = resolveUrl(flags['--origin'], d.configDir, d.env);
  if (!origin) throw new Exit(EXIT.DECIDE, 'No FounderData address. Run npm run setup first, or pass --origin https://founderdata.example.com.', { need: 'origin' });
  let originHost;
  try {
    const u = new URL(origin);
    if (u.protocol !== 'https:') throw new Error();
    originHost = u.hostname;
  } catch {
    throw new Exit(EXIT.DECIDE, `The FounderData address is an https:// URL, not ${origin}.`, { need: 'origin' });
  }
  if (originHost === host) throw new Exit(EXIT.DECIDE, `${host} is the FounderData address itself. Pick another hostname, such as stats.<your site's domain>.`, { need: 'hostname' });
  const worker = proxyWorkerName(host);
  Object.assign(result, { host, worker, origin, script_tag: scriptTag(host) });

  if (!existsSync(join(d.cwd, PROXY_MAIN))) throw new Exit(EXIT.ERROR, `Run this from the repository root (no ${PROXY_MAIN} here).`, { need: 'repository' });
  if (!dependenciesInstalled(d.cwd)) throw new Exit(EXIT.TODO, 'Run `npm install` first.', { need: 'dependencies', command: 'npm install' });

  say('\n▸ Checking the Cloudflare login');
  const who = wranglerLogin(d.wrangler);
  if (!who.loggedIn) throw new Exit(EXIT.HUMAN, 'Not logged in to Cloudflare. Run `npx wrangler login` in a terminal, then run this again.', { need: 'login', command: 'npx wrangler login' });
  if (who.accounts.length && !who.accounts.some((a) => a.id === account)) {
    const list = who.accounts.map((a) => `${a.id} (${a.name})`).join(', ');
    throw new Exit(EXIT.DECIDE, `This login can't reach account ${account}. It has: ${list}.`, { need: 'account', accounts: who.accounts });
  }

  const saved = readSaved(d.configDir, SECRET_FILE);
  const listed = d.wrangler(['secret', 'list'], { capture: true, stdin: 'ignore' });
  if (!listed.ok) {
    throw new Exit(EXIT.ERROR, `Could not list the FounderData Worker's secrets. With several Cloudflare accounts, set CLOUDFLARE_ACCOUNT_ID to the FounderData Worker's:\n${listed.out}`, {
      need: 'retry',
    });
  }
  const names = parseSecretList(listed.out);
  // Without the list it is unknown whether the Worker has PROXY_SECRET, and setting one would replace the proxies' secret.
  if (!names) throw new Exit(EXIT.ERROR, `Could not read the FounderData Worker's secret list from Wrangler. Run the same command again:\n${listed.out}`, { need: 'retry' });
  const workerHasSecret = names.includes('PROXY_SECRET');
  const newSecret = !!flags['--new-secret'];
  const secretFile = shortDir(join(d.configDir, SECRET_FILE));
  // Every running proxy sends the Worker's PROXY_SECRET. A new one here would make them all answer 403.
  if (!saved && workerHasSecret && !newSecret) {
    throw new Exit(
      EXIT.DECIDE,
      `The FounderData Worker already has a PROXY_SECRET, and this machine has no ${secretFile}. Copy ${secretFile} from the machine that ran npm run proxy first, then run this again. Or pass --new-secret to replace the secret on purpose: every proxy hostname then needs npm run proxy again, and until then its visits are refused.`,
      { need: 'secret' },
    );
  }
  say(`\n▸ Checking FounderData at ${origin}`);
  // A secret this run is about to set on the Worker can't be checked there yet.
  await checkOrigin(d, origin, { secret: workerHasSecret && !newSecret ? saved : null, secretFile });

  const dir = mkdtempSync(join(tmpdir(), 'founderdata-proxy-'));
  try {
    const configFile = join(dir, 'wrangler.json');
    writeFileSync(configFile, proxyConfig({ host, account, origin, main: join(d.cwd, PROXY_MAIN) }));
    const exists = await proxyExists(d, worker, configFile, account);
    // A custom domain replaces the hostname's DNS record without asking when Wrangler runs without a terminal.
    if (!exists && !flags['--replace'] && (await dnsRecordOf(d, host))) {
      throw new Exit(
        EXIT.DECIDE,
        `${host} already has a DNS record, or a wildcard record covers it. The proxy's custom domain would replace it. Pick a hostname without one, or run this again with --replace.`,
        { need: 'hostname' },
      );
    }

    if (dry) {
      say('\n▸ Dry run: nothing below happens until you run it without --dry-run');
      if (newSecret && workerHasSecret) plan('replace PROXY_SECRET on the FounderData Worker, after which every other proxy hostname needs npm run proxy again');
      else if (newSecret || !saved || !workerHasSecret) plan('set PROXY_SECRET on the FounderData Worker');
      if (newSecret) plan(`save the new proxy secret in ${join(d.configDir, SECRET_FILE)}`);
      else if (!saved) plan(`save the proxy secret in ${join(d.configDir, SECRET_FILE)}`);
      plan(`${exists ? 'update' : 'deploy'} the Worker ${worker} in account ${account} on https://${host}, forwarding to ${origin}`);
      plan(`check https://${host}/api/proxy-check`);
      return [EXIT.DONE, { next: 'Run it again without --dry-run to do this.' }];
    }

    say('\n▸ The shared secret');
    const fresh = newSecret || !saved;
    const secret = fresh ? randomBytes(32).toString('hex') : saved;
    // The Worker first, the file after: a failed put leaves this machine with the secret the Worker still has.
    if (fresh || !workerHasSecret) {
      const put = d.wrangler(['secret', 'put', 'PROXY_SECRET'], { input: secret });
      did('set PROXY_SECRET on the FounderData Worker', put.ok);
      if (!put.ok) throw new Exit(EXIT.ERROR, `Could not set PROXY_SECRET on the FounderData Worker. Run the same command again:\n${put.out}`, { need: 'retry' });
      say('  PROXY_SECRET set on the FounderData Worker');
      if (workerHasSecret) say('  note: the Worker had another PROXY_SECRET. Run npm run proxy again for every other proxy hostname, so they send the new one.');
    } else say('  PROXY_SECRET is already on the FounderData Worker');
    if (fresh) {
      writeSaved(d.configDir, SECRET_FILE, secret);
      did('create the proxy secret file');
    }
    say(`  ${secretFile}${fresh ? ' (new)' : ''}`);

    say(`\n▸ Deploying ${worker} on ${host}`);
    const secretsFile = join(dir, 'secrets.json');
    writeFileSync(secretsFile, JSON.stringify({ PROXY_SECRET: secret }), { mode: 0o600 });
    const deployed = await d.proxyWrangler(['deploy', '--config', configFile, '--secrets-file', secretsFile], { account, show: true, toStderr: json });
    did(`deploy the proxy Worker ${worker} on ${host}`, deployed.ok);
    if (!deployed.ok) throw new Exit(EXIT.ERROR, deployError(deployed.out, host, account), { need: 'deploy' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  say(`\n▸ Checking https://${host}/api/proxy-check (a new hostname can take a few minutes for its certificate)`);
  const check = await checkProxy(d, host);
  did(`check https://${host}/api/proxy-check`, check.ok);
  if (check.refused) {
    const sync = /does not match/.test(check.refused)
      ? `\nThe FounderData Worker has another PROXY_SECRET than ${secretFile}, set from another machine or an earlier file. Copy that machine's file here and run this again. Or run this again with --new-secret to replace the Worker's secret, then run npm run proxy again for every other proxy hostname.`
      : '';
    throw new Exit(EXIT.ERROR, `https://${host} answered: ${check.refused}${sync}`, { need: 'secret' });
  }
  if (!check.ok) {
    const cached = check.last === 'ENOTFOUND' ? ' If this machine looked the name up before it existed, its DNS cache can keep saying so for up to 30 minutes.' : '';
    const next = `https://${host} does not answer through the proxy yet (${check.last}).${cached} Run the same command again in a few minutes to check; it changes nothing that is already in place.`;
    say(`\n${next}`);
    return [EXIT.TODO, { next }];
  }
  say(`\n✓ The tracker loads from https://${host}${check.country ? `. Your request came from ${check.country}` : ''}.`);
  say(`  Script tag (put each site's id in place of SITE_ID):\n  ${scriptTag(host)}`);
  return [EXIT.DONE, { country: check.country, next: 'Replace each site\'s script tag with the one above.' }];
}

/**
 * Asks FounderData itself, before anything changes, whether it can work with the proxy: it has /api/proxy-check, and it
 * takes `secret`, the saved one this run would deploy (null when there is none to check). Anything else is an Exit.
 */
async function checkOrigin(d, origin, { secret, secretFile }) {
  const url = `${origin.replace(/\/+$/, '')}/api/proxy-check`;
  const ask = async (headers) => {
    let res;
    try {
      // The proxy doesn't follow redirects either, and a redirect would carry the secret to another host.
      res = await d.fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    } catch (e) {
      throw unusable(e.cause?.code ?? e.name);
    }
    return { status: res.status, ok: res.ok, body: await res.json().catch(() => null) };
  };
  const unusable = (why) => new Exit(EXIT.ERROR, `${url} did not answer as FounderData does (${why}). Nothing was changed. Check the address and run this again.`, { need: 'origin' });
  const outdated = () =>
    new Exit(EXIT.TODO, `The FounderData Worker at ${origin} does not support the proxy yet. Deploy FounderData first with \`npm run deploy\`, then run this again. Nothing was changed.`, {
      need: 'deploy',
      command: 'npm run deploy',
    });

  const plain = await ask({});
  if (plain.status === 404) throw outdated();
  if (!plain.ok) throw unusable(`HTTP ${plain.status}`);
  if (!plain.body?.via) throw unusable('not a FounderData answer');
  if (!secret) return;

  // 192.0.2.1 is a documentation address: the Worker wants a visitor, and this route stores nothing.
  const signed = await ask({ [PROXY_HEADER]: secret, [CLIENT_HEADER]: encodeURIComponent(JSON.stringify({ ip: '192.0.2.1' })) });
  if (signed.status === 403) {
    throw new Exit(
      EXIT.DECIDE,
      `FounderData refused the secret in ${secretFile}: ${signed.body?.error ?? 'HTTP 403'}\nNothing was changed. Another machine probably replaced PROXY_SECRET: copy its ${secretFile} here and run this again. Or pass --new-secret to replace the secret on purpose: every other proxy hostname then needs npm run proxy again. If PROXY_SECRET was set within the last minute, wait and run this again first.`,
      { need: 'secret' },
    );
  }
  if (!signed.ok) throw unusable(`HTTP ${signed.status}`);
  // The route is there but the header went unread: a build from before the header had its current name.
  if (signed.body?.via !== 'proxy') throw outdated();
}

/**
 * Whether the proxy Worker exists. Only the API's not-found answer, error 10007, which Wrangler 4.164 prints as
 * `[code: 10007]`, means no. Any other failure (no network, an expired login) is an Exit: the DNS check after it would
 * find the proxy's own record and ask for --replace.
 */
async function proxyExists(d, worker, configFile, account) {
  const listed = await d.proxyWrangler(['deployments', 'list', '--name', worker, '--json', '--config', configFile], { account });
  if (listed.ok) return true;
  if (/\[code: 10007\]/.test(listed.out)) return false;
  throw new Exit(EXIT.ERROR, `Could not ask Cloudflare whether the proxy Worker ${worker} exists. Run the same command again:\n${listed.out}`, { need: 'retry' });
}

/** hasDnsRecord, with a lookup that failed for another reason than "no record" as an Exit. */
async function dnsRecordOf(d, host) {
  try {
    return await d.hasDnsRecord(host);
  } catch (e) {
    throw new Exit(
      EXIT.ERROR,
      `Could not look up ${host} in DNS (${e.code ?? e.message}), so it is unknown whether the proxy would replace a record. Check the connection and run this again.`,
      { need: 'retry' },
    );
  }
}

/**
 * Polls /api/proxy-check until it answers via "proxy". A 403 that lasts past SECRET_SETTLE_MS is the Worker refusing
 * the proxy's secret: `refused` holds its message. Anything else (no DNS yet, no certificate yet) is retried.
 */
async function checkProxy(d, host) {
  const start = d.now();
  let last = 'no answer';
  for (;;) {
    try {
      const res = await d.fetch(`https://${host}/api/proxy-check`, { signal: AbortSignal.timeout(10_000) });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.via === 'proxy') return { ok: true, country: body.country ?? null };
      if (res.status === 403 && d.now() - start >= SECRET_SETTLE_MS) return { ok: false, refused: body?.error ?? 'HTTP 403' };
      last = res.ok ? `it answered via ${body?.via ?? 'something else'}` : `HTTP ${res.status}`;
    } catch (e) {
      last = e.cause?.code ?? e.name ?? 'no answer';
    }
    if (d.now() - start >= CHECK_MS) return { ok: false, last };
    await d.sleep(CHECK_EVERY_MS);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runProxy(process.argv.slice(2), realDeps()).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`\n✗ ${e.message}`);
      process.exit(EXIT.ERROR);
    },
  );
}
