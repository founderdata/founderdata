// Fills the LOCAL database with 60 days of fake data for three demo sites, so every part of the dashboard has
// something to show:
// - ShipKit (demo0001): a SaaS website paid through Dodo Payments and Stripe, with named customers and renewals, and
//   Stripe subscriptions on monthly and annual plans (an upgrade, cancellations, failed payments).
// - Habitly (demo0002): an iOS app with onboarding, paywalls, App Store trials and purchases on weekly and yearly plans,
//   Apple Search Ads installs, consented installs (retention) and Apple's sales report (App Store tab).
// - Indie Notes (demo0003): a small blog that stopped sending visits 5 days ago, so Home shows a quiet site. It has no
//   growth plan, only an item the owner handed to the agent, so the Plan page's empty state can be judged.
// - Tabsaver (demo0004): a Chrome extension (product type extension): install, active and uninstall events.
// - Indie Weekly (demo0005): a newsletter (product type newsletter): subscribe, unsubscribe and open events.
// ShipKit also gets an SEO snapshot (docs/SEO.md): 60 days of Search Console rows with three decaying pages, keyword
// targets, an SEO plan, a ship log and an AI answer panel, so the SEO tab shows every card.
// Right now: 17 visitors online in 14 countries (plus any the 60 days above leave there), with payments, a trial and a signup in the last hour, so the
// live globe (GET /api/live) has something to show; every visit in a known city carries coarse coordinates.
// The rows look like the ones the Worker writes: src/worker/collect.ts (web), app.ts (app), appstore.ts (App Store
// purchases and trials), stripe.ts and payments.ts (web payments), ascsales.ts (Apple's report), subscriptions.ts
// (one row per subscription, the Subscriptions tab), seo.ts (SEO snapshot parts, stored as text).
// The agent loop (last block of the file): ShipKit and Habitly each get a growth plan the way the Worker writes it
// (pro/worker/plan.ts, plan-store.ts), with goals, rules, tasks, sessions and check-ins, a Decide question on Habitly,
// owner tasks, an agent API key that called 25 minutes ago, and mail threads from three ShipKit buyers with the agent's
// flag and draft on them (pro/worker/today/, pro/worker/mail/), so Needs you, the Plan page and the Inbox have an agent
// to show. Every row is replaced on each run, so seeding twice leaves the same state.
// Growth on autopilot with proof (round 2): ShipKit's link targets in every status (two drafted, one live and seen on its page),
// two closed changes with their results kept on the tasks (the Pro price went up and revenue per visitor rose, a home page video
// made it fall and was taken out), three weekly AI answer checks on four engines with a rising mention rate and one prompt that
// stopped naming ShipKit, 30 days of Google ranks that agree with the Keywords table, four weekly backlink snapshots, plans for
// Indie Weekly (nothing to report) and Tabsaver (a short task list, recovered from a 2-day outage), and a clean handoff queue and
// Needs you list on every reseed (no rq- tasks and no hide or mute rows survive).
// Round 3: ShipKit's first goal is reached and stamped (reached_on), it has a goal for AI answers that carries the agent's own count
// (plan goals measure no AI metric), a check-in from yesterday with today's numbers, and the home page video says when it was taken
// out. Habitly's rules and reach agree (it edits the store listing through App Store Connect, it cannot ship a build) and it has an
// App Store downloads goal.
// Freshness: every product but Indie Notes has an event within the last hour; Indie Notes is quiet for 5 days.
// Usage: npm run seed (runs this, then loads .wrangler/seed.sql into the local DB binding)
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const DAY = 86_400_000;
const now = Date.now();
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
const between = (lo, hi) => lo + Math.floor(rand() * (hi - lo));
const weighted = (pairs) => {
  const total = pairs.reduce((a, [, w]) => a + w, 0);
  let r = rand() * total;
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v;
  return pairs[0][0];
};
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, () => Math.floor(rand() * 16).toString(16));
const json = (o) => (o ? JSON.stringify(o) : null);
const day = (ts) => new Date(ts).toISOString().slice(0, 10);
// Subscription details (plans, cancellations, failed payments) draw from their own sequence, so the visits and
// payments above them stay the same as before subscriptions were seeded.
let subSeed = 7;
const subRand = () => ((subSeed = (subSeed * 16807) % 2147483647) - 1) / 2147483646;
const PERIOD = { week: 7 * DAY, month: 30 * DAY, year: 365 * DAY };
const PER_MONTH = { week: 52 / 12, month: 1, year: 1 / 12 };
/** One subscriptions row, its status from its times like statusOf() in src/worker/subscriptions.ts. */
function insertSub(r) {
  const status = r.ended_at
    ? 'expired'
    : r.billing_issue_at && r.billing_issue_at > (r.renewed_at ?? 0)
      ? 'past_due'
      : r.canceled_at
        ? 'canceled'
        : r.paid_at
          ? 'active'
          : 'trialing';
  const mrr = r.amount ? Math.round(r.amount * PER_MONTH[r.interval]) : null;
  insert('subscriptions', {
    site_id: r.site_id, id: r.id, provider: r.provider, customer_id: r.customer_id, visitor_id: r.visitor_id, session_id: r.session_id,
    channel: r.channel ?? null, source: r.source ?? null, source_domain: r.source_domain ?? null, campaign: r.campaign ?? null, product: r.product,
    status, currency: 'USD', amount: r.amount, interval: r.interval, interval_count: 1, mrr, first_mrr: r.paid_at ? (r.first_mrr ?? mrr) : null,
    mrr_changed_at: r.mrr_changed_at ?? null, trial_start: r.trial_start ?? null, trial_end: r.trial_end ?? null, started_at: r.trial_start ?? r.paid_at,
    paid_at: r.paid_at ?? null, renewed_at: r.renewed_at ?? null, expires_at: r.expires_at, canceled_at: r.canceled_at ?? null, ended_at: r.ended_at ?? null,
    billing_issue_at: r.billing_issue_at ?? null, sandbox: 0, updated_at: Math.min(now, r.updated_at ?? now), rev: 1,
  });
}

const out = [];
// Round 7 (plan 5.1): statements that must run after every row is in, such as a site switch on the sites row the
// flush writes (sites.exp_live, sites.surveys, maps_on, errors_on). Each lane's block below pushes into it.
const late = [];
// The text of each mail message the agent block seeds, put in the local R2 bucket after the SQL is written.
const mailBodies = [];
// Rows wait here per table and column list, and leave as multi-row INSERTs of up to ~90 KB (D1 takes 100 KB per
// statement). Some 1,500 statements load in seconds; one statement per row took minutes.
const rowsByTarget = new Map();
/**
 * Coarse coordinates of the demo cities, one decimal like the Worker stores them (collect.ts coarseCoord), so the live
 * globe (GET /api/live) has points. A session in a city not listed keeps lat and lon null, as an old visit would.
 */
const CITY_COORDS = {
  'San Francisco': [37.8, -122.4], 'New York': [40.7, -74], London: [51.5, -0.1], Bengaluru: [13, 77.6], Mumbai: [19.1, 72.9],
  Berlin: [52.5, 13.4], Paris: [48.9, 2.4], Toronto: [43.7, -79.4], Singapore: [1.3, 103.8], Madrid: [40.4, -3.7],
  'São Paulo': [-23.6, -46.6], Amsterdam: [52.4, 4.9], Tokyo: [35.7, 139.7], Sydney: [-33.9, 151.2], Austin: [30.3, -97.7],
  'Mexico City': [19.4, -99.1], Seoul: [37.6, 127], Stockholm: [59.3, 18.1],
};
/** One row; the keys are the column names. */
// The buyers of ShipKit (a payment with an email), for the mail the agent block seeds: their name, address and last payment.
const shipkitBuyers = new Map();
// The visits and payments of ShipKit (and the visits of Tabsaver and Indie Weekly) as they go in, so the agent block can
// give each closed change its verdict and each goal its number from the same rows the Worker will read.
const tally = { sessions: [], payments: [], notes: [], downloads: [] };
const insert = (table, row) => {
  if (table === 'sessions' && ['demo0001', 'demo0004', 'demo0005'].includes(row.site_id)) {
    tally.sessions.push({ site_id: row.site_id, id: row.id, visitor_id: row.visitor_id, started_at: row.started_at, entry_page: row.entry_page ?? null });
  }
  if (table === 'payments' && row.site_id === 'demo0001') tally.payments.push(row);
  if (table === 'notes' && row.site_id === 'demo0001') tally.notes.push(row);
  if (table === 'asc_sales' && row.kind === 'download') tally.downloads.push({ date: row.report_date, units: row.units });
  if (table === 'payments' && row.site_id === 'demo0001' && row.email && row.kind === 'payment' && !String(row.provider).includes('sandbox')) {
    const before = shipkitBuyers.get(row.email);
    shipkitBuyers.set(row.email, { email: row.email, name: row.name ?? before?.name ?? null, paidAt: Math.max(row.ts ?? 0, before?.paidAt ?? 0) });
  }
  if (table === 'sessions' && !('lat' in row)) {
    const at = CITY_COORDS[row.city] ?? [null, null];
    row = { ...row, lat: at[0], lon: at[1] };
  }
  const target = `${table} (${Object.keys(row).join(', ')})`;
  if (!rowsByTarget.has(target)) rowsByTarget.set(target, []);
  rowsByTarget.get(target).push(`(${Object.values(row).map(q).join(', ')})`);
};
function flushInserts() {
  for (const [target, rows] of rowsByTarget) {
    let chunk = [];
    let size = 0;
    const flush = () => chunk.length && out.push(`INSERT INTO ${target} VALUES ${chunk.join(', ')};`);
    for (const r of rows) {
      if (size + r.length > 90_000) {
        flush();
        chunk = [];
        size = 0;
      }
      chunk.push(r);
      size += r.length + 2;
    }
    flush();
  }
}
/** A session's events, as rows of the events table. */
const insertEvents = (siteId, sid, vid, events) => {
  for (const e of events) insert('events', { site_id: siteId, session_id: sid, visitor_id: vid, ts: e.ts, type: e.type, name: e.name ?? null, path: e.path ?? null, props: json(e.props) });
};

const SITE_IDS = ['demo0001', 'demo0002', 'demo0003', 'demo0004', 'demo0005'];
const ids = SITE_IDS.map(q).join(', ');
for (const table of ['events', 'sessions', 'visitors', 'payments', 'payment_claims', 'funnels', 'subscription_signals', 'subscriptions', 'stripe_objects', 'seo_snapshots', 'site_usage', 'asc_sales', 'notes', 'aso_keywords', 'aso_settings', 'aso_snapshots', 'aso_reviews', 'alert_rules', 'replays', 'plans', 'plan_versions', 'plan_tasks', 'plan_sessions', 'plan_reviews', 'link_targets', 'research', 'ai_answers', 'ai_prompts', 'ai_settings', 'ai_spend', 'ai_failures', 'rank_settings', 'rank_keywords', 'rank_removed', 'ranks', 'dfs_spend']) {
  out.push(`DELETE FROM ${table} WHERE site_id IN (${ids});`);
}
out.push(`DELETE FROM sites WHERE id IN (${ids});`);
// Rows without a site id: the demo's rules for all sites and its scoped API keys.
out.push(`DELETE FROM alert_rules WHERE id LIKE 'ar_demo_%';`);
out.push(`DELETE FROM api_keys WHERE id LIKE 'demo_%';`);
// A clean start on every reseed (Needs you and Plan): the tasks handed to the agent from the dashboard (plan_tasks with an
// rq- id or a request) go with the site's other plan_tasks above, and the Done and Snooze rows (today_mutes, key hide:<row id>,
// and the Fix cards a reviewer muted) have no site column, so the table is emptied. The seeded handoffs are inserted again below.
out.push(`DELETE FROM plan_tasks WHERE site_id IN (${ids}) AND ((id >= 'rq-' AND id < 'rq.') OR request IS NOT NULL);`);
out.push(`DELETE FROM today_mutes;`);

const COUNTRIES = [['US', 'California', 'San Francisco'], ['US', 'New York', 'New York'], ['GB', 'England', 'London'], ['IN', 'Karnataka', 'Bengaluru'], ['IN', 'Maharashtra', 'Mumbai'], ['DE', 'Berlin', 'Berlin'], ['FR', 'Île-de-France', 'Paris'], ['CA', 'Ontario', 'Toronto'], ['SG', 'Singapore', 'Singapore'], ['ES', 'Madrid', 'Madrid'], ['BR', 'São Paulo', 'São Paulo'], ['NL', 'North Holland', 'Amsterdam']];
const FIRST = ['Vlad', 'Jordan', 'Ricardo', 'Mia', 'Jack', 'Aisha', 'Lucas', 'Priya', 'Noah', 'Emma', 'Ravi', 'Sofia', 'Liam', 'Chloe', 'Tomás', 'Hana', 'Oliver', 'Zara', 'Mateo', 'Ines'];
const LAST = ['Petrov', 'Lee', 'Alves', 'Schmidt', 'Turner', 'Khan', 'Martin', 'Sharma', 'Kim', 'Rossi', 'Patel', 'Garcia', 'Chen', 'Dubois', 'Novak', 'Okafor'];
const person = () => {
  const name = `${pick(FIRST)} ${pick(LAST)}`;
  return { name, email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com` };
};

// ---------- 1. ShipKit: a SaaS website (src/worker/collect.ts writes these rows)

const shipkit = 'demo0001';
const SOURCES = [
  [{ source: 'X', channel: 'Organic Social', referrer: 't.co', domain: 't.co' }, 28],
  [{ source: 'Direct/None', channel: 'Direct', referrer: null, domain: null }, 22],
  [{ source: 'Google', channel: 'Organic Search', referrer: 'www.google.com', domain: 'google.com' }, 14],
  [{ source: 'Indie Hackers', channel: 'Referral', referrer: 'www.indiehackers.com', domain: 'indiehackers.com' }, 9],
  [{ source: 'Reddit', channel: 'Organic Social', referrer: 'www.reddit.com/r/SaaS', domain: 'reddit.com' }, 6],
  [{ source: 'YouTube', channel: 'Organic Social', referrer: 'www.youtube.com', domain: 'youtube.com' }, 4],
  [{ source: 'ChatGPT', channel: 'AI', referrer: 'chatgpt.com', domain: 'chatgpt.com' }, 4],
  [{ source: 'LinkedIn', channel: 'Organic Social', referrer: 'www.linkedin.com', domain: 'linkedin.com' }, 3],
  [{ source: 'Medium', channel: 'Referral', referrer: 'medium.com/@you/how-i-built', domain: 'medium.com' }, 3],
  [{ source: 'Product Hunt', channel: 'Referral', referrer: 'www.producthunt.com', domain: 'producthunt.com' }, 3],
  [{ source: 'Threads', channel: 'Organic Social', referrer: 'www.threads.net', domain: 'threads.net' }, 2],
  [{ source: 'Perplexity', channel: 'AI', referrer: 'www.perplexity.ai', domain: 'perplexity.ai' }, 1],
];
// Google visits land on the blog posts Search Console ranks, the three decaying ones included (SEO snapshot below).
const SEARCH_ENTRIES = ['/blog/seo-for-saas', '/blog/seo-for-saas', '/blog/how-to-get-first-customers', '/blog/how-to-get-first-customers', '/', '/blog/saas-landing-page-checklist', '/blog/stripe-vs-paddle-for-indie-saas', '/blog/nextjs-saas-boilerplate'];
const CAMPAIGNS = { X: ['launch-tweet', 'build-in-public-thread', 'revenue-screenshot'], Medium: ['how-i-built-article'], LinkedIn: ['founder-post'] };
const PAGES = ['/', '/', '/', '/pricing', '/blog/seo-for-saas', '/blog/how-to-get-first-customers', '/features', '/docs', '/changelog', '/about'];
const DEVICES = [[['Chrome', 'Mac OS', 'Desktop'], 40], [['Safari', 'Mac OS', 'Desktop'], 12], [['Mobile Safari', 'iOS', 'Mobile'], 18], [['Chrome', 'Windows', 'Desktop'], 14], [['Chrome', 'Android', 'Mobile'], 8], [['Firefox', 'Linux', 'Desktop'], 4], [['Edge', 'Windows', 'Desktop'], 3], [['Twitter', 'iOS', 'Mobile'], 3]];
// Dodo sells lifetime licenses; Stripe sells the plans: monthly ones renew every 30 days, annual ones cost 10 months.
const LICENSES = [4900, 9900, 9900, 16900, 29900];
const PLANS = [['shipkit_starter_monthly', 1900], ['shipkit_pro_monthly', 4900]];

insert('sites', {
  id: shipkit, name: 'ShipKit', domain: 'shipkit.example.com', timezone: 'UTC', currency: 'USD', api_key: 'rt_demo_key',
  dodo_webhook_secret: 'whsec_demo_dodo', stripe_webhook_secret: 'whsec_demo_stripe', created_at: now - 75 * DAY,
  // Its primary goal is the account signup, so the Content tab can sort entry pages by signups.
  primary_goal: 'signup', primary_goal_label: 'Signups',
});
insert('funnels', { id: 'fun00001', site_id: shipkit, name: 'Landing → Checkout', steps: JSON.stringify([{ type: 'page', value: '/' }, { type: 'page', value: '/pricing' }, { type: 'goal', value: 'checkout_click' }]), created_at: now });

let payN = 0;
let stripeN = 0;
for (let d = 59; d >= 0; d--) {
  const spike = d === 9 ? 3.2 : d === 24 ? 1.8 : 1;
  const growth = 1 - d / 150; // traffic grew about 40% over the two months
  const sessionsToday = Math.round((120 + rand() * 90 + Math.sin(d / 2) * 40) * spike * growth);
  for (let i = 0; i < sessionsToday; i++) {
    const start = now - d * DAY - Math.floor(rand() * DAY);
    if (start > now) continue;
    const src = weighted(SOURCES);
    const s = d === 9 && rand() < 0.6 ? SOURCES[0][0] : src;
    const vid = uuid(), sid = uuid();
    const [country, region, city] = pick(COUNTRIES);
    const [browser, os, device] = weighted(DEVICES);
    const camp = CAMPAIGNS[s.source] && rand() < 0.7 ? pick(CAMPAIGNS[s.source]) : null;
    const entry = s.source === 'Google' ? pick(SEARCH_ENTRIES) : s.source === 'Medium' ? '/blog/how-to-get-first-customers' : pick(PAGES.slice(0, 5));
    const bounce = rand() < 0.62;
    const pages = [entry];
    if (!bounce) for (let k = 0, n = 1 + Math.floor(rand() * 4); k < n; k++) pages.push(pick(PAGES));
    const wantsToBuy = !bounce && rand() < (s.channel === 'Direct' ? 0.05 : s.source === 'X' ? 0.045 : 0.03);
    if (wantsToBuy && !pages.includes('/pricing')) pages.push('/pricing');
    const duration = bounce ? Math.floor(rand() * 25_000) : Math.floor(20_000 + rand() * 300_000);
    let t = start;
    const events = [];
    for (const p of pages) {
      events.push({ ts: t, type: 'pageview', path: p });
      // The pricing page is the website's paywall (docs/APP-EVENTS.md section 5), so the Drop-off view sees it.
      if (p === '/pricing' && !events.some((e) => e.name === 'paywall_view')) events.push({ ts: t + 500, type: 'goal', name: 'paywall_view', path: p, props: { source: 'pricing' } });
      t += Math.floor(duration / pages.length);
    }
    // Signup: flow_start when the form opens, then an account (identify) or a validation error.
    let who = null;
    if (!bounce && rand() < 0.25) {
      events.push({ ts: t, type: 'goal', name: 'signup_click', path: pages.at(-1) }, { ts: t + 300, type: 'goal', name: 'flow_start', path: pages.at(-1), props: { flow: 'signup' } });
      if (chance(0.06)) events.push({ ts: t + 9000, type: 'goal', name: 'email_invalid', path: pages.at(-1), props: { reason: 'typo', step: 'account' } });
      else if (chance(0.55)) {
        who = person();
        events.push({ ts: t + 8000, type: 'goal', name: 'signup', path: pages.at(-1) });
      }
    }
    const plan = wantsToBuy && chance(0.35) ? pick(PLANS) : null;
    if (wantsToBuy) {
      events.push(
        { ts: t + 1000, type: 'goal', name: 'checkout_click', path: '/pricing' },
        { ts: t + 1100, type: 'goal', name: 'purchase_start', path: '/pricing', props: { source: 'pricing', product: plan ? plan[0] : 'shipkit_license' } },
        { ts: t + 2000, type: 'outbound', name: plan ? 'https://checkout.stripe.com/c/pay/cs_live_demo' : 'https://checkout.dodopayments.com/buy/pdt_pro', path: '/pricing' },
      );
    } else if (!bounce && rand() < 0.1) events.push({ ts: t, type: 'outbound', name: pick(['https://github.com/shipkit', 'https://x.com/shipkit', 'https://discord.gg/shipkit']), path: pages.at(-1) });

    const paid = wantsToBuy && rand() < 0.75;
    if (wantsToBuy && !paid && chance(0.4)) events.push({ ts: t + 60_000, type: 'goal', name: 'checkout_error', path: '/pricing', props: { reason: pick(['card_declined', 'card_declined', '3ds_failed']), step: 'payment' } });
    if (paid) who ??= person();
    const goals = events.filter((e) => e.type === 'goal').length;
    const last = Math.min(now, Math.max(...events.map((e) => e.ts)) + 5000);

    insert('visitors', {
      site_id: shipkit, id: vid, first_seen: start - (paid && rand() < 0.5 ? Math.floor(rand() * 10 * DAY) : 0),
      user_id: who ? `usr_${vid.slice(0, 8)}` : null, name: who?.name ?? null, email: who?.email ?? null,
    });
    insert('sessions', {
      site_id: shipkit, id: sid, visitor_id: vid, started_at: start, last_seen_at: last, duration, pageviews: pages.length, goals,
      hostname: 'shipkit.example.com', entry_page: entry, exit_page: pages.at(-1), referrer: s.referrer, referrer_domain: s.domain,
      source: s.source, channel: s.channel, utm_source: camp ? s.source.toLowerCase() : null, utm_medium: camp ? 'social' : null, utm_campaign: camp,
      country, region, city, browser, os, device,
    });
    insertEvents(shipkit, sid, vid, events);
    if (!paid) continue;

    const ts = Math.min(t + 60_000, now - 1000);
    const buyer = { site_id: shipkit, kind: 'payment', currency: 'USD', visitor_id: vid, session_id: sid, email: who.email, name: who.name };
    if (!plan) {
      // Dodo: checkout metadata names the visitor; a few are linked by the return page or the checkout click time instead.
      insert('payments', { ...buyer, id: `pay_demo_${++payN}`, provider: 'dodo', ts, amount: pick(LICENSES), customer_id: `cus_${payN}`, matched_by: weighted([['metadata', 80], ['return_page', 15], ['timing', 5]]) });
      continue;
    }
    // Stripe: a subscription. Its renewals are credited to the session of the first payment.
    const n = ++stripeN;
    const annual = subRand() < 0.25;
    const interval = annual ? 'year' : 'month';
    const product = annual ? plan[0].replace('_monthly', '_annual') : plan[0];
    const sub = { ...buyer, provider: 'stripe', amount: annual ? plan[1] * 10 : plan[1], customer_id: `cus_demo_${n}`, subscription_id: `sub_demo_${n}`, product, matched_by: 'metadata' };
    insert('payments', { ...sub, id: `pi_demo_${n}`, ts, renewal: 0 });
    // A starter plan now and then moves up to pro at its first renewal.
    const upgrade = !annual && plan[1] === 1900 && subRand() < 0.3;
    // Two of them had their latest renewal fail: no payment, past due since.
    const failsAt = !annual && [2, 9].includes(n % 11) ? Math.floor((now - ts) / (30 * DAY)) : 0;
    let renewed = ts, amount = sub.amount, changedAt = null, endedAt = null, failedAt = null;
    for (let m = 1; !annual && ts + m * 30 * DAY < now; m++) {
      if (chance(0.12)) {
        endedAt = ts + m * 30 * DAY; // cancelled: it ran out at the end of the period paid for
        break;
      }
      if (m === failsAt) {
        failedAt = ts + m * 30 * DAY;
        break;
      }
      if (upgrade && m === 1) [amount, changedAt] = [4900, ts + 30 * DAY];
      renewed = ts + m * 30 * DAY;
      insert('payments', { ...sub, id: `pi_demo_${n}_r${m}`, ts: renewed, renewal: 1, amount, product: upgrade && m >= 1 ? 'shipkit_pro_monthly' : product });
    }
    // One refund, a week after the payment (stripe.ts stores it as a negative row).
    if (n === 3) insert('payments', { ...sub, id: 're_demo_1', ts: Math.min(ts + 7 * DAY, now - 1000), amount: -plan[1], kind: 'refund' });
    // Its row in subscriptions: cancelled ones turned auto-renew off some days before the end, and a few running ones
    // will not renew.
    const expires = renewed + PERIOD[interval];
    const canceledAt = endedAt ? endedAt - Math.floor(subRand() * 20 * DAY) : !failedAt && subRand() < 0.1 ? Math.min(now - DAY, renewed + 3 * DAY) : null;
    insertSub({
      site_id: shipkit, id: sub.subscription_id, provider: 'stripe', customer_id: sub.customer_id, visitor_id: vid, session_id: sid,
      channel: s.channel, source: s.source, source_domain: s.domain, campaign: camp, product: upgrade && changedAt ? 'shipkit_pro_monthly' : product,
      amount, interval, first_mrr: Math.round(sub.amount * PER_MONTH[interval]), mrr_changed_at: changedAt, paid_at: ts, renewed_at: renewed,
      expires_at: expires, canceled_at: canceledAt, ended_at: endedAt, billing_issue_at: failedAt, updated_at: endedAt ?? failedAt ?? renewed,
    });
  }
}
// A Dodo payment that no visitor matches: the dashboard shows it as "not linked".
const stray = person();
insert('payments', { id: 'pay_demo_unlinked', site_id: shipkit, provider: 'dodo', ts: now - 2 * DAY, amount: 9900, kind: 'payment', currency: 'USD', customer_id: 'cus_unlinked', email: stray.email, name: stray.name });
// Visits from AI assistants beyond the two in SOURCES, and the buyers some of them sent, so the AI channel has revenue
// and the Content tab's AI card has a row per assistant. Own random sequence: the rows above stay the same.
{
  let s = 23;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const at = (list) => list[Math.floor(r() * list.length)];
  const id = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, () => Math.floor(r() * 16).toString(16));
  const buyer = () => {
    const name = `${at(FIRST)} ${at(LAST)}`;
    return { name, email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com` };
  };
  const AI = {
    ChatGPT: { referrer: 'chatgpt.com', domain: 'chatgpt.com' },
    Claude: { referrer: 'claude.ai', domain: 'claude.ai' },
    Perplexity: { referrer: 'www.perplexity.ai', domain: 'perplexity.ai' },
    Gemini: { referrer: 'gemini.google.com', domain: 'gemini.google.com' },
    Copilot: { referrer: 'copilot.microsoft.com', domain: 'copilot.microsoft.com' },
  };
  const LANDINGS = ['/blog/how-to-get-first-customers', '/blog/saas-pricing-page-examples', '/', '/pricing', '/vs/launchfast', '/docs/stripe-integration', '/blog/stripe-vs-paddle-for-indie-saas'];
  // [assistant, visits over the 60 days, buyers among them]
  const PLAN = [['Claude', 70, 2], ['Gemini', 34, 1], ['Copilot', 16, 0], ['ChatGPT', 0, 3], ['Perplexity', 0, 1]];
  let n = 0;
  for (const [name, visits, buyers] of PLAN) {
    for (let i = 0; i < Math.max(visits, buyers); i++) {
      const buys = i < buyers;
      // Buyers in the last 28 days, so the default 30-day view shows their revenue.
      const start = buys ? now - (2 + Math.floor(r() * 26)) * DAY - Math.floor(r() * DAY) : now - Math.floor(r() * 59 * DAY) - Math.floor(r() * DAY);
      const vid = id(), sid = id();
      const entry = buys ? at(['/blog/how-to-get-first-customers', '/pricing', '/vs/launchfast']) : at(LANDINGS);
      const pages = buys ? [entry, '/pricing'].filter((p, k, a) => a.indexOf(p) === k) : r() < 0.6 ? [entry] : [entry, at(LANDINGS)];
      const [country, region, city] = at(COUNTRIES);
      const who = buys ? buyer() : null;
      const duration = pages.length === 1 ? Math.floor(r() * 25_000) : 40_000 + Math.floor(r() * 200_000);
      const events = pages.map((p, k) => ({ ts: start + k * Math.floor(duration / pages.length), type: 'pageview', path: p }));
      if (buys) events.push({ ts: start + duration, type: 'goal', name: 'checkout_click', path: '/pricing' });
      insert('visitors', { site_id: shipkit, id: vid, first_seen: start, user_id: who ? `usr_${vid.slice(0, 8)}` : null, name: who?.name ?? null, email: who?.email ?? null });
      insert('sessions', {
        site_id: shipkit, id: sid, visitor_id: vid, started_at: start, last_seen_at: start + duration, duration, pageviews: pages.length, goals: buys ? 1 : 0,
        hostname: 'shipkit.example.com', entry_page: entry, exit_page: pages.at(-1), referrer: AI[name].referrer, referrer_domain: AI[name].domain,
        source: name, channel: 'AI', country, region, city, browser: 'Chrome', os: 'Mac OS', device: 'Desktop',
      });
      insertEvents(shipkit, sid, vid, events);
      if (buys) {
        insert('payments', {
          id: `pay_demo_ai_${++n}`, site_id: shipkit, provider: 'dodo', ts: Math.min(now - 1000, start + duration + 60_000), amount: [9900, 16900, 9900, 29900][n % 4],
          kind: 'payment', currency: 'USD', visitor_id: vid, session_id: sid, customer_id: `cus_ai_${n}`, email: who.email, name: who.name, matched_by: 'metadata',
        });
      }
    }
  }
}
// A few people online right now
for (let i = 0; i < 3; i++) {
  const vid = uuid(), sid = uuid();
  insert('visitors', { site_id: shipkit, id: vid, first_seen: now - 60_000 });
  insert('sessions', {
    site_id: shipkit, id: sid, visitor_id: vid, started_at: now - 90_000, last_seen_at: now - 20_000, duration: 60000, pageviews: 2, goals: 0,
    hostname: 'shipkit.example.com', entry_page: '/', exit_page: '/pricing', referrer_domain: 't.co', source: 'X', channel: 'Organic Social',
    country: 'US', browser: 'Chrome', os: 'Mac OS', device: 'Desktop',
  });
}

// ---------- 2. Habitly: an iOS app (src/worker/app.ts writes the sessions and events, appstore.ts the purchases)

const habitly = 'demo0002';
const BUNDLE = 'com.example.habitly';
const APP_HOST = `ios:${BUNDLE}`;
const PRODUCTS = {
  weekly: { id: 'habitly.pro.weekly', title: 'Habitly Pro Weekly', price: 299, type: 'IAY' },
  yearly: { id: 'habitly.pro.yearly', title: 'Habitly Pro Yearly', price: 3999, type: 'IAY' }, // starts with a 7-day free trial
  lifetime: { id: 'habitly.pro.lifetime', title: 'Habitly Pro Lifetime', price: 7999, type: 'IA1' },
};
// Where installs come from. App Store search and browse send no referrer, so they are Direct. Search Ads installs are
// resolved from the AdServices token (src/worker/adservices.ts): campaign, keyword and ad group ids.
const APP_SOURCES = [
  [{ source: 'Direct/None', channel: 'Direct' }, 52],
  [{ source: 'Apple Search Ads', channel: 'Paid', ads: true }, 24],
  [{ source: 'TikTok', channel: 'Organic Social', utm_source: 'tiktok', utm_medium: 'social', utm_campaign: 'morning-routine' }, 11],
  [{ source: 'Instagram', channel: 'Organic Social', utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'streak-reels' }, 6],
  [{ source: 'Newsletter', channel: 'Email', utm_source: 'newsletter', utm_medium: 'email', utm_campaign: 'october-issue' }, 4],
  [{ source: 'Reddit', channel: 'Organic Social', ref: 'reddit' }, 3],
];
const ADS = [
  { campaign: '1874320551', adGroup: '1874350001', keywords: ['1874400101', '1874400102', '1874400103'] }, // brand
  { campaign: '1874320552', adGroup: '1874350002', keywords: ['1874400201', '1874400202'] }, // "habit tracker"
];
const OS = [['iOS 26.1', 46], ['iOS 26.0', 18], ['iOS 18.6', 24], ['iOS 18.5', 8], ['iOS 17.7', 4]];
/** The version a new install gets on day d. 2.4.0 (13 days ago) shortened the reminders step. */
const versionOn = (d) => (d >= 30 ? '2.3.0 (118)' : d >= 13 ? '2.3.1 (121)' : d >= 2 || chance(0.3) ? '2.4.0 (124)' : '2.4.1 (127)');

insert('sites', {
  id: habitly, name: 'Habitly', domain: 'habitly.invalid', timezone: 'UTC', currency: 'USD', api_key: 'rt_demo_key_habitly',
  app_bundle_id: BUNDLE, asc_app_id: '6450000000', asc_sku: 'habitly', created_at: now - 70 * DAY,
});
insert('funnels', { id: 'fun00002', site_id: habitly, name: 'Onboarding → Purchase', steps: JSON.stringify([{ type: 'page', value: '/Onboarding/Welcome' }, { type: 'page', value: '/Onboarding/Paywall' }, { type: 'goal', value: 'purchase_start' }]), created_at: now });

let txN = 0;
const appPayments = []; // also feed Apple's sales report below
const installsByDay = new Map();

/** One app session: its screens and goals as the SDK sends them, written like ingestApp writes them. */
function appSession(install, start, props, build) {
  const sid = uuid();
  const events = [];
  let t = start;
  let screen = null;
  const show = (name) => {
    screen = '/' + name; // screenPath()
    events.push({ ts: t, type: 'pageview', path: screen });
    t += between(2000, 25_000);
  };
  const goal = (name, p) => {
    events.push({ ts: t, type: 'goal', name, path: screen, props: p });
    t += between(300, 4000);
  };
  const result = build({ show, goal, at: () => t, sid }) ?? {};
  const pageviews = events.filter((e) => e.type === 'pageview');
  insert('sessions', {
    site_id: habitly, id: sid, visitor_id: install.vid, started_at: start, last_seen_at: t, duration: t - start, pageviews: pageviews.length,
    goals: events.length - pageviews.length, hostname: APP_HOST, entry_page: pageviews[0]?.path ?? null, exit_page: pageviews.at(-1)?.path ?? null,
    source: install.src.source, channel: install.src.channel, utm_source: install.src.utm_source ?? null, utm_medium: install.src.utm_medium ?? null,
    utm_campaign: install.ad?.campaign ?? install.src.utm_campaign ?? null, utm_term: install.ad?.keyword ?? null, utm_content: install.ad?.adGroup ?? null,
    ref: install.src.ref ?? null, country: install.geo[0], region: install.geo[1], city: install.geo[2], browser: 'App', os: install.os,
    device: install.device, app_version: install.version, props: json(props),
  });
  insertEvents(habitly, sid, install.vid, events);
  return { sid, ...result };
}

/**
 * A verified App Store purchase (appstore.ts recordAppleTransaction). The weekly plan renews every 7 days. A yearly
 * plan after its trial keeps the trial's transaction id as its original one, like StoreKit.
 */
function appStorePurchase(install, sid, ts, product, matchedBy = 'app_event', trial = null) {
  const original = trial?.tx ?? String(2000000700000000 + ++txN);
  const row = {
    site_id: habitly, provider: 'app_store', amount: product.price, kind: 'payment', currency: 'USD', visitor_id: install.vid, session_id: sid,
    matched_by: matchedBy, customer_id: `apple:${original}`, subscription_id: original, product: product.id,
  };
  insert('payments', { ...row, id: `apple_${original}`, ts, renewal: 0 });
  appPayments.push({ ts, product });
  if (product === PRODUCTS.lifetime) return;
  const interval = product === PRODUCTS.weekly ? 'week' : 'year';
  let renewed = ts, endedAt = null;
  for (let m = 1; interval === 'week' && ts + m * 7 * DAY < now; m++) {
    if (subRand() < 0.1) {
      endedAt = ts + m * 7 * DAY; // auto-renew was off: EXPIRED at the end of the week paid for
      break;
    }
    const tx = String(2000000700000000 + ++txN);
    renewed = ts + m * 7 * DAY;
    insert('payments', { ...row, id: `apple_${tx}`, ts: renewed, renewal: 1, matched_by: 'app_account_token' });
    appPayments.push({ ts: renewed, product });
  }
  const canceledAt = endedAt ? endedAt - Math.floor(subRand() * 6 * DAY) : subRand() < (interval === 'year' ? 0.15 : 0.05) ? Math.min(now - 3_600_000, renewed + 2 * DAY) : null;
  insertSub({
    site_id: habitly, id: original, provider: 'app_store', customer_id: `apple:${original}`, visitor_id: install.vid, session_id: trial?.sid ?? sid,
    ...appSource(install), product: product.id, amount: product.price, interval, paid_at: ts, renewed_at: renewed,
    trial_start: trial?.ts ?? null, trial_end: trial ? ts : null, expires_at: renewed + PERIOD[interval], canceled_at: canceledAt, ended_at: endedAt,
    updated_at: endedAt ?? canceledAt ?? renewed,
  });
}

/** The credited visit's source, as subscriptions keep it. */
const appSource = (install) => ({ channel: install.src.channel, source: install.src.source, campaign: install.ad?.campaign ?? install.src.utm_campaign ?? null });

/** The paywall: what the user does after paywall_view. Returns the plan the install ends up on. */
function paywall(install, s, source, variant) {
  s.goal('paywall_view', { source, paywall: variant ?? 'default' });
  const wantsYearly = variant === 'weekly_first' ? chance(0.4) : chance(0.75);
  const product = source === 'onboarding' && chance(0.08) ? PRODUCTS.lifetime : wantsYearly ? PRODUCTS.yearly : PRODUCTS.weekly;
  if (!chance(source === 'onboarding' ? 0.15 : 0.1)) return null;
  s.goal('purchase_start', { source, product: product.id });
  const outcome = weighted([['bought', 62], ['cancelled', 28], ['failed', 6], ['pending', 4]]);
  if (outcome !== 'bought') {
    const reason = outcome === 'failed' ? { reason: pick(['network', 'network', 'store', 'verification']) } : {};
    s.goal(`purchase_${outcome}`, { source, product: product.id, ...reason });
    return null;
  }
  const ts = s.at() + 15_000;
  if (product !== PRODUCTS.yearly) {
    appStorePurchase(install, s.sid, ts, product);
    return { plan: 'pro', until: product === PRODUCTS.lifetime ? Infinity : ts + 7 * DAY };
  }
  // The yearly plan starts with a free trial: a trial_start signal now, the first charge 7 days later (DID_RENEW).
  const tx = String(2000000700000000 + ++txN);
  insert('subscription_signals', { site_id: habitly, id: `apple_trial_${tx}`, provider: 'app_store', ts, type: 'trial_start', visitor_id: install.vid, session_id: s.sid, product: product.id, store: 'APP_STORE', sandbox: 0 });
  const converts = ts + 7 * DAY < now && chance(0.58);
  if (converts) appStorePurchase(install, s.sid, ts + 7 * DAY, product, 'app_account_token', { tx, ts, sid: s.sid });
  else {
    // A trial that did not convert (auto-renew turned off, it expired at its end), or one still running.
    const over = ts + 7 * DAY < now;
    insertSub({
      site_id: habitly, id: tx, provider: 'app_store', customer_id: `apple:${tx}`, visitor_id: install.vid, session_id: s.sid, ...appSource(install),
      product: product.id, amount: product.price, interval: 'year', trial_start: ts, trial_end: ts + 7 * DAY, expires_at: ts + 7 * DAY,
      canceled_at: over || subRand() < 0.35 ? Math.min(now - 60_000, ts + Math.floor(subRand() * 6 * DAY)) : null, ended_at: over ? ts + 7 * DAY : null,
      updated_at: over ? ts + 7 * DAY : ts,
    });
  }
  return { plan: 'trial', until: ts + 7 * DAY, then: converts ? 'pro' : 'free' };
}

/** The first launch: onboarding, its paywall, and the first habit. */
function firstLaunch(install, start, d) {
  const variant = d <= 20 ? (chance(0.5) ? 'annual_first' : 'weekly_first') : null; // the paywall experiment started 20 days ago
  const props = { user_state: 'new', plan: 'free', build_channel: chance(0.01) ? 'testflight' : 'appstore', ...(variant && { exp_paywall: variant }) };
  const newer = install.version.startsWith('2.4');
  return appSession(install, start, props, (s) => {
    // The user leaves during onboarding (flow_exit), so the session has no outcome.
    const exit = (step) => {
      s.goal('flow_exit', { step });
      return {};
    };
    s.show('Onboarding/Welcome');
    s.goal('flow_start');
    s.goal('onboarding_welcome', { index: '1' });
    if (!chance(0.84)) return exit('welcome');
    s.show('Onboarding/Goal');
    s.goal('onboarding_goal', { index: '2' });
    if (!chance(newer ? 0.88 : 0.72)) {
      if (chance(0.35)) {
        s.goal('onboarding_skip', { step: 'goal' });
        s.show('Today');
        return {};
      }
      return exit('goal');
    }
    s.show('Onboarding/Reminders');
    s.goal('onboarding_reminders', { index: '3' });
    s.goal('permission_notifications_prompt');
    s.goal('permission_notifications', { result: chance(0.62) ? 'granted' : 'denied' });
    if (!chance(0.92)) return exit('reminders');
    s.show('Onboarding/Paywall');
    s.goal('onboarding_paywall', { index: '4' });
    const bought = paywall(install, s, 'onboarding', variant);
    if (!bought && !chance(0.9)) return exit('paywall');
    s.goal('onboarding_complete');
    s.show('Today');
    if (chance(0.7)) {
      s.show('Habits/New');
      s.goal('habit_created');
      s.goal('activation', { what: 'first_habit' });
      s.show('Today');
      if (chance(0.6)) s.goal('habit_checked');
    }
    return { completed: true, entitlement: bought };
  });
}

/** A later launch: check off habits, sometimes hit the Stats paywall or open Settings. */
function laterLaunch(install, start) {
  const e = install.entitlement;
  const plan = !e ? 'free' : start < e.until ? e.plan : e.then ?? (e.until === Infinity ? 'pro' : 'free');
  const props = { user_state: 'returning', plan, build_channel: 'appstore' };
  return appSession(install, start, props, (s) => {
    s.show('Today');
    for (let k = between(0, 4); k > 0; k--) s.goal('habit_checked');
    if (chance(0.3)) {
      s.show('Stats');
      if (plan === 'free') {
        const bought = paywall(install, s, 'gate_stats', null);
        if (bought) install.entitlement = bought;
      }
    }
    if (chance(0.15)) {
      s.show('Habits/New');
      s.goal('habit_created');
    }
    if (chance(0.08)) {
      s.show('Settings');
      if (chance(0.15)) {
        s.goal('restore_start', { source: 'settings' });
        if (chance(0.6)) s.goal('restore_success', { source: 'settings' });
      }
    }
  });
}

for (let d = 59; d >= 0; d--) {
  // About 45 installs a day; the Search Ads campaign ran 5 to 12 days ago.
  const ads = d >= 5 && d <= 12;
  const installs = Math.round((38 + rand() * 18 + Math.sin(d / 3) * 6) * (ads ? 1.5 : 1) * (1.15 - d / 200));
  installsByDay.set(day(now - d * DAY), installs);
  for (let i = 0; i < installs; i++) {
    const start = now - d * DAY - Math.floor(rand() * DAY);
    if (start > now) continue;
    const src = ads && chance(0.35) ? APP_SOURCES[1][0] : weighted(APP_SOURCES);
    const campaign = src.ads ? pick(ADS) : null;
    const install = {
      vid: uuid(),
      src,
      ad: campaign && { campaign: campaign.campaign, adGroup: campaign.adGroup, keyword: pick(campaign.keywords) },
      geo: src.ads ? COUNTRIES[between(0, 2)] : pick(COUNTRIES),
      os: weighted(OS),
      device: chance(0.06) ? 'Tablet' : 'Mobile',
      version: versionOn(d),
      // Consent (FounderData.setConsent(true)): the install id is kept, so later launches come back under it.
      persistent: chance(0.55) ? 1 : 0,
    };
    insert('visitors', { site_id: habitly, id: install.vid, first_seen: start, persistent: install.persistent });
    const first = firstLaunch(install, start, d);
    install.entitlement = first.entitlement ?? null;
    // Later launches. Without consent each launch has a new install id, so it shows up as another visitor.
    for (let k = 1; k <= 30; k++) {
      const p = (first.completed ? 0.4 : 0.1) * (k === 1 ? 1 : k <= 7 ? 0.55 : 0.25);
      const at = start + k * DAY + between(-4, 4) * 3_600_000;
      if (at >= now || !chance(p)) continue;
      let launch = install;
      if (!install.persistent) {
        // The SDK sends the AdServices token on the first launch only, so a new install id's launch is not from the ad.
        launch = { ...install, vid: uuid(), ...(install.ad && { ad: null, src: APP_SOURCES[0][0] }) };
        insert('visitors', { site_id: habitly, id: launch.vid, first_seen: at, persistent: 0 });
      }
      laterLaunch(launch, at);
      if (launch !== install) install.entitlement = launch.entitlement;
    }
  }
}
// Two people in the app right now
for (let i = 0; i < 2; i++) {
  const install = { vid: uuid(), src: APP_SOURCES[0][0], geo: COUNTRIES[2 + i], os: 'iOS 26.1', device: 'Mobile', version: '2.4.1 (127)', persistent: 1 };
  insert('visitors', { site_id: habitly, id: install.vid, first_seen: now - 2 * 60_000, persistent: 1 });
  appSession(install, now - 2 * 60_000, { user_state: 'new', plan: 'free', build_channel: 'appstore' }, (s) => {
    s.show('Onboarding/Welcome');
    s.goal('onboarding_welcome', { index: '1' });
    s.show('Onboarding/Goal');
  });
}

// Apple's Sales and Trends report (pro/worker/ascsales.ts), imported for every day up to 2 days ago (Apple's lag).
// Downloads are a bit above the installs FounderData saw (not everyone opens the app); in-app purchases are the App
// Store payments above plus some from installs the SDK never linked.
const sold = new Map();
for (const p of appPayments) {
  const key = `${day(p.ts)}|${p.product.id}`;
  sold.set(key, (sold.get(key) ?? 0) + 1);
}
for (let d = 59; d >= 2; d--) {
  const date = day(now - d * DAY);
  const rows = [];
  const row = (kind, productType, sku, title, units, price) => {
    if (!units) return;
    rows.push({
      report_date: date, row_key: `${productType}|${sku}|${Math.sign(units)}`, site_id: habitly, apple_id: kind === 'iap' ? null : '6450000000',
      parent_identifier: kind === 'iap' ? 'habitly' : null, sku, title, product_type: productType, kind, units,
      proceeds: Math.round(price * 0.85) / 100, proceeds_currency: 'USD', customer_price: price / 100, customer_currency: 'USD', country: 'US', device: 'iPhone',
    });
  };
  const installs = installsByDay.get(date) ?? 0;
  row('download', '1', 'habitly', 'Habitly', Math.round(installs * (1.08 + rand() * 0.1)), 0);
  row('redownload', '3', 'habitly', 'Habitly', Math.round(installs * 0.08 * rand()), 0);
  if (d === 30 || d === 13 || d === 2) row('update', '7', 'habitly', 'Habitly', between(300, 500), 0);
  for (const product of Object.values(PRODUCTS)) {
    const units = (sold.get(`${date}|${product.id}`) ?? 0) + (chance(0.3) ? 1 : 0);
    row('iap', product.type, product.id, product.title, units, product.price);
  }
  if (d === 20) row('iap', 'IAY', PRODUCTS.yearly.id, PRODUCTS.yearly.title, -1, PRODUCTS.yearly.price); // a refund
  for (const r of rows) insert('asc_sales', r);
  // A table keyed by day for every site, so this replaces instead of deleting first.
  out.push(`INSERT OR REPLACE INTO asc_import_days (report_date, status, rows, imported_at) VALUES (${q(date)}, 'ok', ${rows.length}, ${now - (d - 1) * DAY});`);
}

// ---------- Apple Search Ads import for Habitly (pro/worker/asa.ts): names and Apple's daily numbers for the ADS ids
// above, so the App tab shows spend, CPA and ROAS: 60 days up to yesterday. Apple's installs are about 1.2 times the
// ones FounderData saw: 24% of a day's installs came from the ads, 51% while the push ran (5 to 12 days ago), split evenly
// over the keywords. No rand() here, so the rows after this block stay the same.
{
  const ORG = '40012345';
  const ASA_NAMES = [
    ['app', '6450000000', 'Habitly', BUNDLE],
    ['campaign', ADS[0].campaign, 'Brand, US and UK', '6450000000'],
    ['campaign', ADS[1].campaign, 'Habit tracker, generic', '6450000000'],
    ['adgroup', ADS[0].adGroup, 'Brand exact', ADS[0].campaign],
    ['adgroup', ADS[1].adGroup, 'Category exact', ADS[1].campaign],
    ['keyword', '1874400101', 'habitly', ADS[0].adGroup],
    ['keyword', '1874400102', 'habitly app', ADS[0].adGroup],
    ['keyword', '1874400103', 'habitly habit tracker', ADS[0].adGroup],
    ['keyword', '1874400201', 'habit tracker', ADS[1].adGroup],
    ['keyword', '1874400202', 'daily habit app', ADS[1].adGroup],
  ];
  // The demo's Apple Ads rows have no site_id: clear them by id, so the seed can run again on the same database.
  out.push(`DELETE FROM asa_names WHERE id IN (${ASA_NAMES.map(([, id]) => q(id)).join(', ')});`);
  out.push(`DELETE FROM asa_daily WHERE campaign IN (${ADS.map((a) => q(a.campaign)).join(', ')});`);
  for (const [kind, id, name, parent] of ASA_NAMES) insert('asa_names', { kind, id, name, parent, org: kind === 'app' ? null : ORG });
  // Per campaign: cost per tap in USD, tap-through rate, installs per tap.
  const ECON = { [ADS[0].campaign]: { cpt: 0.42, ttr: 0.14, conv: 0.62 }, [ADS[1].campaign]: { cpt: 1.35, ttr: 0.055, conv: 0.48 } };
  for (let d = 59; d >= 1; d--) {
    const date = day(now - d * DAY);
    const asaInstalls = (installsByDay.get(date) ?? 0) * (d >= 5 && d <= 12 ? 0.35 + 0.65 * 0.24 : 0.24);
    for (const [c, ad] of ADS.entries()) {
      const e = ECON[ad.campaign];
      const camp = { taps: 0, installs: 0, impressions: 0, spend: 0 };
      for (const [k, keyword] of ad.keywords.entries()) {
        const wobble = 0.8 + (((d * 31 + c * 17 + k * 7) % 9) / 20);
        const installs = Math.max(1, Math.round((asaInstalls / ADS.length / ad.keywords.length) * 1.2 * wobble));
        const taps = Math.round(installs / e.conv);
        const impressions = Math.round(taps / e.ttr);
        const spend = Math.round(taps * e.cpt * (0.9 + k * 0.08) * 1e6);
        insert('asa_daily', { day: date, campaign: ad.campaign, keyword, adgroup: ad.adGroup, spend, currency: 'USD', taps, installs, impressions });
        camp.taps += taps;
        camp.installs += installs;
        camp.impressions += impressions;
        camp.spend += spend;
      }
      insert('asa_daily', { day: date, campaign: ad.campaign, keyword: '', adgroup: '', ...camp, currency: 'USD' });
    }
  }
}

// ---------- 3. Indie Notes: a small blog with no revenue that went quiet 4 days ago

const blog = 'demo0003';
const BLOG_SOURCES = [
  [{ source: 'Google', channel: 'Organic Search', referrer: 'www.google.com', domain: 'google.com' }, 50],
  [{ source: 'Direct/None', channel: 'Direct', referrer: null, domain: null }, 20],
  [{ source: 'Hacker News', channel: 'Organic Social', referrer: 'news.ycombinator.com', domain: 'news.ycombinator.com' }, 12],
  [{ source: 'Bing', channel: 'Organic Search', referrer: 'www.bing.com', domain: 'bing.com' }, 6],
  [{ source: 'ChatGPT', channel: 'AI', referrer: 'chatgpt.com', domain: 'chatgpt.com' }, 6],
  [{ source: 'Newsletter', channel: 'Email', referrer: null, domain: null }, 6],
];
const POSTS = ['/', '/posts/pricing-a-side-project', '/posts/my-first-1000-dollars', '/posts/cold-email-that-worked', '/posts/self-hosting-on-a-budget', '/about'];
// Its primary goal is the newsletter signup (migration 0030, docs/GUIDE.md "Primary goal"): Home shows it as "Signups".
insert('sites', { id: blog, name: 'Indie Notes', domain: 'indienotes.example.com', timezone: 'UTC', currency: 'USD', api_key: 'rt_demo_key_blog', created_at: now - 90 * DAY, primary_goal: 'newsletter_signup', primary_goal_label: 'Signups' });
let blogVisits = 0;
for (let d = 59; d >= 4; d--) {
  for (let i = 0, n = between(25, 45); i < n; i++) {
    const start = now - d * DAY - Math.floor(rand() * DAY);
    const s = weighted(BLOG_SOURCES);
    const vid = uuid(), sid = uuid();
    const [country, region, city] = pick(COUNTRIES);
    const [browser, os, device] = weighted(DEVICES);
    const pages = [pick(POSTS.slice(0, 5))];
    if (chance(0.3)) pages.push(pick(POSTS));
    const events = pages.map((p, k) => ({ ts: start + k * 40_000, type: 'pageview', path: p }));
    // Every 20th visit signs up for the newsletter: Home shows it as the site's primary goal. The draw stays, so the
    // random numbers after it are the same as before.
    chance(0.05);
    if (++blogVisits % 20 === 0) events.push({ ts: start + pages.length * 40_000, type: 'goal', name: 'newsletter_signup', path: pages.at(-1) });
    // Quiet for 5 days: the visits of the last 5 days are drawn (so every later number stays the same) and not stored.
    if (d < 5) continue;
    insert('visitors', { site_id: blog, id: vid, first_seen: start });
    insert('sessions', {
      site_id: blog, id: sid, visitor_id: vid, started_at: start, last_seen_at: events.at(-1).ts, duration: events.at(-1).ts - start, pageviews: pages.length,
      goals: events.length - pages.length, hostname: 'indienotes.example.com', entry_page: pages[0], exit_page: pages.at(-1), referrer: s.referrer,
      referrer_domain: s.domain, source: s.source, channel: s.channel, utm_source: s.source === 'Newsletter' ? 'newsletter' : null,
      utm_medium: s.source === 'Newsletter' ? 'email' : null, country, region, city, browser, os, device,
    });
    insertEvents(blog, sid, vid, events);
  }
}

// Chart notes (docs/GUIDE.md "Chart notes"): launches, a price change and a guide rewrite on ShipKit; app versions, an
// onboarding release and new screenshots on Habitly. Some carry annotations the way an agent logs them (actor, kind,
// target, before and after; docs/API.md "POST /api/v1/notes"), and two are already reviewed, so the change list,
// the verdicts and the due list have something to show.
const noteAt = (d, hour) => now - d * DAY - (now % DAY) + hour * 3_600_000;
const HOUR_MS = 3_600_000;
const MIN_MS = 60_000;
const NOTES = [
  ['demo0001', 9, 14, 'Launch thread on X', 'manual', { actor: 'founder', change_kind: 'launch' }],
  ['demo0001', 24, 9, 'Posted on Indie Hackers', 'manual', { actor: 'founder', change_kind: 'launch' }],
  ['demo0001', 17, 11, 'Pro plan from $79 to $99', 'api', { actor: 'pricing-agent', change_kind: 'pricing', target: '/pricing', before_text: '$79 a month', after_text: '$99 a month', metric: 'visits', window_days: 14, reviewed_at: now - 2 * DAY - 6 * HOUR_MS + 12 * MIN_MS, review_outcome: 'kept', review_comment: 'Revenue per visitor rose, so the higher price stays.' }],
  [habitly, 30, 8, 'App version 2.3.0 (118)', 'version', { change_kind: 'release' }],
  [habitly, 13, 8, 'App version 2.3.1 (121)', 'version', { change_kind: 'release' }],
  [habitly, 2, 8, 'App version 2.4.0 (124)', 'version', { change_kind: 'release' }],
  ['demo0001', 36, 15, 'Launched on Product Hunt', 'manual', { actor: 'founder', change_kind: 'launch' }],
  ['demo0001', 45, 10, 'Rewrote the "SEO for SaaS" guide', 'manual', { actor: 'seo-agent', change_kind: 'seo', target: '/blog/seo-for-saas', before_text: '1,400 words, 2023 examples', after_text: '2,600 words, 2026 examples' }],
  [habitly, 20, 9, 'Onboarding v2 live', 'api', { actor: 'founder', change_kind: 'release', before_text: '5 onboarding screens', after_text: '3 screens, paywall last' }],
  [habitly, 8, 10, 'New App Store screenshots', 'manual', { actor: 'aso-agent', change_kind: 'aso', target: 'keyword:habit tracker', before_text: 'Feature list screenshots', after_text: 'Streak screenshots with captions' }],
  ['demo0001', 11, 10, 'Refreshed "Stripe vs Paddle" for 2026 fees', 'api', { actor: 'seo-agent', change_kind: 'seo', target: '/blog/stripe-vs-paddle-for-indie-saas', before_text: '2024 fee table', after_text: '2026 fee table, new FAQ' }],
  ['demo0001', 5, 16, 'New hero headline on the home page', 'api', { actor: 'landing-agent', change_kind: 'copy', target: '/', before_text: 'Ship your SaaS faster', after_text: 'Launch a paid SaaS this weekend' }],
  ['demo0001', 3, 9, 'Paused the Reddit ads', 'manual', { actor: 'founder', change_kind: 'ads', before_text: '$20 a day', after_text: 'Paused' }],
  ['demo0001', 2, 11, 'Shorter pricing FAQ, 9 questions to 5', 'api', { actor: 'copy-agent', change_kind: 'copy', target: '/pricing', before_text: '9 questions', after_text: '5 questions' }],
];
NOTES.forEach(([site, d, hour, text, kind, extra], i) => insert('notes', { id: `note_demo_${i + 1}`, site_id: site, ts: noteAt(d, hour), text, kind, created_at: noteAt(d, hour), ...extra }));
// Round 2 (growth on autopilot with proof). Three more notes with the columns the Worker stores for them (migration 0066):
// - a home page change whose 7-day window closed 3 days ago and came out worse; the agent read it and put the old page back,
// - an AI answers change, judged on the mention rate over 28 days, so its window is still open,
// - an outage on Tabsaver: the extension shipped without its tracker call, so the 2 days from day 10 to day 8 hold no data
//   (the tracker block below sends no event in that gap). It is the product that recovered: data is fresh now.
const GAP_FROM = noteAt(10, 0);
const GAP_TO = noteAt(8, 0);
// The day the agent took the home page video out, as the note's review and the task's outcome name it ("Taken out on Dec 3").
const VIDEO_OUT_AT = now - 2 * DAY - 6 * HOUR_MS + 20 * MIN_MS;
const VIDEO_OUT_DAY = new Date(VIDEO_OUT_AT).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
insert('notes', {
  id: 'note_demo_video', site_id: 'demo0001', ts: noteAt(10, 14), text: 'Product video above the fold on the home page', kind: 'api', created_at: noteAt(10, 14), actor: 'landing-agent',
  change_kind: 'copy', target: '/', before_text: 'Three static screenshots', after_text: 'A 45-second product video with sound off by default', metric: 'visits', window_days: 7,
  reviewed_at: VIDEO_OUT_AT, review_outcome: 'reverted', review_comment: `Taken out on ${VIDEO_OUT_DAY}. Revenue per visitor fell, so the three screenshots are back.`,
});
insert('notes', {
  id: 'note_demo_answers', site_id: 'demo0001', ts: noteAt(13, 10), text: 'Plain-language answer block on the pricing page', kind: 'api', created_at: noteAt(13, 10), actor: 'seo-agent',
  change_kind: 'ai', target: null, before_text: 'Price table only', after_text: 'Price table and a three-sentence answer to "how much does ShipKit cost"', metric: 'ai_mention_rate', window_days: 28,
});
insert('notes', {
  id: 'note_demo_outage', site_id: 'demo0004', ts: GAP_FROM, text: 'No data: version 1.4.0 shipped without the tracker call', kind: 'api', created_at: GAP_TO, actor: 'founder', change_kind: 'outage',
  target: null, before_text: null, after_text: null, metric: null, window_days: null, ends_at: GAP_TO,
});

// A threshold alert rule on ShipKit (docs/API.md "Alert rules"): it fired 12 days ago, after the Indie Hackers post
// faded (the webhook's first try got a 503), went back over its line since, and got a test send yesterday.
insert('alert_rules', {
  id: 'ar_demo_rpv', site_id: 'demo0001', name: 'Revenue per visitor falls 15% in 7 days', metric: 'revenue_per_visitor', path: null,
  comparison: 'falls_pct', threshold: 15, win: '7d', min_volume: 50, webhook_url: 'https://agent.example.com/hooks/founderdata',
  secret: 'whsec_demo_not_a_real_secret_0000', channels: 0, push: 0, enabled: 1, crossed: '[]',
  deliveries: JSON.stringify([
    { id: 'dlv_demo_test', at: noteAt(1, 16), kind: 'test', to: 'webhook', ok: true, code: 200, attempts: 1 },
    { id: 'dlv_demo_alert', at: noteAt(12, 7), kind: 'alert', to: 'webhook', ok: true, code: 200, attempts: 2 },
  ]),
  created_at: noteAt(20, 9), updated_at: noteAt(1, 16), check_every: '1h', actor: null, change_kind: null,
});
// Round 5 rules (migration 0033): a page entering Decaying pages on ShipKit, and two rules for all sites, one for
// changes whose verdict turns worse and one for a site with no visits for 24 hours. Their dedupe state matches the
// demo, so the hourly cron doesn't fire them again on a fresh seed.
const ruleBase = { secret: null, channels: 0, push: 1, enabled: 1, check_every: '1h', actor: null, change_kind: null, path: null };
insert('alert_rules', {
  ...ruleBase, id: 'ar_demo_decay', site_id: 'demo0001', name: 'A page enters Decaying pages', metric: 'page_decay', comparison: 'falls_pct', threshold: 30,
  win: '28d', min_volume: 10, webhook_url: 'https://agent.example.com/hooks/seo', secret: 'whsec_demo_not_a_real_secret_0001',
  crossed: JSON.stringify(['/blog/seo-for-saas', '/blog/how-to-get-first-customers', '/blog/stripe-vs-paddle-for-indie-saas']),
  deliveries: JSON.stringify([
    { id: 'dlv_demo_decay1', at: noteAt(3, 8), kind: 'alert', to: 'push', ok: true, code: 200, attempts: 1, path: '/blog/stripe-vs-paddle-for-indie-saas', detail: '1 of 1 phone' },
    { id: 'dlv_demo_decay1', at: noteAt(3, 8), kind: 'alert', to: 'webhook', ok: true, code: 200, attempts: 1, path: '/blog/stripe-vs-paddle-for-indie-saas' },
  ]),
  created_at: noteAt(6, 10), updated_at: noteAt(6, 10),
});
insert('alert_rules', {
  ...ruleBase, id: 'ar_demo_worse', site_id: '*', name: 'A change turns worse', metric: 'note_verdict', comparison: 'turns_worse', threshold: 0,
  win: '7d', min_volume: 0, webhook_url: null, crossed: JSON.stringify(['note_demo_1', 'note_demo_video']),
  deliveries: JSON.stringify([{ id: 'dlv_demo_worse', at: noteAt(3, 15), kind: 'alert', to: 'push', ok: true, code: 200, attempts: 1, site_id: 'demo0001', note_id: 'note_demo_video', detail: '1 of 1 phone' }]),
  created_at: noteAt(14, 9), updated_at: noteAt(14, 9),
});
insert('alert_rules', {
  ...ruleBase, id: 'ar_demo_quiet', site_id: '*', name: 'No visits for 24 hours', metric: 'visitors', comparison: 'drops_below', threshold: 1,
  win: '24h', min_volume: 0, webhook_url: null, crossed: JSON.stringify(['demo0003|*']),
  deliveries: JSON.stringify([{ id: 'dlv_demo_quiet', at: noteAt(3, 1), kind: 'alert', to: 'push', ok: true, code: 200, attempts: 1, site_id: 'demo0003', detail: '1 of 1 phone' }]),
  created_at: noteAt(30, 9), updated_at: noteAt(30, 9),
});

// Scoped API keys (docs/API.md "API keys"), one per agent that logs notes above, named after its actor so Settings,
// Agents joins each key with its changes. The secrets are random and thrown away; only their hashes are stored, as
// POST /api/v1/keys does. Usage: calls per hour over the last 24 hours, a last call and a last write.
{
  const HOUR = 3_600_000;
  const hourNow = Math.floor(now / HOUR);
  const hours = (perHour) => JSON.stringify(Array.from({ length: 24 }, (_, slot) => {
    // Slot s holds the hour h with h % 24 === s, the newest such hour up to now.
    const h = hourNow - ((hourNow - slot) % 24 + 24) % 24;
    return [h, perHour(hourNow - h)];
  }));
  const KEYS = [
    ['demo_copy', 'copy-agent', ['read', 'notes:write'], ['demo0001'], 21, 2 * HOUR, 26 * HOUR, (ago) => (ago % 3 === 0 ? 6 : 2)],
    ['demo_pricing', 'pricing-agent', ['read', 'read:revenue', 'notes:write', 'alerts:write'], ['demo0001'], 40, 25 * 60_000, 2 * HOUR, (ago) => (ago < 12 ? 9 : 4)],
    ['demo_seo', 'seo-agent', ['read', 'notes:write'], ['demo0001'], 33, 3 * HOUR, 11 * DAY, (ago) => (ago % 6 === 0 ? 14 : 0)],
    ['demo_landing', 'landing-agent', ['read', 'notes:write'], ['demo0001'], 12, 7 * HOUR, 5 * DAY, (ago) => (ago % 4 === 0 ? 3 : 0)],
    ['demo_aso', 'aso-agent', ['read', 'notes:write'], ['demo0002'], 50, 40 * 60_000, 8 * DAY, (ago) => (ago % 2 === 0 ? 5 : 1)],
  ];
  for (const [id, name, scopes, sites, made, used, wrote, perHour] of KEYS) {
    const secret = `fdk_demo_${createHash('sha256').update(`${id}${now}${Math.random()}`).digest('hex').slice(0, 24)}`;
    insert('api_keys', {
      hash: createHash('sha256').update(secret).digest('hex'), id, name, hint: secret.slice(-4), scopes: JSON.stringify(scopes),
      sites: JSON.stringify(sites), created_at: now - made * DAY, expires_at: null, last_used_at: now - used, last_write_at: now - wrote, hours: hours(perHour),
    });
  }
}


// ASO for Habitly (docs/ASO.md): 8 keywords in 3 countries, 60 days of snapshots as the collector posts them, two
// competitors, reviews, and popularity as the Apple Ads import stores it. The top 10 is in the last 2 days only.
{
  const APP_ID = '6450000000';
  const RIVALS = [['1000000002', 'Streakly'], ['1000000003', 'Daily Loop']];
  const COUNTRIES_ASO = ['us', 'de', 'gb'];
  const KEYWORDS = [
    ['habit tracker', 34, 62], ['daily habits', 12, 41], ['routine planner', 7, 28], ['streak tracker', 3, 18],
    ['morning routine', 48, 55], ['self care app', 120, 33], ['goal tracker', 61, 47], ['habit builder', 9, 22],
  ];
  const OTHERS = ['Habitica', 'Atoms', 'Productive', 'Fabulous', 'Strides', 'Way of Life', 'Loop', 'Done', 'Everyday', 'HabitKit', 'Tiny Habits', 'Rise'];
  insert('aso_settings', { site_id: habitly, countries: JSON.stringify(COUNTRIES_ASO), competitors: JSON.stringify(RIVALS.map((r) => r[0])), updated_at: now - 60 * DAY });
  KEYWORDS.forEach(([k], i) => insert('aso_keywords', { site_id: habitly, keyword: k, added_at: now - 60 * DAY + i * 1000 }));
  const rankNow = new Map();
  for (let d = 59; d >= 0; d--) {
    const ts = now - d * DAY - (now % DAY) + 6 * 3_600_000;
    for (const [ci, cc] of COUNTRIES_ASO.entries()) {
      const ranks = {};
      const top = {};
      for (const [ki, [k, start, pop]] of KEYWORDS.entries()) {
        const key = `${cc}|${k}`;
        // A slow climb with day-to-day noise of 1 or 2 places; one keyword drops out of the results for a few days.
        const base = rankNow.get(key) ?? Math.round(start * (1 + ci * 0.4));
        const next = Math.max(1, Math.round(base - (chance(0.35) ? 1 : 0) + (rand() * 4 - 2)));
        rankNow.set(key, next);
        const out = k === 'self care app' && cc === 'gb' && d >= 20 && d <= 24;
        ranks[k] = [out ? null : next, 250, Object.fromEntries(RIVALS.map(([id], ri) => [id, Math.max(1, Math.round(next * (0.4 + ri * 0.9)) + between(-2, 3))]))];
        if (d <= 1) {
          const list = [];
          for (let p = 1; p <= 10; p++) {
            if (p === next) list.push([APP_ID, 'Habitly', 'Habit tracker and routines', 2400 + ci * 300, 4.7, '2025-03-14']);
            else {
              const name = OTHERS[(p + ki) % OTHERS.length];
              const strong = pop > 40 ? 3 : 1;
              list.push([String(1100000000 + ((p * 7 + ki) % 97)), name, p % 3 ? `${k[0].toUpperCase()}${k.slice(1)} and reminders` : 'Build better days', Math.round((180_000 * strong) / (p * p) + between(50, 900)), 4.3 + (p % 5) / 10, '2019-05-01']);
            }
          }
          top[k] = list;
        }
      }
      // Rivals: each country has its own count, growth and average, as the App Store does.
      const RIVAL_RATINGS = [[[15_000, 20, 4.5], [4_600, 7, 4.3], [3_700, 5, 4.6]], [[30_000, 18, 4.6], [9_800, 9, 4.7], [6_900, 4, 4.4]]];
      const ratings = [[APP_ID, 'Habitly', 2400 + ci * 300 + (59 - d) * (6 - ci * 2), 4.7, d > 13 ? '2.3.1' : '2.4.0'], ...RIVALS.map(([id, name], ri) => {
        const [base, perDay, avg] = RIVAL_RATINGS[ri][ci];
        return [id, name, base + (59 - d) * perDay, avg, '5.1'];
      })];
      const healthy = !(cc === 'de' && d === 0);
      insert('aso_snapshots', {
        site_id: habitly, country: cc, day: day(ts), collected_at: ts, app_id: APP_ID, ranks: JSON.stringify(ranks), top: JSON.stringify(top),
        ratings: JSON.stringify(ratings), collector: 'aso-collect/1',
        sources: JSON.stringify({
          search: { ok: healthy ? 8 : 5, failed: 0, skipped: healthy ? 0 : 3, status: healthy ? 200 : 429, retryAfter: healthy ? null : 30, paused: false },
          lookup: { ok: 1, failed: 0, skipped: 0, status: 200, retryAfter: null, paused: false },
          reviews: { ok: 1, failed: 0, skipped: 0, status: 200, retryAfter: null, paused: false },
        }),
      });
    }
  }
  const REVIEWS = [
    [5, 'Finally sticking to it', 'The streak view keeps me honest. Day 41 of journaling.'],
    [4, 'Great, one wish', 'Love the reminders. Please add a widget for the lock screen.'],
    [2, 'Sync stopped', 'Since 2.4.0 my iPad doesn’t show today’s habits until I reopen the app.'],
    [5, 'Simple', 'Does one thing well, no clutter.'],
    [3, 'Paywall too early', 'Would like to try more than 3 habits before paying.'],
    [1, 'Lost my streak', 'Changed time zones on a trip and my 90-day streak reset.'],
    [5, 'Best habit app', 'Tried five others, this one stuck.'],
    [4, 'Nice design', 'Clean and calm. Stats could go deeper.'],
  ];
  for (let i = 0; i < 36; i++) {
    const [rating, title, body] = REVIEWS[i % REVIEWS.length];
    insert('aso_reviews', {
      site_id: habitly, country: COUNTRIES_ASO[i % 3], id: String(14700000000 + i), at: now - i * 1.6 * DAY - between(0, 20) * 3_600_000, rating, title, body,
      author: `${pick(FIRST)}${between(10, 99)}`, version: i < 10 ? '2.4.0' : '2.3.1',
    });
  }
  const sunday = now - ((new Date(now).getUTCDay() + 7) % 7) * DAY;
  const week = day(sunday - 7 * DAY);
  for (const cc of COUNTRIES_ASO) for (const [k, , pop] of KEYWORDS) insert('aso_popularity', { keyword: k, country: cc, week, popularity: k === 'habit builder' && cc !== 'us' ? null : Math.max(5, pop - (cc === 'us' ? 0 : 12)), popularity5: k === 'habit builder' && cc !== 'us' ? null : Math.max(1, Math.round(pop / 20)) });
  out.push(`DELETE FROM aso_popularity WHERE keyword IN (${KEYWORDS.map(([k]) => q(k)).join(', ')});`);
}

// ---------- 4. ShipKit SEO snapshot (docs/SEO.md): Search Console rows per day, keyword targets, SERP checks, an SEO
// plan, a ship log and an AI answer panel, as an outside job would push them. pro/worker/seo.ts stores each part as
// text in seo_snapshots, so the parts are written the same way (and appended in chunks, because one statement may be
// 100 KB at most). Own random sequence: the rows above stay the same with or without this block.
// Four weekly backlink snapshots, growing: the newest is the one in meta.backlinks and each also sits in the research log (kind
// backlinks, block "Research log" below), as an agent that checks the backlinks every week would record them.
const BACKLINK_HISTORY = [
  { date: day(now - 27 * DAY), domainRating: 19, backlinks: 1240, linkingWebsites: 177 },
  { date: day(now - 20 * DAY), domainRating: 20, backlinks: 1331, linkingWebsites: 191 },
  { date: day(now - 13 * DAY), domainRating: 20, backlinks: 1402, linkingWebsites: 203 },
  { date: day(now - 6 * DAY), domainRating: 21, backlinks: 1480, linkingWebsites: 214 },
];
const seoParts = (() => {
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const DAYS = 60;
  const dates = Array.from({ length: DAYS }, (_, i) => day(now - (DAYS + 1 - i) * DAY));
  const weekday = dates.map((d) => new Date(d + 'T00:00:00Z').getUTCDay());
  const season = (i) => (weekday[i] === 0 || weekday[i] === 6 ? 0.62 : 1);
  const CTR = [[1, 0.28], [2, 0.15], [3, 0.11], [4, 0.08], [5, 0.06], [6, 0.045], [7, 0.035], [8, 0.03], [9, 0.025], [10, 0.022], [15, 0.01], [20, 0.006], [40, 0.002]];
  // A smooth click-through curve by position, so a rank change moves clicks gradually.
  const curve = (pos) => {
    if (pos <= 1) return CTR[0][1];
    for (let k = 1; k < CTR.length; k++) {
      if (pos <= CTR[k][0]) {
        const [p0, c0] = CTR[k - 1];
        const [p1, c1] = CTR[k];
        return Math.exp(Math.log(c0) + ((Math.log(c1) - Math.log(c0)) * (pos - p0)) / (p1 - p0));
      }
    }
    return 0.002;
  };
  // Impressions a day (before scaling), the share of the curve a row gets, and its average position, from day 0 to day 59.
  // `decay` rows hold steady until day 24, then lose position and impressions.
  const DECAY_FROM = 24;
  const ramp = (i) => Math.max(0, (i - DECAY_FROM) / (DAYS - 1 - DECAY_FROM));
  const imps = (x, i) => (x.decay ? x.imp * (1 - 0.35 * ramp(i)) : x.imp * x.g ** (i / (DAYS - 1)));
  const posAt = (x, i) => (x.decay ? x.p0 + (x.p1 - x.p0) * ramp(i) : x.p0 + ((x.p1 - x.p0) * i) / (DAYS - 1));
  const ctrAt = (x, i) => Math.min(0.7, curve(posAt(x, i)) * (x.mul ?? 1));
  const expectedSum = (list, f) => list.reduce((a, x) => a + dates.reduce((b, _, i) => b + f(x, i) * season(i), 0), 0);
  /** One row per day with impressions: [date, key, clicks, impressions, position]. Stochastic rounding keeps small rows sparse. */
  const rows = (list, scale) => {
    const out = [];
    for (const x of list) {
      for (let i = 0; i < DAYS; i++) {
        const e = imps(x, i) * season(i) * scale;
        const imp = Math.floor(e * (0.8 + 0.4 * r()) + r());
        if (!imp) continue;
        const ex = imp * ctrAt(x, i);
        const clicks = Math.max(0, Math.min(imp, Math.round(ex + (r() - 0.5) * 2 * Math.sqrt(ex) * 0.8)));
        const pos = Math.max(1, +(posAt(x, i) + (r() - 0.5) * (imp < 4 ? 3 : 1.2)).toFixed(1));
        out.push([dates[i], x.key, clicks, imp, pos]);
      }
    }
    return out;
  };

  // key, impressions a day at the start, growth over the 60 days, position at the start and the end, click-through factor.
  const P = (key, imp, g, p0, p1, mul = 1, decay = false) => ({ key, imp, g, p0, p1, mul, decay });
  const PAGES = [
    P('/', 60, 1.6, 3.2, 2.8, 1.6), P('/pricing', 70, 1.5, 6.5, 5.8, 0.28), P('/features', 40, 1.3, 7, 6.5, 0.8), P('/docs', 30, 1.3, 5, 4.5),
    P('/docs/getting-started', 28, 1.5, 6, 5, 0.3), P('/docs/stripe-integration', 24, 1.7, 9, 7), P('/docs/deploy-to-vercel', 22, 1.5, 12, 10),
    P('/changelog', 12, 1.2, 4, 4), P('/about', 8, 1, 5, 5), P('/vs/launchfast', 30, 1.9, 9, 6), P('/templates/saas-starter', 32, 2, 14, 9),
    P('/blog/seo-for-saas', 120, 2.4, 14, 8), P('/blog/how-to-get-first-customers', 110, 2, 9, 6.5), P('/blog/saas-pricing-page-examples', 90, 1.8, 11, 8.5),
    P('/blog/launch-on-product-hunt', 70, 1.4, 7.5, 7), P('/blog/indie-hacker-tech-stack', 60, 1.7, 15, 12), P('/blog/how-to-validate-saas-idea', 55, 1.5, 12, 10),
    P('/blog/saas-metrics-for-founders', 80, 1.3, 9, 8.5, 0.45), P('/blog/mrr-vs-arr', 45, 1.6, 16, 13), P('/blog/churn-rate-benchmarks', 40, 1.8, 18, 12),
    P('/blog/build-in-public', 38, 1.2, 10, 10), P('/blog/how-to-write-a-changelog', 20, 1.3, 13, 12),
    P('/blog/saas-landing-page-checklist', 120, 1, 5.5, 9.5, 1, true), P('/blog/stripe-vs-paddle-for-indie-saas', 100, 1, 4.5, 8, 1, true), P('/blog/nextjs-saas-boilerplate', 90, 1, 6, 9.8, 1, true),
  ];
  const QUERIES = [
    P('shipkit', 60, 1.5, 1.2, 1.1, 2.2), P('shipkit pricing', 25, 1.5, 1.5, 1.3, 1.8), P('shipkit review', 12, 1.6, 3, 2.5, 1.4), P('shipkit vs launchfast', 10, 2, 2.5, 2, 1.5),
    P('shipkit docs', 10, 1.3, 1.8, 1.5, 1.8), P('shipkit alternative', 14, 2, 5, 4), P('launchfast alternative', 12, 1.9, 7, 5),
    P('seo for saas', 60, 2.6, 15, 9), P('saas seo checklist', 30, 2.2, 18, 11), P('seo for saas startups', 25, 2, 14, 8),
    P('how to get first customers for saas', 55, 2, 9, 6.5), P('first 100 customers saas', 30, 1.8, 12, 8), P('how to get first saas customers', 24, 1.9, 10, 7),
    P('saas pricing page examples', 45, 1.8, 11, 8.5), P('pricing page design saas', 26, 1.7, 14, 11), P('how to price a saas', 30, 1.4, 16, 14),
    P('launch on product hunt', 40, 1.4, 8, 7.5), P('product hunt launch checklist', 28, 1.5, 10, 8),
    P('indie hacker tech stack', 30, 1.7, 15, 12), P('best tech stack for saas 2026', 24, 1.9, 19, 14),
    P('how to validate a saas idea', 28, 1.5, 12, 10), P('saas idea validation', 20, 1.6, 15, 12),
    P('saas metrics for founders', 26, 1.3, 9, 8.5, 0.45), P('mrr vs arr', 30, 1.6, 16, 13), P('what is a good churn rate for saas', 24, 1.8, 18, 12), P('saas churn benchmarks', 18, 1.7, 20, 14),
    P('build in public saas', 18, 1.2, 10, 10),
    P('saas landing page checklist', 55, 1, 5.5, 9.5, 1, true), P('saas landing page examples', 30, 1, 7, 11, 1, true), P('stripe vs paddle', 45, 1, 4.5, 8, 2.4, true),
    P('paddle vs stripe for saas', 25, 1, 6, 9.5, 2, true), P('nextjs saas boilerplate', 42, 1, 6, 9.8, 1, true), P('next.js saas starter', 28, 1, 8, 12, 1, true),
    P('stripe vs paddle fees', 20, 1, 3.8, 6.9, 2.4, true), P('paddle fees', 18, 1, 5, 8.6, 2, true), P('stripe or paddle for indie hackers', 12, 1, 4.2, 5.1, 2.2, true),
    P('paddle vs stripe vs lemon squeezy', 14, 1, 7, 11.5, 2, true), P('paddle merchant of record', 14, 1.5, 9.5, 7.2, 2), P('stripe tax vs paddle', 9, 1.2, 11, 10.4, 1.8),
    P('stripe subscription setup', 20, 1.7, 9, 7), P('stripe webhooks for saas', 14, 1.5, 12, 10), P('saas starter template', 24, 2, 14, 9), P('saas boilerplate comparison', 16, 1.8, 16, 11),
    P('deploy saas to vercel', 14, 1.5, 12, 10), P('stripe revenue dashboard', 14, 1.7, 16, 11), P('revenue analytics for indie hackers', 12, 1.6, 17, 13),
    P('how to track saas revenue by source', 12, 2, 18, 10),
  ];
  // About 1,700 clicks over the window, close to the 1,200 organic Google visits Home counts for ShipKit.
  const pageScale = 0.5;
  const pageRows = rows(PAGES, pageScale);
  // Search Console hides rare queries: the listed queries add up to about 70% of the clicks.
  const pageClicks = pageRows.reduce((a, x) => a + x[2], 0);
  const queryScale = (0.7 * pageClicks) / expectedSum(QUERIES, (x, i) => imps(x, i) * ctrAt(x, i));
  const queryRows = rows(QUERIES, queryScale);

  // Per day: the page rows plus the long tail Search Console files under other pages.
  const daily = dates.map((date) => {
    let clicks = 0;
    let impressions = 0;
    let weighted = 0;
    for (const x of pageRows) if (x[0] === date) (clicks += x[2]), (impressions += x[3]), (weighted += x[4] * x[3]);
    const tail = Math.round(impressions * 0.05 * (0.8 + 0.4 * r()));
    clicks += Math.round(tail * 0.012);
    weighted += 17 * tail;
    impressions += tail;
    return [date, clicks, impressions, impressions ? +(weighted / impressions).toFixed(1) : null];
  });

  const gscThrough = dates[DAYS - 1];

  // gsc_page_queries: page and query pairs over the last 28 days and the 28 before (docs/SEO.md). Each query's clicks
  // and impressions are split over the pages it lands on, then cut where a page's queries would pass 85% of its own
  // clicks or impressions, so no pair is larger than its query in gsc_queries or its page in gsc_pages.
  const QUERY_PAGES = {
    shipkit: [['/', 0.8], ['/pricing', 0.1], ['/features', 0.1]], 'shipkit pricing': [['/pricing', 1]], 'shipkit review': [['/', 0.6], ['/vs/launchfast', 0.4]],
    'shipkit vs launchfast': [['/vs/launchfast', 1]], 'shipkit docs': [['/docs', 0.7], ['/docs/getting-started', 0.3]], 'shipkit alternative': [['/vs/launchfast', 1]],
    'launchfast alternative': [['/vs/launchfast', 1]], 'seo for saas': [['/blog/seo-for-saas', 1]], 'saas seo checklist': [['/blog/seo-for-saas', 1]],
    'seo for saas startups': [['/blog/seo-for-saas', 1]], 'how to get first customers for saas': [['/blog/how-to-get-first-customers', 1]],
    'first 100 customers saas': [['/blog/how-to-get-first-customers', 1]], 'how to get first saas customers': [['/blog/how-to-get-first-customers', 1]],
    'saas pricing page examples': [['/blog/saas-pricing-page-examples', 1]], 'pricing page design saas': [['/blog/saas-pricing-page-examples', 1]],
    'how to price a saas': [['/blog/saas-pricing-page-examples', 0.6], ['/pricing', 0.4]], 'launch on product hunt': [['/blog/launch-on-product-hunt', 1]],
    'product hunt launch checklist': [['/blog/launch-on-product-hunt', 1]], 'indie hacker tech stack': [['/blog/indie-hacker-tech-stack', 1]],
    'best tech stack for saas 2026': [['/blog/indie-hacker-tech-stack', 1]], 'how to validate a saas idea': [['/blog/how-to-validate-saas-idea', 1]],
    'saas idea validation': [['/blog/how-to-validate-saas-idea', 1]], 'saas metrics for founders': [['/blog/saas-metrics-for-founders', 1]],
    'mrr vs arr': [['/blog/mrr-vs-arr', 0.8], ['/blog/saas-metrics-for-founders', 0.2]], 'what is a good churn rate for saas': [['/blog/churn-rate-benchmarks', 1]],
    'saas churn benchmarks': [['/blog/churn-rate-benchmarks', 1]], 'build in public saas': [['/blog/build-in-public', 1]],
    'saas landing page checklist': [['/blog/saas-landing-page-checklist', 1]], 'saas landing page examples': [['/blog/saas-landing-page-checklist', 1]],
    'stripe vs paddle': [['/blog/stripe-vs-paddle-for-indie-saas', 1]], 'paddle vs stripe for saas': [['/blog/stripe-vs-paddle-for-indie-saas', 1]],
    'stripe vs paddle fees': [['/blog/stripe-vs-paddle-for-indie-saas', 1]], 'paddle fees': [['/blog/stripe-vs-paddle-for-indie-saas', 1]],
    'stripe or paddle for indie hackers': [['/blog/stripe-vs-paddle-for-indie-saas', 1]], 'paddle vs stripe vs lemon squeezy': [['/blog/stripe-vs-paddle-for-indie-saas', 1]],
    'paddle merchant of record': [['/blog/stripe-vs-paddle-for-indie-saas', 1]], 'stripe tax vs paddle': [['/blog/stripe-vs-paddle-for-indie-saas', 1]],
    'nextjs saas boilerplate': [['/blog/nextjs-saas-boilerplate', 1]], 'next.js saas starter': [['/blog/nextjs-saas-boilerplate', 1]],
    'stripe subscription setup': [['/docs/stripe-integration', 0.7], ['/blog/stripe-vs-paddle-for-indie-saas', 0.3]], 'stripe webhooks for saas': [['/docs/stripe-integration', 1]],
    'saas starter template': [['/templates/saas-starter', 0.7], ['/blog/nextjs-saas-boilerplate', 0.3]], 'saas boilerplate comparison': [['/blog/nextjs-saas-boilerplate', 0.5], ['/vs/launchfast', 0.5]],
    'deploy saas to vercel': [['/docs/deploy-to-vercel', 1]], 'stripe revenue dashboard': [['/', 0.6], ['/features', 0.4]],
    'revenue analytics for indie hackers': [['/', 0.5], ['/features', 0.5]], 'how to track saas revenue by source': [['/features', 0.7], ['/', 0.3]],
  };
  const pqFrom = dates[DAYS - 28];
  const pqPrevFrom = dates[DAYS - 56];
  const sideOf = (d) => (d >= pqFrom ? 0 : d >= pqPrevFrom ? 1 : -1);
  const sums = (rowsIn) => {
    const m = new Map();
    for (const [d, key, clicks, imp, pos] of rowsIn) {
      const side = sideOf(d);
      if (side < 0) continue;
      const e = m.get(key) ?? [{ c: 0, i: 0, w: 0 }, { c: 0, i: 0, w: 0 }];
      e[side].c += clicks;
      e[side].i += imp;
      e[side].w += pos * imp;
      m.set(key, e);
    }
    return m;
  };
  const qSum = sums(queryRows);
  const pSum = sums(pageRows);
  const pairs = [];
  for (const [query, pages] of Object.entries(QUERY_PAGES)) {
    const qs = qSum.get(query);
    if (!qs) continue;
    pages.forEach(([page, share], k) => pairs.push({ page, query, share, k, s: qs }));
  }
  // Per page and window: how far the query shares must shrink to stay under 85% of the page's own numbers.
  const fit = new Map();
  for (const side of [0, 1]) {
    for (const metric of ['c', 'i']) {
      const used = new Map();
      for (const x of pairs) used.set(x.page, (used.get(x.page) ?? 0) + x.s[side][metric] * x.share);
      for (const [page, u] of used) {
        const cap = 0.85 * (pSum.get(page)?.[side][metric] ?? 0);
        fit.set(`${page}|${side}|${metric}`, u > cap ? cap / u : 1);
      }
    }
  }
  const pageQueryRows = pairs
    .map((x) => {
      const cell = (side) => {
        const t = x.s[side];
        const clicks = Math.floor(t.c * x.share * fit.get(`${x.page}|${side}|c`));
        const imp = Math.max(clicks, Math.floor(t.i * x.share * fit.get(`${x.page}|${side}|i`)));
        // A page the query lands on second ranks a little lower than its first page.
        return [clicks, imp, imp ? +(t.w / t.i + x.k * 2.5).toFixed(1) : null];
      };
      return [x.page, x.query, ...cell(0), ...cell(1)];
    })
    .filter((r) => r[3] || r[6])
    .sort((a, b) => b[2] + b[5] - (a[2] + a[5]) || b[3] + b[6] - (a[3] + a[6]) || (a[0] < b[0] ? -1 : 1));
  const pageQueries = { from: pqFrom, to: gscThrough, previousFrom: pqPrevFrom, previousTo: dates[DAYS - 29], rows: pageQueryRows };

  const checked = day(now - 3 * DAY);
  const serp = (selfPosition, o = {}) => ({ date: checked, market: 'us', selfPosition, resultsReturned: 10, aiOverview: false, peopleAlsoAsk: true, video: false, sponsored: false, aiOverviewCitesUs: null, aiOverviewHosts: [], ...o });
  const T = (term, role, market, page, volume, kd, serpCheck, note = null) => ({ term, role, market, note, page, volume: volume === null ? null : { value: volume, kd, source: 'Ahrefs', date: day(now - 9 * DAY) }, serp: serpCheck });
  const targets = [
    T('shipkit', 'brand', 'global', '/', 320, null, serp(1, { peopleAlsoAsk: false })),
    T('shipkit pricing', 'brand', 'us', '/pricing', 90, null, serp(1, { peopleAlsoAsk: false }), 'The title says "Pricing" and nothing else. Test a version with the price range in it.'),
    T('shipkit alternative', 'defend', 'global', '/vs/launchfast', 140, '9', serp(5)),
    T('seo for saas', 'grow', 'us', '/blog/seo-for-saas', 2400, '38', serp(9, { aiOverview: true, aiOverviewCitesUs: false, aiOverviewHosts: ['ahrefs.com', 'semrush.com', 'backlinko.com'] }), 'Moved from page 2 to the bottom of page 1 after the guide was rewritten.'),
    T('how to get first customers for saas', 'grow', 'us', '/blog/how-to-get-first-customers', 1300, '31', serp(7, { aiOverview: true, aiOverviewCitesUs: true, aiOverviewHosts: ['shipkit.example.com', 'indiehackers.com'] })),
    T('saas pricing page examples', 'grow', 'us', '/blog/saas-pricing-page-examples', 1900, '29', serp(8, { video: true })),
    T('launch on product hunt', 'grow', 'us', '/blog/launch-on-product-hunt', 2900, '42', serp(8, { aiOverview: true, aiOverviewCitesUs: false, aiOverviewHosts: ['producthunt.com', 'ycombinator.com'] })),
    T('saas churn benchmarks', 'grow', 'us', '/blog/churn-rate-benchmarks', 590, '24', serp(null)),
    T('stripe vs paddle', 'grow', 'us', '/blog/stripe-vs-paddle-for-indie-saas', 4400, '55', serp(8, { aiOverview: true, aiOverviewCitesUs: false, aiOverviewHosts: ['stripe.com', 'paddle.com', 'reddit.com'] }), 'Lost 3 positions in the last month. Paddle changed its fees and the post still quotes the old ones.'),
    T('saas landing page checklist', 'grow', 'us', '/blog/saas-landing-page-checklist', 1000, '33', serp(9), 'Two newer lists passed it. Add the 2026 examples.'),
    T('nextjs saas boilerplate', 'grow', 'us', '/blog/nextjs-saas-boilerplate', 3600, '47', serp(10, { sponsored: true })),
    T('mrr vs arr', 'grow', 'global', '/blog/mrr-vs-arr', 8100, '51', serp(null, { aiOverview: true, aiOverviewCitesUs: false, aiOverviewHosts: ['stripe.com', 'investopedia.com'] })),
    T('stripe revenue dashboard', 'convert', 'us', '/', 260, '22', serp(null)),
    T('revenue analytics for indie hackers', 'convert', 'global', '/', 70, '12', serp(null)),
    T('saas analytics with revenue attribution', 'convert', 'us', '/features', 110, '18', serp(null), 'No page targets this yet. The comparison page is next.'),
  ];

  const work = [
    ['edit', 'live', 2, '/blog/seo-for-saas', 'Added an FAQ block and a comparison table to the guide.', 'The query "seo for saas" sat at position 9 with 3% click-through. Pages with a table and short answers tend to win the snippet.'],
    ['edit', 'live', 5, '/pricing', 'Rewrote the title and meta description with the price range.', 'Position 6 and 1.3% click-through, under half the usual rate for that rank.'],
    ['new', 'live', 8, '/vs/launchfast', 'Published a comparison page against LaunchFast.', 'The query "launchfast alternative" had 40 impressions a week and no page of ours.'],
    ['edit', 'live', 11, '/blog/stripe-vs-paddle-for-indie-saas', 'Updated the fee table for Paddle and Stripe.', null],
    ['offsite', 'live', 14, null, 'Listed ShipKit on three SaaS directories.', 'Domain Rating is 21 and the top-ranking comparison pages have 30 or more.'],
    ['new', 'live', 17, '/templates/saas-starter', 'Published the starter template page with a live demo link.', null],
    ['release', 'live', 20, null, 'Shipped structured data for articles and FAQs on every blog post.', null],
    ['edit', 'live', 24, '/docs/getting-started', 'Added a 2-minute setup summary to the top of the page.', 'Page one at position 5 and 1.2% click-through. The title did not say what the page does.'],
    ['new', 'draft', 27, '/blog/saas-revenue-attribution', 'Drafted a guide on revenue attribution for SaaS.', 'No page targets "saas analytics with revenue attribution".'],
    ['offsite', 'live', 33, null, 'Answered two questions on Indie Hackers with a link to the churn guide.', null],
  ].map(([kind, status, ago, path, summary, evidence]) => ({ date: day(now - ago * DAY), task: summary.replace(/\.$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40), kind, status, url: path ? `https://shipkit.example.com${path}` : null, summary, evidence }));

  const pkg = (id, title, phase, state, done, total, doneWhen, next, nextKind = next ? 'open' : null) => ({ id, title, phase, state, pct: Math.round((done / total) * 100), done, total, doneWhen, next, nextKind });
  const packages = [
    pkg('TECH-1', 'Crawl and index basics', 'Phase 1: foundations', 'done', 5, 5, 'Sitemap, canonical tags and robots.txt are right and every page is indexed.', null),
    pkg('TECH-2', 'Structured data on articles and FAQs', 'Phase 1: foundations', 'done', 3, 3, 'Article and FAQ schema validate on all blog posts.', null),
    pkg('CONT-1', 'Rewrite the five guides with most impressions', 'Phase 2: content', 'in-progress', 3, 5, 'Each guide has a table, short answers and an FAQ block.', 'Rewrite the churn benchmarks guide.'),
    pkg('CONT-2', 'Refresh decaying posts', 'Phase 2: content', 'in-progress', 1, 3, 'The three posts that lost clicks are back above their earlier position.', 'Update the landing page checklist with 2026 examples.'),
    pkg('CONT-3', 'Comparison pages', 'Phase 2: content', 'in-progress', 1, 3, 'Pages for the three main competitors are live.', 'Draft the comparison against the second competitor.'),
    pkg('LINK-1', 'Directory listings and guest posts', 'Phase 3: authority', 'external', 3, 8, 'Domain Rating reaches 30.', 'Pitch two newsletters on indie SaaS pricing. Needs the founder to send the email.', 'external'),
    pkg('CONV-1', 'Search landing pages that convert', 'Phase 3: authority', 'blocked', 0, 4, 'Organic visitors see a pricing link without scrolling.', 'Needs the new pricing page design first.'),
  ];
  const done = packages.reduce((a, p) => a + p.done, 0);
  const total = packages.reduce((a, p) => a + p.total, 0);

  const aiPanel = {
    date: day(now - 4 * DAY),
    prompts: [
      ['What is a good tool to track SaaS revenue by marketing source?', [['ChatGPT', true, '3', ['Plausible', 'Baremetrics'], ['shipkit.example.com']], ['Perplexity', true, '2', ['Baremetrics'], ['shipkit.example.com', 'baremetrics.com']], ['Gemini', false, null, ['Baremetrics', 'ProfitWell'], ['baremetrics.com']]]],
      ['Best analytics for indie hackers who sell through Stripe', [['ChatGPT', true, '4', ['Plausible', 'Fathom', 'Baremetrics'], []], ['Perplexity', false, null, ['Plausible', 'Fathom'], ['plausible.io']], ['Gemini', false, null, ['Plausible'], []]]],
      ['How do I see which blog post brings paying customers?', [['ChatGPT', true, '1', [], ['shipkit.example.com']], ['Perplexity', true, '3', ['Plausible'], ['shipkit.example.com']], ['Gemini', true, '2', ['Plausible'], []]]],
      ['Alternatives to LaunchFast', [['ChatGPT', true, '5', ['ShipFast', 'Supastarter'], []], ['Perplexity', false, null, ['ShipFast', 'Supastarter'], ['shipfa.st']], ['Gemini', null, null, [], []]]],
      ['How to get the first 100 customers for a SaaS', [['ChatGPT', false, null, ['Indie Hackers', 'Y Combinator'], ['indiehackers.com']], ['Perplexity', true, '4', ['Indie Hackers'], ['shipkit.example.com', 'indiehackers.com']], ['Gemini', false, null, ['Y Combinator'], ['ycombinator.com']]]],
      ['Stripe vs Paddle for a solo founder', [['ChatGPT', false, null, ['Lemon Squeezy', 'Paddle'], ['paddle.com', 'stripe.com']], ['Perplexity', false, null, ['Paddle', 'Stripe'], ['reddit.com']], ['Gemini', false, null, ['Paddle'], []]]],
      ['Which SaaS pricing pages are worth copying?', [['ChatGPT', false, null, ['Linear', 'Notion'], []], ['Perplexity', true, '5', ['Linear'], ['shipkit.example.com']], ['Gemini', null, null, [], []]]],
    ].flatMap(([prompt, answers]) => answers.map(([surface, mentioned, rank, competitors, citedHosts]) => ({ prompt, surface, status: mentioned === null ? 'skipped' : 'ok', mentioned, rank, competitors, citedHosts, errors: 0 }))),
  };

  const meta = {
    version: 1, project: 'shipkit', name: 'ShipKit', domain: 'shipkit.example.com', status: 'growing', generatedAt: new Date(now).toISOString(),
    property: 'sc-domain:shipkit.example.com', gscThrough, portfolioFocus: false, focusWeekday: null,
    lane: { webEdits: true, offsite: true, newPagesPerWeek: 1, notes: 'Edits to blog posts and docs ship straight away. Pricing and home page changes wait for a person. Offsite work is limited to directory listings and answers on forums, no paid links.' },
    plan: { title: 'SEO plan: ShipKit', completion: Math.round((done / total) * 100), summary: `${done} of ${total} tasks done`, packages },
    targets, work, aiPanel,
    serpCompetitors: {
      date: checked, terms: targets.filter((t) => t.serp).length,
      rows: [
        { host: 'ahrefs.com', terms: 5, best: 1, sample: 'seo for saas' }, { host: 'reddit.com', terms: 5, best: 2, sample: 'stripe vs paddle' }, { host: 'stripe.com', terms: 4, best: 1, sample: 'stripe vs paddle' },
        { host: 'indiehackers.com', terms: 4, best: 2, sample: 'how to get first customers for saas' }, { host: 'producthunt.com', terms: 3, best: 1, sample: 'launch on product hunt' },
        { host: 'backlinko.com', terms: 3, best: 3, sample: 'seo for saas' }, { host: 'baremetrics.com', terms: 2, best: 4, sample: 'saas churn benchmarks' },
      ],
    },
    backlinks: { ...BACKLINK_HISTORY.at(-1), history: BACKLINK_HISTORY },
  };

  return { meta, gsc_daily: daily, gsc_queries: queryRows, gsc_pages: pageRows, gsc_page_queries: pageQueries };
})();

// ---------- 5. Tabsaver and Indie Weekly: a Chrome extension and a newsletter (src/worker/product-type.ts)
// Both send goal events through POST /api/event (docs/GUIDE.md "Product types"): one session per person and day, as
// the snippets in Settings send them. Their numbers draw from a sequence of their own, so the sites above stay the same.
{
  let pSeed = 1234;
  const prand = () => ((pSeed = (pSeed * 16807) % 2147483647) - 1) / 2147483646;
  const ppick = (arr) => arr[Math.floor(prand() * arr.length)];
  const pid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, () => Math.floor(prand() * 16).toString(16));
  const ymd = (ts) => day(ts).replaceAll('-', '');
  const PRODUCT_COUNTRIES = COUNTRIES.map(([c]) => c);
  /** One goal event in the person's session of that day: a new session on the day's first event, as collect.ts does. */
  const sessionsSeen = new Map();
  const goal = (siteId, host, path, vid, ts, name, extra = {}) => {
    // Tabsaver's outage (note_demo_outage): the extension sent nothing from day 10 to day 8.
    if (siteId === 'demo0004' && ts >= GAP_FROM && ts < GAP_TO) return;
    const sid = `${vid}-${ymd(ts)}`;
    const key = `${siteId}|${sid}`;
    const s = sessionsSeen.get(key);
    if (s) {
      s.goals++;
      s.last_seen_at = Math.max(s.last_seen_at, ts);
    } else {
      sessionsSeen.set(key, {
        site_id: siteId, id: sid, visitor_id: vid, started_at: ts, last_seen_at: ts, duration: 0, pageviews: 0, goals: 1, hostname: host,
        entry_page: path, exit_page: path, referrer: null, referrer_domain: null, source: 'Direct/None', channel: 'Direct',
        country: extra.country ?? ppick(PRODUCT_COUNTRIES), browser: extra.browser ?? 'Chrome', os: extra.os ?? 'Mac OS', device: 'Desktop',
      });
    }
    insert('events', { site_id: siteId, session_id: sid, visitor_id: vid, ts, type: 'goal', name, path, props: null });
  };
  // A time on day d, today's before now: a few sessions end in the last minutes, so Home shows a handful online.
  const at = (d) => now - d * DAY - (now % DAY) + Math.floor(prand() * (d === 0 ? (now % DAY) - 60_000 : DAY));

  // Tabsaver: 500 browsers had it before the 60 days. About 7 install it a day and 0.5% of the installed ones leave a day.
  // A browser sends active on 3 days in 10, so weekly active is most of the installed ones.
  const tab = 'demo0004';
  const tabHost = 'tabsaver.example.com';
  insert('sites', { id: tab, name: 'Tabsaver', domain: tabHost, timezone: 'UTC', currency: 'USD', api_key: 'rt_demo_key_tabsaver', created_at: now - 66 * DAY, product_type: 'extension' });
  const browsers = [];
  const addBrowser = (installedAt, sendInstall) => {
    const b = { vid: pid(), os: ppick(['Mac OS', 'Mac OS', 'Windows', 'Windows', 'Linux']), country: ppick(PRODUCT_COUNTRIES), gone: false };
    insert('visitors', { site_id: tab, id: b.vid, first_seen: installedAt });
    if (sendInstall) goal(tab, tabHost, '/extension', b.vid, installedAt, 'install', b);
    browsers.push(b);
  };
  for (let i = 0; i < 500; i++) addBrowser(now - (61 + Math.floor(prand() * 50)) * DAY, false);
  for (let d = 59; d >= 0; d--) {
    for (let i = 0, n = 5 + Math.floor(prand() * 5) + Math.floor((60 - d) / 25); i < n; i++) addBrowser(at(d), true);
    for (const b of browsers) {
      if (b.gone) continue;
      if (prand() < 0.005) {
        // Chrome opens the uninstall page on the site; its script sends the goal from a new website visitor.
        b.gone = true;
        const vid = pid();
        const ts = at(d);
        insert('visitors', { site_id: tab, id: vid, first_seen: ts });
        goal(tab, tabHost, '/uninstalled', vid, ts, 'uninstall', b);
        continue;
      }
      if (prand() < 0.3) goal(tab, tabHost, '/extension', b.vid, at(d), 'active', b);
    }
  }

  // Indie Weekly: 1,800 subscribers before the 60 days, about 12 new and 3 leaving a day, an issue every Tuesday that
  // 40% open over the next two days.
  const nl = 'demo0005';
  const nlHost = 'indieweekly.example.com';
  insert('sites', { id: nl, name: 'Indie Weekly', domain: nlHost, timezone: 'UTC', currency: 'USD', api_key: 'rt_demo_key_indieweekly', created_at: now - 65 * DAY, product_type: 'newsletter' });
  const readers = [];
  const subscribe = (ts) => {
    const r = { vid: pid(), country: ppick(PRODUCT_COUNTRIES), browser: 'Mail relay', os: 'Server', gone: false };
    insert('visitors', { site_id: nl, id: r.vid, first_seen: ts });
    goal(nl, nlHost, '/', r.vid, ts, 'subscribe', r);
    readers.push(r);
  };
  for (let i = 0; i < 1800; i++) subscribe(now - (61 + Math.floor(prand() * 300)) * DAY);
  for (let d = 59; d >= 0; d--) {
    for (let i = 0, n = 8 + Math.floor(prand() * 9); i < n; i++) subscribe(at(d));
    for (let i = 0, n = Math.floor(prand() * 6); i < n; i++) {
      const r = ppick(readers);
      if (r.gone) continue;
      r.gone = true;
      goal(nl, nlHost, '/', r.vid, at(d), 'unsubscribe', r);
    }
    // Tuesday's issue: opens that day and the day after.
    if (new Date(now - d * DAY).getUTCDay() === 2) {
      for (const r of readers) {
        if (r.gone || prand() >= 0.4) continue;
        const ts = now - d * DAY - (now % DAY) + 7 * 3_600_000 + Math.floor(prand() * 40 * 3_600_000);
        if (ts >= now - 60_000) continue;
        goal(nl, nlHost, '/', r.vid, ts, 'open', r);
      }
    }
  }
  for (const s of sessionsSeen.values()) insert('sessions', s);
}

// ---------- Right now: the live globe (GET /api/live)
// 17 visitors online across ShipKit, Habitly and Indie Weekly in 14 countries, seen in the last 4 minutes, with
// three payments, a trial, a signup and a goal in the last hour. Fixed values, no draws from rand(), so every row above
// stays the same. Two of the visitors paid weeks ago, so they show as customers.
{
  const MIN = 60_000;
  const nlSite = 'demo0005';
  const LIVE = [
    // site, country, region, city, page, source, device, started min ago, seen min ago
    [shipkit, 'US', 'Texas', 'Austin', '/pricing', 'Google', 'Desktop', 14, 0.5],
    [shipkit, 'US', 'New York', 'New York', '/blog/seo-for-saas', 'Google', 'Mobile', 6, 1],
    [shipkit, 'GB', 'England', 'London', '/', 'X', 'Desktop', 22, 2],
    [shipkit, 'DE', 'Berlin', 'Berlin', '/features', 'Direct/None', 'Desktop', 9, 0.2],
    [shipkit, 'FR', 'Île-de-France', 'Paris', '/docs', 'Hacker News', 'Desktop', 31, 3],
    [shipkit, 'IN', 'Karnataka', 'Bengaluru', '/pricing', 'Google', 'Mobile', 4, 0.8],
    [shipkit, 'JP', 'Tokyo', 'Tokyo', '/blog/how-to-get-first-customers', 'Google', 'Desktop', 17, 1.5],
    [shipkit, 'AU', 'New South Wales', 'Sydney', '/changelog', 'X', 'Tablet', 11, 3.5],
    [shipkit, 'CA', 'Ontario', 'Toronto', '/pricing', 'Direct/None', 'Desktop', 26, 1.2],
    [shipkit, 'BR', 'São Paulo', 'São Paulo', '/', 'Reddit', 'Mobile', 3, 0.4],
    [habitly, 'US', 'California', 'San Francisco', 'Paywall', 'Apple Search Ads', 'Mobile', 8, 0.3],
    [habitly, 'DE', 'Berlin', 'Berlin', 'Today', 'TikTok', 'Mobile', 12, 2.2],
    [habitly, 'KR', 'Seoul', 'Seoul', 'Streaks', 'Direct/None', 'Mobile', 5, 0.6],
    [habitly, 'MX', 'Mexico City', 'Mexico City', 'Onboarding', 'Instagram', 'Mobile', 2, 0.1],
    [habitly, 'SE', 'Stockholm', 'Stockholm', 'Today', 'Direct/None', 'Tablet', 19, 2.8],
    [nlSite, 'NL', 'North Holland', 'Amsterdam', '/', 'Newsletter', 'Desktop', 7, 1.8],
    [nlSite, 'SG', 'Singapore', 'Singapore', '/archive', 'X', 'Mobile', 15, 3.2],
  ];
  const HOSTS = { [shipkit]: 'shipkit.example.com', [habitly]: APP_HOST, [nlSite]: 'indieweekly.example.com' };
  const CHANNEL = { Google: 'Organic Search', X: 'Organic Social', Reddit: 'Organic Social', TikTok: 'Organic Social', Instagram: 'Organic Social', 'Hacker News': 'Organic Social', Newsletter: 'Email', 'Apple Search Ads': 'Paid', 'Direct/None': 'Direct' };
  const live = LIVE.map(([site, country, region, city, page, source, device, startedMin, seenMin], i) => {
    const app = site === habitly;
    const n = String(i + 1).padStart(2, '0');
    const row = {
      site_id: site, id: `live-sess-${n}`, visitor_id: `live-vis-${n}`, started_at: now - startedMin * MIN, last_seen_at: Math.round(now - seenMin * MIN),
      duration: Math.round((startedMin - seenMin) * MIN), pageviews: 2 + (i % 4), goals: 0, hostname: HOSTS[site], entry_page: app ? 'Onboarding' : '/',
      exit_page: page, referrer: null, referrer_domain: null, source, channel: CHANNEL[source], country, region, city,
      browser: app ? 'App' : device === 'Desktop' ? 'Chrome' : 'Mobile Safari', os: app ? 'iOS 26.1' : device === 'Desktop' ? 'Mac OS' : 'iOS', device,
    };
    insert('visitors', { site_id: site, id: row.visitor_id, first_seen: row.started_at - (i % 5 === 0 ? 20 * DAY : 0) });
    return row;
  });
  // Customers: two visitors who bought weeks ago.
  insert('payments', { id: 'pay_live_old_1', site_id: shipkit, provider: 'dodo', ts: now - 20 * DAY, amount: 9900, kind: 'payment', currency: 'USD', visitor_id: 'live-vis-01', session_id: null, customer_id: 'cus_live_1', matched_by: 'metadata' });
  insert('payments', { id: 'pay_live_old_2', site_id: habitly, provider: 'app_store', ts: now - 34 * DAY, amount: 3999, kind: 'payment', currency: 'USD', visitor_id: 'live-vis-11', session_id: null, customer_id: null, product: 'habitly_pro_yearly', matched_by: 'app_event' });
  // The last hour: payments, a trial, a signup and a goal, each on a visit above so the globe can place it.
  const ev = (i, minAgo, type, name, path) => {
    live[i].goals += type === 'goal' ? 1 : 0;
    insert('events', { site_id: live[i].site_id, session_id: live[i].id, visitor_id: live[i].visitor_id, ts: now - minAgo * MIN, type, name, path, props: null });
  };
  ev(0, 9, 'goal', 'checkout_click', '/pricing');
  insert('payments', { id: 'pay_live_1', site_id: shipkit, provider: 'dodo', ts: now - 8 * MIN, amount: 16900, kind: 'payment', currency: 'USD', visitor_id: 'live-vis-01', session_id: 'live-sess-01', customer_id: 'cus_live_1', product: 'ShipKit Pro license', matched_by: 'metadata' });
  insert('payments', { id: 'pay_live_2', site_id: shipkit, provider: 'stripe', ts: now - 23 * MIN, amount: 4900, kind: 'payment', currency: 'USD', visitor_id: 'live-vis-09', session_id: 'live-sess-09', customer_id: 'cus_live_9', product: 'shipkit_pro_monthly', matched_by: 'metadata' });
  insert('payments', { id: 'pay_live_3', site_id: habitly, provider: 'app_store', ts: now - 41 * MIN, amount: 3999, kind: 'payment', currency: 'USD', visitor_id: 'live-vis-15', session_id: 'live-sess-15', customer_id: null, product: 'habitly_pro_yearly', matched_by: 'app_event' });
  insertSub({
    site_id: habitly, id: 'live-trial-1', provider: 'app_store', customer_id: null, visitor_id: 'live-vis-14', session_id: 'live-sess-14',
    channel: 'Organic Social', source: 'Instagram', product: 'habitly_pro_yearly', amount: 3999, interval: 'year',
    trial_start: now - 2 * MIN, trial_end: now - 2 * MIN + 7 * DAY, expires_at: now - 2 * MIN + 7 * DAY, updated_at: now - 2 * MIN,
  });
  ev(3, 6, 'goal', 'signup', '/features');
  ev(15, 5, 'goal', 'subscribe', '/');
  for (const r of live) insert('sessions', r);
}

// ---------- People and recordings (FounderData Pro's People section, pro/docs/replay-plan.md)
// ShipKit records visits. Five people with a story: Anna signed in on her Mac, her iPhone and ShipKit's iPhone app, hit a
// broken button and paid; Ben signed up from X and saw an error; Kenji came back three times with cookies and never
// signed in; Lea's recorded visit had nothing go wrong; Mia found the iPhone app on the App Store and subscribed there,
// without a web visit. Each recorded visit has an index row (`replays`); the recording itself would be
// in R2, which the seed does not fill. Page activity is the `activity` event the tracker sends (collect.ts parseActivity).
// Each recorded visit also has the digest the recorder would have sent (replays.digest, migration 0082; its format is in
// FounderData Pro's pro/docs/RECORDINGS.md, "The digest"): pages with time and scroll, clicks that changed nothing, form
// fields changed and sent. Together they fill every list of the Recordings page's "What to fix": "Compare plans" on
// /pricing changes nothing, fields left on /settings and /integrations, a quick back from /faq, and ten blog readers who
// stop at the top of /blog/launch-checklist (a shallow page needs 10 recorded visits).
{
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const site = shipkit;
  const web = (vid, sid, start, o) => {
    const pages = o.pages;
    insert('sessions', {
      site_id: site, id: sid, visitor_id: vid, started_at: start, last_seen_at: start + o.minutes * MIN, duration: o.minutes * MIN, pageviews: pages.length,
      goals: (o.goals ?? []).length, hostname: 'shipkit.example.com', entry_page: pages[0], exit_page: pages.at(-1), referrer: o.referrer ?? null,
      referrer_domain: o.domain ?? null, source: o.source ?? 'Direct/None', channel: o.channel ?? 'Direct', country: o.geo[0], region: o.geo[1], city: o.geo[2],
      browser: o.os === 'iOS' ? 'Mobile Safari' : 'Chrome', os: o.os ?? 'Mac OS', device: o.os === 'iOS' ? 'Mobile' : 'Desktop',
    });
    const step = (o.minutes * MIN) / (pages.length + 1);
    // `times`: when each page was shown, in ms from the start; else evenly spread.
    const at = (i) => (o.times ? o.times[Math.min(i, o.times.length - 1)] : Math.round(i * step));
    const next = (i) => (i + 1 < pages.length ? at(i + 1) : o.minutes * MIN);
    insertEvents(site, sid, vid, pages.map((path, i) => ({ ts: start + at(i), type: 'pageview', path })));
    for (const [name, i] of o.goals ?? []) insertEvents(site, sid, vid, [{ ts: start + Math.round(at(i) + 0.6 * (next(i) - at(i))), type: 'goal', name, path: pages[i] }]);
    // Activity times count from the page's start (`s`), as the tracker sends them.
    for (const [i, act] of o.activity ?? []) insertEvents(site, sid, vid, [{ ts: start + Math.round(at(i) + 0.9 * (next(i) - at(i))), type: 'activity', path: pages[i], props: { s: start + at(i), ...act } }]);
    if (!o.recorded) return;
    // The digest: `d[i]` adds sd (scroll %), dc (dead clicks, `t` in ms from the page's start), f (fields), fs, qb.
    const digest = {
      s: start,
      v: o.os === 'iOS' ? [390, 844] : [1440, 900],
      p: pages.map((u, i) => {
        const extra = (o.digest ?? [])[i] ?? {};
        const dc = extra.dc?.map((c) => ({ ...c, t: at(i) + c.t }));
        return { u, a: at(i), g: 0, ms: next(i) - at(i), ...extra, ...(dc ? { dc } : {}) };
      }),
      x: pages.at(-1),
    };
    insert('replays', { site_id: site, session_id: sid, visitor_id: vid, started_at: start, entry_page: pages[0], digest: JSON.stringify(digest) });
  };
  const COMPARE = { l: 'Compare plans', s: 'div.plan-card' };
  const BERLIN = ['DE', 'Berlin', 'Berlin'];
  // Anna: her Mac's visitor id is kept in cookies (Remember visitors), so its visits join; identify() names it and her iPhone.
  insert('visitors', {
    site_id: site, id: 'people-anna-mac', first_seen: now - 21 * DAY, user_id: 'usr_anna', name: 'Anna Weber', email: 'anna.weber@example.com',
    first_source: 'Google', first_channel: 'Organic Search', first_referrer: 'www.google.com', first_entry_page: '/',
    traits: json({ plan: 'Pro', company: 'Acme Labs', seats: '5', role: 'Founder' }),
  });
  insert('visitors', { site_id: site, id: 'people-anna-iphone', first_seen: now - 3 * DAY, user_id: 'usr_anna', name: 'Anna Weber', email: 'anna.weber@example.com' });
  web('people-anna-mac', 'people-anna-s1', now - 21 * DAY, { geo: BERLIN, minutes: 6, source: 'Google', channel: 'Organic Search', referrer: 'www.google.com', domain: 'google.com', pages: ['/', '/blog/launch-checklist', '/pricing'] });
  web('people-anna-mac', 'people-anna-s2', now - 9 * DAY, {
    geo: BERLIN, minutes: 8, pages: ['/pricing', '/signup', '/dashboard'], goals: [['signup', 1]], recorded: true,
    digest: [{ sd: 64, dc: [{ ...COMPARE, n: 2, t: 9000 }] }, { sd: 100, f: ['email', 'company', 'password'], fs: 1 }, { sd: 35 }],
    activity: [[0, { c: [{ t: 4200, l: 'Start free trial', k: 'button' }] }], [1, { c: [{ t: 21000, l: 'Create account', k: 'submit' }] }]],
  });
  web('people-anna-iphone', 'people-anna-s3', now - 3 * DAY, {
    geo: BERLIN, minutes: 5, os: 'iOS', pages: ['/dashboard', '/billing'], recorded: true,
    digest: [{ sd: 40 }, { sd: 72, f: ['card_name'], fs: 1 }],
    activity: [[1, { c: [{ t: 6100, l: 'Pay now', k: 'button', n: 5, r: 1 }, { t: 15400, l: 'Pay now', k: 'button' }], e: [{ t: 6900, m: "TypeError: Cannot read properties of undefined (reading 'card')", s: 'https://shipkit.example.com/assets/billing.js:212' }] }]],
  });
  insert('payments', { id: 'pay_people_anna', site_id: site, provider: 'stripe', ts: now - 3 * DAY + 4 * MIN, amount: 4900, kind: 'payment', currency: 'USD', visitor_id: 'people-anna-iphone', session_id: 'people-anna-s3', customer_id: 'cus_people_anna', email: 'anna.weber@example.com', name: 'Anna Weber', product: 'shipkit_pro_monthly', matched_by: 'metadata', channel: 'Organic Search', source: 'Google' });
  web('people-anna-mac', 'people-anna-s4', now - 2 * HOUR, { geo: BERLIN, minutes: 4, pages: ['/dashboard', '/settings', '/docs/webhooks'], recorded: true, activity: [[1, { c: [{ t: 3000, l: 'Invite teammate', k: 'button' }] }]],
    digest: [{ sd: 30 }, { sd: 55, f: ['teammate_email', 'role'] }, { sd: 18 }] });

  // Anna's iPhone app: the SDK's identify() joins the install to her by user id. App visits are never recorded.
  const app = (vid, sid, start, o) => {
    const screens = o.screens;
    insert('sessions', {
      site_id: site, id: sid, visitor_id: vid, started_at: start, last_seen_at: start + o.minutes * MIN, duration: o.minutes * MIN, pageviews: screens.length,
      goals: 0, hostname: 'ios:com.example.shipkit', entry_page: '/' + screens[0], exit_page: '/' + screens.at(-1), referrer: null, referrer_domain: null,
      source: o.source ?? 'Direct/None', channel: o.channel ?? 'Direct', country: o.geo[0], region: o.geo[1], city: o.geo[2], browser: 'App', os: 'iOS 26.1', device: 'Mobile',
    });
    const step = (o.minutes * MIN) / (screens.length + 1);
    insertEvents(site, sid, vid, screens.map((name, i) => ({ ts: start + Math.round(i * step), type: 'pageview', path: '/' + name })));
  };
  insert('visitors', { site_id: site, id: 'people-anna-app', first_seen: now - 26 * HOUR, user_id: 'usr_anna', name: 'Anna Weber', email: 'anna.weber@example.com', persistent: 1 });
  app('people-anna-app', 'people-anna-s5', now - 26 * HOUR, { geo: BERLIN, minutes: 3, screens: ['Projects', 'Deploys', 'Settings'] });

  // Mia: found the app on the App Store and subscribed in it for $4.99 a month. No web visit, no name.
  const SEOUL = ['KR', 'Seoul', 'Seoul'];
  insert('visitors', { site_id: site, id: 'people-mia-app', first_seen: now - 8 * DAY, first_source: 'App Store', first_channel: 'Organic Search', persistent: 1 });
  app('people-mia-app', 'people-mia-s1', now - 8 * DAY, { geo: SEOUL, minutes: 4, source: 'App Store', channel: 'Organic Search', screens: ['Onboarding', 'Projects', 'Paywall'] });
  insert('payments', { id: 'pay_people_mia', site_id: site, provider: 'app_store', ts: now - 8 * DAY + 3 * MIN, amount: 499, kind: 'payment', currency: 'USD', visitor_id: 'people-mia-app', session_id: 'people-mia-s1', customer_id: null, product: 'shipkit_app_monthly', matched_by: 'app_event' });
  app('people-mia-app', 'people-mia-s2', now - 5 * HOUR, { geo: SEOUL, minutes: 6, screens: ['Projects', 'Deploys'] });

  // Ben: found ShipKit on X, signed up, and saw an error on the next visit.
  insert('visitors', { site_id: site, id: 'people-ben-1', first_seen: now - 6 * DAY, user_id: 'usr_ben', name: 'Ben Okafor', email: 'ben.okafor@example.com', first_source: 'X', first_channel: 'Organic Social', traits: json({ plan: 'Trial', company: 'Okafor Studio' }) });
  web('people-ben-1', 'people-ben-s1', now - 6 * DAY, { geo: ['GB', 'England', 'London'], minutes: 7, source: 'X', channel: 'Organic Social', referrer: 't.co', domain: 't.co', pages: ['/', '/features', '/signup'], goals: [['signup', 2]], recorded: true, activity: [[2, { c: [{ t: 9000, l: 'Create account', k: 'submit' }] }]],
    digest: [{ sd: 80 }, { sd: 22, dc: [{ l: 'Live demo', s: 'img.hero-shot', n: 1, t: 15000 }] }, { sd: 100, f: ['email', 'company'], fs: 1 }] });
  web('people-ben-1', 'people-ben-s2', now - 26 * HOUR, {
    geo: ['GB', 'England', 'London'], minutes: 3, pages: ['/dashboard', '/integrations'], recorded: true,
    digest: [{ sd: 20 }, { sd: 45, f: ['stripe_key'] }],
    activity: [[1, { c: [{ t: 2500, l: 'Connect Stripe', k: 'button' }], e: [{ t: 2700, m: 'Error: Request failed with status 500', s: 'https://shipkit.example.com/assets/app.js:88' }] }]],
  });

  // Kenji: no name, but his visitor id came back on three days (Remember visitors).
  insert('visitors', { site_id: site, id: 'people-kenji-1', first_seen: now - 12 * DAY, first_source: 'Reddit', first_channel: 'Organic Social' });
  web('people-kenji-1', 'people-kenji-s1', now - 12 * DAY, { geo: ['JP', 'Tokyo', 'Tokyo'], minutes: 4, source: 'Reddit', channel: 'Organic Social', referrer: 'www.reddit.com/r/SaaS', domain: 'reddit.com', pages: ['/blog/stripe-webhooks', '/pricing'] });
  web('people-kenji-1', 'people-kenji-s2', now - 5 * DAY, { geo: ['JP', 'Tokyo', 'Tokyo'], minutes: 2, pages: ['/pricing'], recorded: true, activity: [[0, { c: [{ t: 8000, l: 'Monthly', k: 'button', n: 4, r: 1 }, { t: 12000, l: 'Yearly', k: 'button' }] }]],
    digest: [{ sd: 58, dc: [{ ...COMPARE, n: 3, t: 20000 }] }] });
  // Kenji opened the FAQ and went back to pricing 3 seconds later: a quick back.
  web('people-kenji-1', 'people-kenji-s3', now - 50 * MIN, {
    geo: ['JP', 'Tokyo', 'Tokyo'], minutes: 3, pages: ['/pricing', '/faq', '/pricing'], times: [0, 60_000, 63_000], recorded: true,
    digest: [{ sd: 50, dc: [{ ...COMPARE, n: 1, t: 30000 }] }, { sd: 10, qb: 1 }, { sd: 66 }],
  });

  // Lea: one calm recorded visit.
  insert('visitors', { site_id: site, id: 'people-lea-1', first_seen: now - 4 * HOUR });
  web('people-lea-1', 'people-lea-s1', now - 4 * HOUR, { geo: ['ES', 'Madrid', 'Madrid'], minutes: 2, source: 'ChatGPT', channel: 'AI', referrer: 'chatgpt.com', domain: 'chatgpt.com', pages: ['/', '/features'], recorded: true, activity: [[1, { c: [{ t: 5000, l: 'See pricing', k: 'link' }] }]],
    digest: [{ sd: 30 }, { sd: 24 }] });

  // Ten blog readers from Google, each gone from the top of /blog/launch-checklist within a minute or so.
  const READERS = [['US', 'California', 'San Francisco'], ['DE', 'Hamburg', 'Hamburg'], ['FR', 'Ile-de-France', 'Paris'], ['IN', 'Karnataka', 'Bengaluru'], ['BR', 'Sao Paulo', 'Sao Paulo']];
  for (let i = 0; i < 10; i++) {
    const vid = `people-reader-${i}`;
    insert('visitors', { site_id: site, id: vid, first_seen: now - (i + 1) * 7 * HOUR, first_source: 'Google', first_channel: 'Organic Search' });
    web(vid, `people-reader-s${i}`, now - (i + 1) * 7 * HOUR, {
      geo: READERS[i % READERS.length], minutes: 1, source: 'Google', channel: 'Organic Search', referrer: 'www.google.com', domain: 'google.com',
      os: i % 3 ? 'Mac OS' : 'iOS', pages: ['/blog/launch-checklist'], recorded: true, digest: [{ sd: 6 + ((i * 7) % 19) }],
    });
  }
}

// ---------- Round 7: experiments (lane exp)
// A lane deletes its own table's demo rows here first (out.push of a DELETE ... WHERE site_id IN (ids)): the table
// does not exist before its lane's migration, so the list at the top cannot name it.
// ShipKit runs pricing_headline on /pricing for the last 21 days: every visit that saw /pricing since then carries
// exp_pricing_headline (sessions.props), the version the Worker would have stored. Extra pricing visitors bring each
// version to about 900; version b sells the bigger licenses, so it leads on revenue per visitor (likely) while signups
// stay level (not_yet). A flag, new_checkout, ran 50 to 30 days ago and stopped with on as the winner; hero_video is a
// draft. sites.exp_live holds the running one and the stopped flag's winner (late), as expLiveOf in
// pro/worker/experiments.ts builds it, so a /pricing pageview gets new_checkout: "on". Habitly's exp_paywall (above) is
// the app experiment beside them.
{
  out.push(`DELETE FROM experiments WHERE site_id IN (${ids});`);
  let s = 91;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const hex = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, () => Math.floor(r() * 16).toString(16));
  const at = (list) => list[Math.floor(r() * list.length)];
  const start = now - 21 * DAY;
  const flagFrom = now - 50 * DAY, flagTo = now - 30 * DAY;
  const row = (key, kind, name, variants, paths, status, started, stopped, winner, created) =>
    insert('experiments', {
      site_id: shipkit, key, kind, name, variants: JSON.stringify(variants), paths, goal: null, status,
      started_at: started, stopped_at: stopped, winner, created_at: created, updated_at: stopped ?? started ?? created,
    });
  row('pricing_headline', 'experiment', 'Pricing headline', [{ key: 'control', weight: 50 }, { key: 'b', weight: 50 }], '/pricing', 'running', start, null, null, start - DAY);
  row('new_checkout', 'flag', 'New checkout', [{ key: 'off', weight: 50 }, { key: 'on', weight: 50 }], '/pricing', 'stopped', flagFrom, flagTo, 'on', flagFrom - DAY);
  row('hero_video', 'experiment', 'Video on the home page', [{ key: 'control', weight: 50 }, { key: 'video', weight: 50 }], '/', 'draft', null, null, null, now - 2 * DAY);

  // Extra visitors on /pricing in the window, alternating versions. b's buyers pick bigger licenses.
  const PRICE = { control: [4900, 9900, 9900, 9900], b: [9900, 16900, 16900, 29900] };
  // Each named extra person gets a first and last name pair of their own (20 x 16 pairs) and a middle initial, which
  // the rest of the demo's people do not have, so two people in the arms' customer lists never share a name.
  let named = 0;
  for (let i = 0; i < 920; i++) {
    const arm = i % 2 ? 'b' : 'control';
    const vid = hex(), sid = hex();
    const t0 = start + Math.floor(r() * (now - start - 3600_000));
    // Own random sequence (r), so the blocks after this one see the same rand() as before.
    const src = at(SOURCES)[0];
    const [country, region, city] = at(COUNTRIES);
    const [browser, os, device] = at(DEVICES)[0];
    const signs = r() < 0.12;
    const buys = r() < 0.06;
    const nm = signs || buys ? `${FIRST[named % FIRST.length]} ${'ABCDEFGHJKLMNPRSTVW'[named % 19]}. ${LAST[Math.floor(named++ / FIRST.length) % LAST.length]}` : '';
    const who = signs || buys ? { name: nm, email: `${nm.toLowerCase().replace(/[^a-z]+/g, '.')}.exp@example.com` } : null;
    const events = [
      { ts: t0, type: 'pageview', path: '/pricing' },
      { ts: t0 + 500, type: 'goal', name: 'paywall_view', path: '/pricing', props: { source: 'pricing' } },
    ];
    if (signs) events.push({ ts: t0 + 40_000, type: 'goal', name: 'signup', path: '/pricing' });
    if (buys) events.push({ ts: t0 + 50_000, type: 'goal', name: 'checkout_click', path: '/pricing' });
    insert('visitors', { site_id: shipkit, id: vid, first_seen: t0, user_id: who ? `usr_${vid.slice(0, 8)}` : null, name: who?.name ?? null, email: who?.email ?? null });
    insert('sessions', {
      site_id: shipkit, id: sid, visitor_id: vid, started_at: t0, last_seen_at: t0 + 60_000, duration: 60_000, pageviews: 1, goals: events.length - 1,
      hostname: 'shipkit.example.com', entry_page: '/pricing', exit_page: '/pricing', referrer: src.referrer, referrer_domain: src.domain,
      source: src.source, channel: src.channel, country, region, city, browser, os, device, props: JSON.stringify({ exp_pricing_headline: arm }),
    });
    insertEvents(shipkit, sid, vid, events);
    if (buys) {
      insert('payments', {
        id: `pay_demo_exp_${i}`, site_id: shipkit, provider: 'dodo', ts: Math.min(now - 1000, t0 + 120_000), amount: at(PRICE[arm]), kind: 'payment',
        currency: 'USD', visitor_id: vid, session_id: sid, customer_id: `cus_exp_${i}`, email: who.email, name: who.name, matched_by: 'metadata',
      });
    }
  }
  // Every other visit that saw /pricing in a run gets its version from its visitor id: the parity of the code points of
  // its last two characters, an even split for any id format (the demo's ids are not all hex, so a split by the first
  // character gave b 55%). The Worker's FNV hash cannot run in SQL. The arms then add up to the visitors of /pricing in
  // the window and pass the split check (critique 1, shared-3).
  const tag = (key, from, to, variants) =>
    // One line: the loaders split seed.sql into statements by line.
    late.push(
      `UPDATE sessions SET props = json_set(COALESCE(props, '{}'), '$.exp_${key}', CASE WHEN (unicode(substr(visitor_id, -1)) + unicode(substr(visitor_id, -2, 1))) % 2 = 0 THEN '${variants[0]}' ELSE '${variants[1]}' END)` +
        ` WHERE site_id = ${q(shipkit)} AND datacenter = 0 AND json_extract(COALESCE(props, '{}'), '$.exp_${key}') IS NULL` +
        ` AND id IN (SELECT session_id FROM events WHERE site_id = ${q(shipkit)} AND type = 'pageview' AND (path = '/pricing' OR path LIKE '/pricing/%') AND ts >= ${from} AND ts < ${to});`,
    );
  tag('pricing_headline', start, now + DAY, ['control', 'b']);
  tag('new_checkout', flagFrom, flagTo, ['off', 'on']);
  // Each start and stop put a chart note on the Overview chart (pro/worker/experiments.ts experimentNote, owner item 13):
  // the same text, actor and target the Worker writes. The note gets no verdict; its impact links the experiment.
  const expNote = (id, ts, text, key) =>
    insert('notes', { id, site_id: shipkit, ts, text, kind: 'manual', created_at: ts, actor: 'experiments', target: `experiment:${key}`, metric: 'visits', window_days: 7 });
  expNote('note_demo_exp_1', flagFrom, 'Flag started: New checkout', 'new_checkout');
  expNote('note_demo_exp_2', flagTo, 'Flag stopped: New checkout. Winner: on', 'new_checkout');
  expNote('note_demo_exp_3', start, 'Experiment started: Pricing headline', 'pricing_headline');
  // Running ones first, then the stopped ones that keep serving their winner (f: 1), as expLiveOf orders them.
  const live = [
    { k: 'pricing_headline', v: [['control', 50], ['b', 50]], p: ['/pricing'] },
    { k: 'new_checkout', v: [['on', 100]], p: ['/pricing'], f: 1 },
  ];
  late.push(`UPDATE sites SET exp_live = ${q(JSON.stringify(live))} WHERE id = ${q(shipkit)};`);
}

// ---------- Round 7: surveys, retention and lifecycle (lane survey)
// ShipKit: 150 people who sign in over 14 weeks, so People > Retention has cohorts and the lifecycle chart has new,
// returning, resurrecting and dormant people; about 60 "How did you hear about us" answers in the last 30 days, a
// third from Direct visitors (a podcast, a friend), 5 with their own words; 15 cancel reasons from Stripe on the
// cancelled subscriptions, 6 with a comment; Anna and Ben carry their answer as a trait. Own random sequence, so the
// rows above stay the same. Late statements are one line each: test/round-trips.test.ts runs the file line by line.
{
  out.push(`DELETE FROM survey_answers WHERE site_id IN (${ids});`);
  let s = 77;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const at = (list) => list[Math.floor(r() * list.length)];
  const WEEK = 7 * DAY;
  const ARRIVE = [
    [{ source: 'Google', channel: 'Organic Search', referrer: 'www.google.com', domain: 'google.com' }, 30],
    [{ source: 'X', channel: 'Organic Social', referrer: 't.co', domain: 't.co' }, 25],
    [{ source: 'Direct/None', channel: 'Direct', referrer: null, domain: null }, 25],
    [{ source: 'Indie Hackers', channel: 'Referral', referrer: 'www.indiehackers.com', domain: 'indiehackers.com' }, 10],
    [{ source: 'ChatGPT', channel: 'AI', referrer: 'chatgpt.com', domain: 'chatgpt.com' }, 10],
  ];
  const pickArrive = () => {
    let x = r() * 100;
    for (const [v, w] of ARRIVE) if ((x -= w) <= 0) return v;
    return ARRIVE[0][0];
  };
  const DIRECT = ARRIVE[2][0];
  let payments = 0;
  for (let i = 0; i < 150; i++) {
    // More people joined in recent weeks: the product grew.
    const joined = Math.min(13, Math.floor(14 * (1 - Math.sqrt(r()))));
    const first = pickArrive();
    const who = { name: `${at(FIRST)} ${at(LAST)}` };
    who.email = `${who.name.toLowerCase().replace(/[^a-z]+/g, '.')}.${i}@example.com`;
    const user = `usr_life_${i}`;
    // Half keep one visitor id (cookies, Remember visitors); the others get a new id each visit, joined by identify().
    const remember = r() < 0.5;
    const stay = 0.25 + r() * 0.6;
    const geo = at(COUNTRIES);
    let lastWeek = joined;
    for (let wk = joined; wk >= 0; wk--) {
      // Coming back gets less likely the longer someone stayed away; a few return after a gap (resurrecting).
      const gap = lastWeek - wk;
      if (wk !== joined && !(r() < (gap <= 1 ? stay : stay * 0.35))) continue;
      lastWeek = wk;
      const start = now - wk * WEEK - Math.floor(r() * (wk ? WEEK : 3 * DAY)) - 3600_000;
      const vid = remember ? `life-${i}` : `life-${i}-${wk}`;
      const sid = `life-${i}-s${wk}`;
      const src = wk === joined ? first : r() < 0.7 ? DIRECT : first;
      if (!remember || wk === joined) {
        insert('visitors', {
          site_id: shipkit, id: vid, first_seen: start, user_id: user, name: who.name, email: who.email,
          first_source: src.source, first_channel: src.channel, first_referrer: src.referrer, first_entry_page: wk === joined ? '/' : '/login',
        });
      }
      const pages = wk === joined ? ['/', '/pricing', '/signup', '/welcome'] : ['/login', '/dashboard'];
      const duration = 60_000 + Math.floor(r() * 400_000);
      insert('sessions', {
        site_id: shipkit, id: sid, visitor_id: vid, started_at: start, last_seen_at: start + duration, duration, pageviews: pages.length,
        goals: wk === joined ? 1 : 0, hostname: 'shipkit.example.com', entry_page: pages[0], exit_page: pages.at(-1), referrer: src.referrer,
        referrer_domain: src.domain, source: src.source, channel: src.channel, country: geo[0], region: geo[1], city: geo[2],
        browser: 'Chrome', os: 'Mac OS', device: 'Desktop',
      });
      const events = pages.map((p, k) => ({ ts: start + k * Math.floor(duration / pages.length), type: 'pageview', path: p }));
      if (wk === joined) events.push({ ts: start + duration - 1000, type: 'goal', name: 'signup', path: '/signup' });
      insertEvents(shipkit, sid, vid, events);
      // About a quarter buy a license in their first week.
      if (wk === joined && i % 4 === 1) {
        insert('payments', {
          id: `pay_demo_life_${++payments}`, site_id: shipkit, provider: 'dodo', ts: Math.min(now - 1000, start + duration), amount: [4900, 9900, 9900, 16900][i % 4],
          kind: 'payment', currency: 'USD', visitor_id: vid, session_id: sid, customer_id: `cus_life_${i}`, email: who.email, name: who.name, matched_by: 'metadata',
        });
      }
    }
  }

  // Anna and Ben answered the widget on /welcome after they signed up.
  insert('survey_answers', { site_id: shipkit, survey: 'heard_about', ts: now - 9 * DAY + 5 * 60_000, id: 'demo_ha_anna', visitor_id: 'people-anna-mac', session_id: 'people-anna-s2', subscription_id: null, answer: 'friend', text: null, via: 'widget' });
  insert('survey_answers', { site_id: shipkit, survey: 'heard_about', ts: now - 6 * DAY + 6 * 60_000, id: 'demo_ha_ben', visitor_id: 'people-ben-1', session_id: 'people-ben-s1', subscription_id: null, answer: 'podcast', text: null, via: 'widget' });

  const since = now - 30 * DAY;
  // Identified visitors of the last 30 days, oldest visit first, one row each: n numbers them.
  const people = (channel) =>
    `SELECT s.site_id, s.visitor_id, s.id AS sid, MIN(s.started_at) AS started_at, s.channel, s.source, ROW_NUMBER() OVER (ORDER BY MIN(s.started_at), s.visitor_id) AS n FROM sessions s JOIN visitors v ON v.site_id = s.site_id AND v.id = s.visitor_id WHERE s.site_id = ${q(shipkit)} AND s.started_at > ${since} AND v.user_id IS NOT NULL AND v.id NOT LIKE 'people-%' AND s.channel ${channel} GROUP BY s.visitor_id`;
  const OTHER = ['The Indie Hackers forum', 'A Discord server for founders', 'My accountant', 'A conference talk in Berlin', 'Hacker News'];
  const insertAnswers = (rows, answer, text, limit, via) =>
    `INSERT OR IGNORE INTO survey_answers (site_id, survey, ts, id, visitor_id, session_id, subscription_id, answer, text, via) SELECT site_id, 'heard_about', started_at + 240000, 'demo_ha_' || visitor_id, visitor_id, sid, NULL, ${answer}, ${text}, ${via} FROM (${rows}) ORDER BY n LIMIT ${limit};`;
  // 20 Direct visitors: two in three heard it on a podcast, the rest from a friend. Attribution calls them all Direct.
  late.push(insertAnswers(people("= 'Direct'"), "CASE WHEN n % 3 = 0 THEN 'friend' ELSE 'podcast' END", 'NULL', 20, "CASE WHEN n % 4 = 0 THEN 'js' ELSE 'widget' END"));
  // 40 others, mostly naming the channel that brought them; every eighth says something else in their own words.
  const otherText = `CASE n % 40 ${OTHER.map((t, k) => `WHEN ${k * 8} THEN ${q(t)}`).join(' ')} END`;
  late.push(
    insertAnswers(
      people("!= 'Direct'"),
      `CASE WHEN n % 8 = 0 THEN 'other' WHEN source = 'Google' THEN 'google' WHEN source = 'X' THEN 'x' WHEN source = 'Reddit' THEN 'reddit' WHEN source = 'YouTube' THEN 'youtube' WHEN source = 'LinkedIn' THEN 'linkedin' WHEN channel = 'AI' THEN 'ai' WHEN n % 3 = 0 THEN 'newsletter' ELSE 'friend' END`,
      `CASE WHEN n % 8 = 0 THEN ${otherText} END`,
      40,
      "'widget'",
    ),
  );
  // 9 more identified visitors closed the card without answering: skipped, so the card's response rate is not 100%.
  late.push(
    `INSERT OR IGNORE INTO survey_answers (site_id, survey, ts, id, visitor_id, session_id, subscription_id, answer, text, via) SELECT site_id, 'heard_about', started_at + 240000, 'demo_ha_' || visitor_id, visitor_id, sid, NULL, 'skipped', NULL, 'widget' FROM (${people('IS NOT NULL')}) WHERE visitor_id NOT IN (SELECT visitor_id FROM survey_answers WHERE site_id = ${q(shipkit)} AND visitor_id IS NOT NULL) ORDER BY n DESC LIMIT 9;`,
  );
  // 15 cancelled Stripe subscriptions say why, 6 of them in words, as the Customer Portal's cancellation reasons.
  const REASONS = ['too_expensive', 'missing_features', 'unused', 'too_expensive', 'switched_service', 'too_complex', 'unused', 'too_expensive', 'missing_features', 'low_quality', 'unused', 'customer_service', 'too_expensive', 'other', 'switched_service'];
  // Each comment by the reason it goes with (n is the row number in REASONS, from 1).
  const COMMENTS = [[1, 'Fine product, the price is high for a side project.'], [2, 'No team seats yet. We need three logins.'], [3, 'We only need it during launches, not every month.'], [5, 'Moved to a boilerplate my cofounder already knew.'], [6, 'The setup took longer than building it myself.'], [7, 'Paused the project for now.']];
  // The 60 days above cancel only a few; 12 more running monthly plans turn auto-renew off, a few days after a renewal.
  late.push(
    `UPDATE subscriptions SET status = 'canceled', canceled_at = MIN(${now - DAY}, renewed_at + 2 * ${DAY}), updated_at = MIN(${now - DAY}, renewed_at + 2 * ${DAY}) WHERE site_id = ${q(shipkit)} AND id IN (SELECT id FROM subscriptions WHERE site_id = ${q(shipkit)} AND provider = 'stripe' AND interval = 'month' AND canceled_at IS NULL AND ended_at IS NULL AND billing_issue_at IS NULL AND renewed_at IS NOT NULL ORDER BY id LIMIT 12);`,
  );
  const reason = `CASE n ${REASONS.map((x, k) => `WHEN ${k + 1} THEN ${q(x)}`).join(' ')} END`;
  const comment = `CASE n ${COMMENTS.map(([n, x]) => `WHEN ${n} THEN ${q(x)}`).join(' ')} END`;
  late.push(
    `INSERT OR IGNORE INTO survey_answers (site_id, survey, ts, id, visitor_id, session_id, subscription_id, answer, text, via) SELECT site_id, 'cancel_reason', canceled_at, 'stripe:' || id || ':' || canceled_at, visitor_id, NULL, id, ${reason}, ${comment}, 'stripe' FROM (SELECT sub.*, ROW_NUMBER() OVER (ORDER BY sub.canceled_at DESC, sub.id) AS n FROM subscriptions sub WHERE sub.site_id = ${q(shipkit)} AND sub.provider = 'stripe' AND sub.canceled_at IS NOT NULL) WHERE n <= 15;`,
  );
  // Each answer is also the person's trait (visitors.traits), as surveys.ts writes it.
  for (const survey of ['heard_about', 'cancel_reason']) {
    late.push(
      `UPDATE visitors SET traits = json_set(COALESCE(traits, '{}'), '$.${survey}', (SELECT sa.answer FROM survey_answers sa WHERE sa.site_id = visitors.site_id AND sa.survey = '${survey}' AND sa.visitor_id = visitors.id ORDER BY sa.ts DESC LIMIT 1)) WHERE site_id = ${q(shipkit)} AND id IN (SELECT visitor_id FROM survey_answers WHERE site_id = ${q(shipkit)} AND survey = '${survey}' AND visitor_id IS NOT NULL);`,
    );
  }
  // Habitly's App Store subscriptions that turned renewal off or ended carry Apple's category (owner item 8), as Apple's
  // notifications and RevenueCat send it (src/worker/surveys.ts storeCancelStatement): mostly renewal turned off, every
  // seventh a failed payment, one a price increase. No text and no trait.
  late.push(
    `INSERT OR IGNORE INTO survey_answers (site_id, survey, ts, id, visitor_id, session_id, subscription_id, answer, text, via) SELECT site_id, 'cancel_reason', COALESCE(canceled_at, ended_at), 'app_store:' || id || ':' || expires_at, visitor_id, NULL, id, CASE WHEN n = 2 THEN 'price_increase' WHEN n % 7 = 4 THEN 'billing_error' ELSE 'unsubscribed' END, NULL, 'app_store' FROM (SELECT sub.*, ROW_NUMBER() OVER (ORDER BY COALESCE(sub.canceled_at, sub.ended_at) DESC, sub.id) AS n FROM subscriptions sub WHERE sub.site_id = ${q(habitly)} AND sub.provider = 'app_store' AND (sub.canceled_at IS NOT NULL OR sub.ended_at IS NOT NULL));`,
  );
  // Both surveys on: the widget asks on /welcome after signup, and on the cancel page.
  late.push(`UPDATE sites SET surveys = ${q(JSON.stringify({ heard_about: { on: 1, paths: ['/welcome'] }, cancel_reason: { on: 1, paths: ['/account/cancel'] } }))} WHERE id = ${q(shipkit)};`);
}

// ---------- Round 7: click maps, scroll depth and paths (lane pages)
// ShipKit has click maps on: 400 page views each of / and /pricing and 100 of /features, desktop and mobile, with
// clicks on the main button, the nav and "Compare plans" (the dead click the recordings demo names). Page speed rows
// carry the scroll depth: /blog/seo-for-saas is read to the end, /blog/launch-checklist is left at the top (the
// recordings demo's shallow page). 80 visits walk / > /pricing > /signup, or a part of it, so Paths has a route to
// follow; 6 of them pay. Its own random sequence, so the blocks after it see the same numbers as before.
{
  out.push(`DELETE FROM page_maps WHERE site_id IN (${ids});`);
  out.push(`DELETE FROM vitals WHERE site_id IN (${ids});`);
  let s7 = 7;
  const r = () => ((s7 = (s7 * 16807) % 2147483647) - 1) / 2147483646;
  const around = (mid, spread) => Math.max(0, Math.min(100, Math.round(mid + (r() + r() + r() - 1.5) * spread)));
  // [x per mille of the width, y px, hint, label, share of page views with this click]
  const DESKTOP = {
    '/': [[500, 520, 'a.cta', 'Start free trial', 0.34], [640, 32, 'a.nav', 'Pricing', 0.22], [560, 32, 'a.nav', 'Features', 0.09], [720, 32, 'a.nav', 'Docs', 0.06], [900, 32, 'a.login', 'Log in', 0.08], [500, 1850, 'a.cta', 'Get ShipKit', 0.05], [300, 1240, 'img', '', 0.04]],
    '/pricing': [[500, 760, 'div.plan-card', 'Compare plans', 0.21], [330, 610, 'a.buy', 'Buy Starter', 0.07], [670, 610, 'a.buy', 'Buy Pro', 0.12], [500, 1420, 'summary', 'Can I get a refund?', 0.09], [560, 32, 'a.nav', 'Features', 0.05], [900, 32, 'a.login', 'Log in', 0.04]],
    '/features': [[500, 480, 'a.cta', 'Start free trial', 0.18], [640, 32, 'a.nav', 'Pricing', 0.25], [250, 1100, 'button.tab', 'Payments', 0.11], [500, 1100, 'button.tab', 'Auth', 0.08]],
  };
  const MOBILE = {
    '/': [[500, 610, 'a.cta', 'Start free trial', 0.29], [920, 28, 'button.menu', 'Menu', 0.24], [500, 2900, 'a.cta', 'Get ShipKit', 0.04]],
    '/pricing': [[500, 1320, 'div.plan-card', 'Compare plans', 0.24], [500, 980, 'a.buy', 'Buy Pro', 0.1], [500, 760, 'a.buy', 'Buy Starter', 0.05], [920, 28, 'button.menu', 'Menu', 0.12]],
    '/features': [[500, 560, 'a.cta', 'Start free trial', 0.15], [920, 28, 'button.menu', 'Menu', 0.2]],
  };
  const SCROLL = { '/': 58, '/pricing': 71, '/features': 44 };
  for (const [path, views] of [['/', 400], ['/pricing', 400], ['/features', 100]]) {
    for (let i = 0; i < views; i++) {
      const mobile = r() < 0.38;
      const spots = (mobile ? MOBILE : DESKTOP)[path];
      const clicks = [];
      for (const [x, y, hint, label, p] of spots) {
        // Rage on "Compare plans": a few views click it three times.
        const times = r() < p ? (hint === 'div.plan-card' && r() < 0.3 ? 3 : 1) : 0;
        for (let k = 0; k < times; k++) clicks.push([Math.max(0, Math.min(1000, x + Math.round((r() - 0.5) * 90))), Math.max(0, y + Math.round((r() - 0.5) * 40)), hint, label]);
      }
      insert('page_maps', {
        site_id: shipkit, path, ts: now - Math.floor(r() * 27 * DAY) - 60_000, id: Math.floor(r() * 2 ** 31), device: mobile ? 'Mobile' : 'Desktop',
        width: mobile ? 390 : 1440, height: mobile ? (path === '/' ? 3400 : 2600) : path === '/' ? 2300 : 1900, scroll: around(SCROLL[path], 50),
        clicks: clicks.length ? JSON.stringify(clicks) : null,
      });
    }
  }
  // Page speed rows with scroll depth (vitals.ts): a page load each, no visitor id.
  const SPEED = [['/', 520, 58, 1900], ['/pricing', 410, 71, 2300], ['/features', 160, 44, 2100], ['/blog/seo-for-saas', 240, 88, 2600], ['/blog/launch-checklist', 90, 12, 3100], ['/docs', 120, 63, 1500]];
  for (const [path, n, deep, lcp] of SPEED) {
    for (let i = 0; i < n; i++) {
      const mobile = r() < 0.4;
      insert('vitals', {
        site_id: shipkit, ts: now - Math.floor(r() * 27 * DAY) - 60_000, id: Math.floor(r() * 2 ** 31), path, device: mobile ? 'Mobile' : 'Desktop',
        lcp: Math.round(lcp * (0.5 + r()) * (mobile ? 1.3 : 1)), inp: r() < 0.4 ? Math.round(60 + r() * 260) : null, cls: Math.round(r() * r() * 0.3 * 10_000) / 10_000,
        ttfb: Math.round(120 + r() * 500), fcp: Math.round(lcp * 0.55 * (0.6 + r() * 0.8)), scroll: around(deep, path === '/blog/launch-checklist' ? 16 : 40),
      });
    }
  }
  // Paths: / > /pricing > /signup (> /dashboard), and the visits that leave on the way.
  const ROUTES = [
    [['/', '/pricing', '/signup', '/dashboard'], 22], [['/', '/pricing', '/signup'], 14], [['/', '/pricing'], 18], [['/', '/features', '/pricing', '/signup'], 8],
    [['/', '/pricing', '/features'], 6], [['/', '/pricing', '/pricing', '/signup'], 4], [['/pricing', '/signup'], 8],
  ];
  const GEO = [['US', 'California', 'San Francisco'], ['GB', 'England', 'London'], ['DE', 'Berlin', 'Berlin'], ['IN', 'Karnataka', 'Bengaluru'], ['CA', 'Ontario', 'Toronto']];
  let v = 0;
  let paid = 0;
  for (const [pages, count] of ROUTES) {
    for (let i = 0; i < count; i++) {
      const vid = `paths-v${++v}`;
      const sid = `paths-s${v}`;
      const start = now - Math.floor((1 + r() * 25) * DAY);
      const mobile = r() < 0.35;
      const geo = GEO[v % GEO.length];
      const signup = pages.includes('/signup');
      insert('visitors', { site_id: shipkit, id: vid, first_seen: start });
      insert('sessions', {
        site_id: shipkit, id: sid, visitor_id: vid, started_at: start, last_seen_at: start + pages.length * 70_000, duration: pages.length * 70_000, pageviews: pages.length,
        goals: signup ? 1 : 0, hostname: 'shipkit.example.com', entry_page: pages[0], exit_page: pages.at(-1), referrer: null, referrer_domain: null, source: 'Direct/None',
        channel: 'Direct', country: geo[0], region: geo[1], city: geo[2], browser: mobile ? 'Mobile Safari' : 'Chrome', os: mobile ? 'iOS' : 'Mac OS', device: mobile ? 'Mobile' : 'Desktop',
      });
      insertEvents(shipkit, sid, vid, [
        ...pages.map((path, k) => ({ ts: start + k * 70_000, type: 'pageview', path })),
        ...(signup ? [{ ts: start + pages.indexOf('/signup') * 70_000 + 30_000, type: 'goal', name: 'signup', path: '/signup' }] : []),
      ]);
      if (pages[3] === '/dashboard' && i % 4 === 0 && paid < 6) {
        paid++;
        insert('payments', { id: `pay_demo_paths_${paid}`, site_id: shipkit, provider: 'dodo', ts: Math.min(now - 60_000, start + 3 * DAY), amount: 9900, kind: 'payment', currency: 'USD', customer_id: `cus_paths_${paid}`, visitor_id: vid, session_id: sid, matched_by: 'metadata' });
      }
    }
  }
  late.push(`UPDATE sites SET maps_on = 1 WHERE id = ${q(shipkit)};`);
}

// ---------- Round 7: errors, recording filters and summaries (lane errors)
// ShipKit catches JavaScript errors (src/worker/errors.ts). Four issues: a TypeError on /checkout first seen 6 hours ago
// that hit 4 people, 2 of them paying customers, and one recorded visit (pro/scripts/seed-replays.mjs records it, so
// Watch opens at the error); "ResizeObserver loop..." on every page, ignored; "Script error." from a script on another
// domain; and a failed module load, resolved 3 days ago and back since yesterday. A new_error rule on /checkout sent
// one alert for the TypeError; a rule on every page sent it too, and "Resolved error is back" for the module load. `fp` is fingerprint(message, source, stack); test/errors.test.ts checks each one.
{
  out.push(`DELETE FROM errors WHERE site_id IN (${ids});`, `DELETE FROM error_issues WHERE site_id IN (${ids});`, `DELETE FROM error_first WHERE site_id IN (${ids});`);
  out.push(`DELETE FROM alert_events WHERE id LIKE 'evt_demo_err%';`);
  const site = shipkit;
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const H = 'https://shipkit.example.com';
  const BUNDLE = `${H}/assets/index-B3kZ9a1x.js`;
  const ERRORS = {
    price: {
      fp: '9c48328265cd',
      message: "TypeError: Cannot read properties of undefined (reading 'priceId')",
      source: `${BUNDLE}:120`,
      // A literal \n here, turned into a line break after the flush: the seed file keeps one statement per line.
      stack: `${BUNDLE}:120:14 handleCheckout\\n${BUNDLE}:88:3 HTMLButtonElement.onclick`,
    },
    resize: { fp: '14fe38236d8f', message: 'ResizeObserver loop completed with undelivered notifications', source: null, stack: null },
    script: { fp: 'b7d19db721b1', message: 'Script error.', source: null, stack: null },
    chunk: {
      fp: '11c9286a34fa',
      message: 'TypeError: Failed to fetch dynamically imported module: https://shipkit.example.com/assets/Dashboard-4f2a9c1e.js',
      source: `${BUNDLE}:12`,
      stack: `${BUNDLE}:12:9 loadRoute`,
    },
  };
  let n = 0;
  const err = (key, sid, vid, ts, path, device = 'Desktop', browser = 'Chrome', times = 1) => {
    const e = ERRORS[key];
    insert('errors', {
      site_id: site, ts, id: 900_000 + ++n, fp: e.fp, session_id: sid, visitor_id: vid, path, message: e.message, source: e.source,
      stack: e.stack, n: times, device, browser,
    });
  };
  // The people of the checkout error. Kim and Sam pay (Sam on a second device that shares his user id); Joe and Ivy do
  // not. Ivy's visit is recorded.
  const visit = (vid, sid, start, o) => {
    insert('sessions', {
      site_id: site, id: sid, visitor_id: vid, started_at: start, last_seen_at: start + o.minutes * MIN, duration: o.minutes * MIN, pageviews: o.pages.length,
      goals: 0, hostname: 'shipkit.example.com', entry_page: o.pages[0], exit_page: o.pages.at(-1), referrer: null, referrer_domain: null,
      source: o.source ?? 'Google', channel: o.channel ?? 'Organic Search', country: o.geo[0], region: o.geo[1], city: o.geo[2],
      browser: o.browser ?? 'Chrome', os: o.os ?? 'Mac OS', device: o.device ?? 'Desktop',
    });
    insertEvents(site, sid, vid, o.pages.map((path, i) => ({ ts: start + i * 40_000, type: 'pageview', path })));
  };
  const people = [
    { vid: 'err-kim', name: 'Kim Novak', user: 'usr_kim', mrr: 4900, geo: ['US', 'New York', 'New York'] },
    { vid: 'err-sam', name: 'Sam Patel', user: 'usr_sam', mrr: 1900, geo: ['GB', 'England', 'London'] },
    { vid: 'err-joe', name: null, user: null, mrr: 0, geo: ['CA', 'Ontario', 'Toronto'] },
    { vid: 'err-ivy', name: null, user: null, mrr: 0, geo: ['DE', 'Berlin', 'Berlin'] },
  ];
  people.forEach((p, i) => {
    // A customer was first seen on the visit they paid on, 30 days ago; the others on the visit with the error. So the
    // person page's "found you" date is a visit the timeline shows.
    const start = now - (6 - i) * HOUR;
    const bought = now - 30 * DAY - 12 * MIN;
    insert('visitors', {
      site_id: site, id: p.vid, first_seen: p.mrr ? bought : start, user_id: p.user, name: p.name,
      email: p.name ? `${p.name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com` : null,
    });
    if (p.mrr) visit(p.vid, `${p.vid}-s0`, bought, { minutes: 12, pages: ['/', '/pricing', '/checkout'], geo: p.geo });
    const mobile = i === 2;
    visit(p.vid, `${p.vid}-s1`, start, {
      minutes: 3, pages: ['/pricing', '/checkout'], geo: p.geo, ...(mobile ? { device: 'Mobile', os: 'iOS', browser: 'Mobile Safari' } : {}),
    });
    // The error on /checkout, 50 s into the visit; Kim hit it twice.
    err('price', `${p.vid}-s1`, p.vid, start + 50_000, '/checkout', mobile ? 'Mobile' : 'Desktop', mobile ? 'Mobile Safari' : 'Chrome', i === 0 ? 2 : 1);
    if (p.mrr) {
      const paid = now - 30 * DAY;
      insert('payments', {
        id: `pay_demo_err_${i}`, site_id: site, provider: 'stripe', ts: paid, amount: p.mrr, kind: 'payment', currency: 'USD', visitor_id: p.vid, session_id: `${p.vid}-s0`,
        customer_id: `cus_demo_err_${i}`, email: `${p.name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`, name: p.name, product: p.mrr === 4900 ? 'shipkit_pro_monthly' : 'shipkit_starter_monthly',
      });
      insertSub({
        id: `sub_demo_err_${i}`, provider: 'stripe', customer_id: `cus_demo_err_${i}`, visitor_id: p.vid, status: 'active', currency: 'USD', amount: p.mrr,
        interval: 'month', interval_count: 1, mrr: p.mrr, first_mrr: p.mrr, paid_at: paid, renewed_at: now - 2 * DAY, expires_at: now + 28 * DAY,
        product: p.mrr === 4900 ? 'shipkit_pro_monthly' : 'shipkit_starter_monthly', site_id: site,
      });
    }
  });
  // Ivy's visit is recorded: the index row with a digest, and the page activity with the error (pro/scripts/seed-replays.mjs
  // rebuilds both around its recording and moves the error to the moment the video shows it).
  {
    const start = now - 3 * HOUR;
    insert('replays', {
      site_id: site, session_id: 'err-ivy-s1', visitor_id: 'err-ivy', started_at: start, entry_page: '/pricing',
      digest: JSON.stringify({ s: start, v: [1440, 900], p: [{ u: '/pricing', a: 0, g: 0, ms: 40_000, sd: 64 }, { u: '/checkout', a: 40_000, g: 0, ms: 140_000, sd: 30, f: ['email'], fs: 1 }], x: '/checkout' }),
    });
    insertEvents(site, 'err-ivy-s1', 'err-ivy', [
      { ts: start + 170_000, type: 'activity', path: '/checkout', props: { s: start + 40_000, c: [{ t: 9000, l: 'Pay $49', k: 'submit' }], e: [{ t: 10_000, m: ERRORS.price.message, s: ERRORS.price.source }] } },
    ]);
  }
  // Sam's second device: the same person, counted once.
  insert('visitors', { site_id: site, id: 'err-sam-phone', first_seen: now - 10 * DAY, user_id: 'usr_sam', name: 'Sam Patel', email: 'sam.patel@example.com' });
  // The other issues hit visitors without a name, each on a visit of its own that was not recorded.
  const GEOS = [['US', 'California', 'San Francisco'], ['FR', 'Île-de-France', 'Paris'], ['IN', 'Karnataka', 'Bengaluru'], ['BR', 'São Paulo', 'São Paulo']];
  let anon = 0;
  const anonErr = (key, ago, path) => {
    const vid = `err-anon-${++anon}`;
    const start = now - ago - 20_000;
    insert('visitors', { site_id: site, id: vid, first_seen: start });
    visit(vid, `${vid}-s1`, start, { minutes: 2, pages: [path], geo: GEOS[anon % GEOS.length], source: 'Direct/None', channel: 'Direct' });
    err(key, `${vid}-s1`, vid, start + 20_000, path);
  };
  // ResizeObserver: on every page for weeks, from browsers' own layout code. The owner ignored it.
  for (let d = 0; d < 12; d++) anonErr('resize', (d + 1) * 31 * HOUR, d % 2 ? '/' : '/blog/launch-checklist');
  // Script error.: a widget from another domain, a few times a day.
  for (let d = 0; d < 6; d++) anonErr('script', (d * 31 + 5) * HOUR, '/pricing');
  // The failed module load: first seen 12 days ago, resolved 3 days ago, back since yesterday.
  for (const ago of [12 * DAY, 11 * DAY, 9 * DAY, 20 * HOUR, 7 * HOUR]) anonErr('chunk', ago, '/dashboard');
  insert('error_issues', { site_id: site, fp: ERRORS.resize.fp, status: 'ignored', changed_at: now - 15 * DAY });
  insert('error_issues', { site_id: site, fp: ERRORS.chunk.fp, status: 'resolved', changed_at: now - 3 * DAY });
  // The new_error rule on /checkout, its dedupe state and the alert it sent for the TypeError (the alert inbox, migration 0069).
  const sent = now - 5 * HOUR - 20 * MIN;
  insert('alert_rules', {
    id: 'ar_demo_errors', site_id: site, name: 'A new error on /checkout', metric: 'new_error', path: '/checkout', comparison: 'rises_above', threshold: 0,
    win: '24h', min_volume: 1, webhook_url: null, secret: null, channels: 1, push: 1, enabled: 1, crossed: JSON.stringify([ERRORS.price.fp]),
    deliveries: JSON.stringify([{ id: 'dlv_demo_err', at: sent, kind: 'alert', to: 'push', ok: true, code: 200, attempts: 1, path: '/checkout', detail: '1 of 1 phone' }]),
    created_at: now - 20 * DAY, updated_at: now - 20 * DAY, check_every: '1h', actor: null, change_kind: null,
  });
  insert('alert_events', {
    ts: sent, id: 'evt_demo_err1', kind: 'threshold', site_id: site, title: 'New error on ShipKit /checkout',
    text: [ERRORS.price.message, `First seen ${new Date(now - 6 * HOUR).toISOString().slice(0, 16).replace('T', ' ')} UTC on /checkout. 1 person so far.`, 'Rule: A new error on /checkout.', '', `An agent reads it with get_recordings, view error, issue ${ERRORS.price.fp}.`].join('\\n'),
    data: JSON.stringify({ type: 'alert.crossed', delivery_id: 'dlv_demo_err', rule_id: 'ar_demo_errors', rule_name: 'A new error on /checkout', metric: 'new_error', path: '/checkout', window: '24h', current: 1, previous: 0, change_pct: null }),
  });
  // A second rule watches every page. It sent the TypeError too, and "Resolved error is back" for the module load when
  // it came back 20 hours ago (owner item 12): the text pro/worker/alert-rules.ts alertMessage writes, without the
  // link, since the seed does not know the dashboard's address. crossed keys a return by its resolve time.
  const resolvedAt = now - 3 * DAY, backAt = now - 20 * HOUR, backSent = backAt + 20 * MIN;
  const day = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
  insert('alert_rules', {
    id: 'ar_demo_errors_all', site_id: site, name: 'A new JavaScript error', metric: 'new_error', path: null, comparison: 'rises_above', threshold: 0,
    win: '24h', min_volume: 1, webhook_url: null, secret: null, channels: 1, push: 1, enabled: 1, crossed: JSON.stringify([ERRORS.price.fp, `${ERRORS.chunk.fp}:back:${resolvedAt}`]),
    deliveries: JSON.stringify([
      { id: 'dlv_demo_err_back', at: backSent, kind: 'alert', to: 'push', ok: true, code: 200, attempts: 1, path: '/dashboard', detail: '1 of 1 phone' },
      { id: 'dlv_demo_err_all', at: sent, kind: 'alert', to: 'push', ok: true, code: 200, attempts: 1, path: '/checkout', detail: '1 of 1 phone' },
    ]),
    created_at: now - 10 * DAY, updated_at: now - 10 * DAY, check_every: '1h', actor: null, change_kind: null,
  });
  insert('alert_events', {
    ts: backSent, id: 'evt_demo_err2', kind: 'threshold', site_id: site, title: 'Resolved error is back on ShipKit /dashboard',
    text: [ERRORS.chunk.message, `You resolved it ${day(resolvedAt)} UTC, and it came back ${day(backAt)} UTC on /dashboard. 1 person since then. No paying customer yet.`, 'Rule: A new JavaScript error.', '', `An agent reads it with get_recordings, view error, issue ${ERRORS.chunk.fp}.`].join('\\n'),
    data: JSON.stringify({
      type: 'alert.crossed', delivery_id: 'dlv_demo_err_back', rule_id: 'ar_demo_errors_all', rule_name: 'A new JavaScript error', metric: 'new_error', path: '/dashboard', window: '24h',
      current: 1, previous: 0, change_pct: null, from: new Date(backAt).toISOString(), to: new Date(Math.ceil(backSent / HOUR) * HOUR).toISOString(), reason: ERRORS.chunk.message,
      issue: ERRORS.chunk.fp, issue_url: null, customers: 0, mrr: 0, regressed: true, resolved_at: new Date(resolvedAt).toISOString(), first_seen: new Date(now - 12 * DAY).toISOString(), notes: [],
    }),
  });
  late.push(`UPDATE sites SET errors_on = 1 WHERE id = ${q(site)};`);
  late.push(`UPDATE errors SET stack = replace(stack, '\\n', char(10)) WHERE site_id = ${q(site)} AND stack LIKE '%\\n%';`);
  // Each issue's first sighting, as the ping writes it (migration 0098): the time of its oldest row.
  late.push(`INSERT OR IGNORE INTO error_first (site_id, fp, first_seen) SELECT site_id, fp, MIN(ts) FROM errors WHERE site_id = ${q(site)} GROUP BY fp;`);
  late.push(`UPDATE alert_events SET text = replace(text, '\\n', char(10)) WHERE id IN ('evt_demo_err1', 'evt_demo_err2');`);
}

// ---------- The agent loop: growth plans, Decide questions, handed items, agent mail drafts (FounderData Pro's Plan, Needs you)
// ShipKit and Habitly each get a growth plan written the way pro/worker/plan.ts writes it, an agent API key that called
// 25 minutes ago, and, for ShipKit, mail from three buyers with the agent's flag and draft on each (pro/worker/today/,
// pro/worker/mail/). Indie Notes has no plan, only an item the owner handed over. Times are relative to `now`, so the
// plan stays fresh on every run. No rand() here: every row above stays the same. The core migrations create these
// tables (0077 plan, 0081 questions, 0084 today, 0070 and 0103 mail, 0104 handoffs), so core can seed them.
{
  const HOUR = 3_600_000;
  const MIN = 60_000;
  const AGENT = 'growth-agent';
  const iso = (t) => new Date(t).toISOString();
  const usd = (minor) => `$${Math.round(minor / 100).toLocaleString('en-US')}`;
  const shortDay = (t) => new Date(t).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  /** A fixed id from a label, so the rows are the same on every run and the next run can replace them. */
  const hash = (label) => createHash('sha256').update(`founderdata-demo:${label}`).digest('hex');
  const fid = (label) => {
    const h = hash(label);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  };
  // The loader runs one statement per line (test/round-trips.test.ts), so a newline in a text value goes in as the two
  // characters \n and the UPDATEs at the end of this block turn it back into a line break.
  const nl = (v) => (typeof v === 'string' ? v.replace(/\n/g, '\\n') : v);
  /** The 8 letters and digits randomId(8) gives a plan task, session or check-in. */
  const rid = (label) => hash(label).slice(0, 8);
  /** A handed item's task id: "rq-" and 16 hex characters of the SHA-256 of its key (pro/worker/handoff.ts requestId). */
  const requestId = (key) => `rq-${createHash('sha256').update(key).digest('hex').slice(0, 16)}`;
  const HOST = 'https://founderdata.example.com';

  // ----- the agent's API key: the plan agent, last call 25 minutes ago, last write at its last session
  {
    const hourNow = Math.floor(now / HOUR);
    const hours = JSON.stringify(Array.from({ length: 24 }, (_, slot) => {
      const h = hourNow - ((((hourNow - slot) % 24) + 24) % 24);
      return [h, (hourNow - h) % 5 === 0 ? 7 : 2];
    }));
    const secret = `fdk_demo_${hash(`key:${now}`).slice(0, 24)}`;
    insert('api_keys', {
      hash: createHash('sha256').update(secret).digest('hex'), id: 'demo_growth', name: AGENT,
      hint: secret.slice(-4), scopes: JSON.stringify(['read', 'read:revenue', 'notes:write', 'research:write', 'mail:read', 'mail:write']),
      sites: JSON.stringify(['demo0001', 'demo0002', 'demo0004', 'demo0005']), created_at: now - 38 * DAY, expires_at: null, last_used_at: now - 25 * MIN, last_write_at: now - 6 * HOUR, hours,
    });
  }

  // ----- goals: the numbers FounderData measures now, so a goal's start and line agree with the data
  // Monthly recurring revenue as a plan goal reads it now, in cents, rounded: the subscriptions that have not ended or lapsed,
  // a cancelled one until its period ends included (pro/worker/subscription-metrics.ts mrrForSite). That is $1,048 for
  // ShipKit, which is past its first goal, and about $1,010 for Habitly.
  const MRR_NOW = { demo0001: 104_800, demo0002: 100_000 };
  // ----- verdicts: the rule of src/worker/notes.ts (judge), run over the visits and payments seeded above, so a closed
  // window's cached result (plan_tasks.result_cache, which the Worker writes when it first judges the task) agrees with
  // what GET /api/v1/notes/<id>/impact answers. A note aimed at a page counts only the visits that entered on it.
  const shipVisits = tally.sessions.filter((x) => x.site_id === 'demo0001');
  const shipVisitById = new Map(shipVisits.map((x) => [x.id, x]));
  const countOf = (n) => n.toLocaleString('en-US');
  const moneyOf = (minor) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(minor / 100);
  const sideCounts = (from, to, page) => {
    const sess = shipVisits.filter((x) => x.started_at >= from && x.started_at < to && (!page || x.entry_page === page));
    const pays = tally.payments.filter((p) => p.ts >= from && p.ts < to && p.provider !== 'app_store_sandbox' && (!page || shipVisitById.get(p.session_id)?.entry_page === page));
    const buyers = new Set(pays.filter((p) => (p.kind ?? 'payment') === 'payment' && (p.renewal ?? 0) === 0).map((p) => p.visitor_id ?? p.customer_id ?? p.id));
    return { visitors: new Set(sess.map((x) => x.visitor_id)).size, customers: buyers.size, revenue: pays.reduce((a, p) => a + (p.currency === 'USD' ? p.amount : (p.amount_conv ?? 0)), 0) };
  };
  const beyondNoise = (a, b) => Math.abs(a - b) >= 2 * Math.sqrt(a + b);
  const rate4 = (x) => Math.round(x * 10_000) / 10_000;
  /** notes.ts judge(): `money` false is a key without revenue (the public reading), which judges visitors. */
  const judgeSides = (b, a, money) => {
    if (b.visitors < 100 || a.visitors < 100) return { verdict: 'inconclusive', metric: null, reason: `${countOf(b.visitors)} visitors before and ${countOf(a.visitors)} after, but each side needs 100 for a verdict.` };
    let metric = 'visitors';
    let [before, after] = [b.visitors, a.visitors];
    let show = countOf;
    if (money) {
      if (b.customers + a.customers < 10) {
        return { verdict: 'inconclusive', metric: null, reason: `${countOf(b.customers)} new customers before and ${countOf(a.customers)} after, but both sides together need 10 for a verdict.` };
      }
      metric = 'revenue_per_visitor';
      [before, after] = [b.revenue / b.visitors, a.revenue / a.visitors];
      show = moneyOf;
    }
    const label = { revenue_per_visitor: 'Revenue per visitor', visitors: 'Visitors' }[metric];
    const rel = before ? rate4((after - before) / before) : after > 0 ? Infinity : 0;
    const span = `from ${show(before)} to ${show(after)}`;
    const on = metric === 'visitors' ? '' : `, on ${countOf(b.visitors)} visitors before and ${countOf(a.visitors)} after`;
    const pct = `${Math.round(Math.abs(rel) * 100)}%`;
    if (rel >= 0.1 || rel <= -0.1) {
      const moved = rel > 0 ? `rose ${pct}, ` : `fell ${pct}, `;
      if (metric === 'visitors' && !beyondNoise(a.visitors, b.visitors)) return { verdict: 'inconclusive', metric, reason: `${label} ${moved}${span}${on}. That is within normal ups and downs for numbers this small.` };
      return { verdict: rel > 0 ? 'better' : 'worse', metric, reason: `${label} ${moved}${span}${on}.` };
    }
    return { verdict: 'inconclusive', metric, reason: `${label} moved ${pct}, ${span}, less than the 10% a verdict needs.` };
  };
  /** One closed window of a ShipKit note: the numbers, both readings and what the task's cache holds (plan-store.ts judgeNote). */
  const readWindow = (n, win, titleOfNote) => {
    const page = typeof n.target === 'string' && n.target.startsWith('/') ? n.target : null;
    const b = sideCounts(n.ts - win * DAY, n.ts, page);
    const a = sideCounts(n.ts, n.ts + win * DAY, page);
    const full = judgeSides(b, a, true);
    const pub = judgeSides(b, a, false);
    const rpv = (x) => Math.round(x.visitors ? x.revenue / x.visitors : 0);
    const proof = (v) =>
      v.metric === 'revenue_per_visitor' ? { before: rpv(b), after: rpv(a), unit: 'money' } : v.metric === 'visitors' ? { before: b.visitors, after: a.visitors, unit: 'count' } : { before: null, after: null, unit: null };
    const overlaps = tally.notes
      .filter((x) => x.id !== n.id && x.ts >= n.ts - win * DAY && x.ts < n.ts + win * DAY && (!page || !String(x.target ?? '').startsWith('/') || String(x.target).replace(/[?#].*$/, '') === page))
      .sort((x, y) => x.ts - y.ts)
      .map((x) => ({ id: x.id, task_id: titleOfNote(x.id).task_id, title: titleOfNote(x.id).title ?? x.text, at: new Date(x.ts).toISOString(), side: x.ts < n.ts ? 'before' : 'after' }));
    const judged = (v) => {
      const pr = proof(v);
      return {
        verdict: v.verdict, metric: v.metric, reason: v.reason, change_pct: pr.before ? rate4((pr.after - pr.before) / pr.before) : null, ...pr,
        started: day(n.ts), window_days: win, overlaps, before_n: null, after_n: null, n_label: null,
      };
    };
    return { before: b, after: a, full: judged(full), public: judged(pub) };
  };

  const noteById = (id) => tally.notes.find((x) => x.id === id);
  const noOverlapInfo = () => ({ task_id: null, title: null });
  const priceRead = readWindow(noteById('note_demo_3'), 14, noOverlapInfo);
  const videoRead = readWindow(noteById('note_demo_video'), 7, noOverlapInfo);
  const paddleRead = readWindow(noteById('note_demo_11'), 7, noOverlapInfo);
  // The demo promises one change that helped and one that did not. If the generated visits ever stop saying that, say so here
  // instead of seeding a plan whose results contradict its text.
  if (priceRead.full.verdict !== 'better' || videoRead.full.verdict !== 'worse') {
    throw new Error(`The demo's visits no longer give the price change "better" and the home page video "worse": ${priceRead.full.reason} ${videoRead.full.reason}`);
  }
  const rpvSpan = (r) => `from ${moneyOf(r.full.before)} to ${moneyOf(r.full.after)}`;

  const clicks28 = (endDay) => {
    const rows = seoParts.gsc_daily.filter((r) => r[0] <= endDay).slice(-28);
    return rows.reduce((a, r) => a + r[1], 0);
  };
  const lastClickDay = seoParts.gsc_daily.at(-1)[0];
  const clicksThen = clicks28(day(Date.parse(`${lastClickDay}T00:00:00Z`) - 30 * DAY));
  const clicksNow = clicks28(lastClickDay);
  // The end of the quarter after next month: Mar 31 when the seed runs in December.
  const dueDay = (() => {
    const d = new Date(now + 60 * DAY);
    return day(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3 + 3, 0));
  })();
  const goalMath = (g, current, at) => {
    // Progress and pace as plan-store.ts goalOut computes them: a straight line from start to due, a 10% band around it.
    const span = g.target - g.baseline;
    const progress = span === 0 ? null : Math.min(1, Math.max(0, (current - g.baseline) / span));
    const t0 = Date.parse(`${g.start}T00:00:00Z`);
    const t1 = Date.parse(`${g.due}T00:00:00Z`);
    const share = Math.min(1, Math.max(0, (Date.parse(`${day(at)}T00:00:00Z`) - t0) / (t1 - t0)));
    const exact = g.baseline + span * share;
    const expected = Math.abs(span) < 1 ? Math.round(exact * 1000) / 1000 : Math.round(exact);
    const off = (current - expected) / span;
    return { progress: progress === null ? null : Math.round(progress * 10_000) / 10_000, pace: off > 0.1 ? 'ahead' : off < -0.1 ? 'behind' : 'on_track', expected };
  };
  const reviewGoals = (goals, currents, at) =>
    goals.map((g) => {
      const current = currents[g.id];
      const { progress, pace } = goalMath(g, current, at);
      return { id: g.id, text: g.text, metric: g.metric, baseline: g.baseline, current, target: g.target, progress, pace, status: g.status };
    });

  const PLAN_AGE = 37 * DAY + 7 * HOUR;
  const shipCreated = now - PLAN_AGE;
  const shipMrr = MRR_NOW.demo0001;
  // The goals as the plan's earlier versions and check-ins held them. shipGoalsNow adds the day the first one was reached and an
  // AI answers goal (below).
  const shipGoals = [
    {
      id: 'g1', text: `Reach ${usd(100_000)} a month by ${shortDay(Date.parse(`${dueDay}T00:00:00Z`))}`, metric: 'mrr', target: 100_000,
      baseline: Math.round((shipMrr * 0.6) / 1000) * 1000, start: day(shipCreated), due: dueDay, status: 'active',
    },
    {
      id: 'g2', text: `Reach ${(Math.round((clicksNow * 1.5) / 100) * 100).toLocaleString('en-US')} Google clicks a month`, metric: 'google_clicks_28d', target: Math.round((clicksNow * 1.5) / 100) * 100,
      baseline: clicksThen, start: day(now - 29 * DAY), due: dueDay, status: 'active',
    },
  ];
  // The session that found the first goal reached stamps its day, in the plan row it writes anyway (log_session): the one
  // 2 days and 6 hours ago, the same one that took the home page video out.
  const reachedDay = day(now - 2 * DAY - 6 * HOUR);
  // The AI answers goal. Plan goals measure no AI metric (docs/API.md "Plan (Pro)": mrr, revenue_30d, customers_30d, visitors_30d,
  // google_clicks_28d, app_downloads_30d, trials_30d, trial_to_paid_30d, visitor_to_customer_30d), so it is a goal with no
  // metric: the plan shows the agent's own count from the newest closed task on it, marked as the agent's, with no pace.
  const aiAnswers = seoParts.meta.aiPanel.prompts.filter((r) => r.mentioned !== null);
  const aiMeasured = aiAnswers.length;
  const aiNamed = aiAnswers.filter((r) => r.mentioned).length;
  const aiDay = seoParts.meta.aiPanel.date;
  const shipGoalsNow = [
    { ...shipGoals[0], reached_on: reachedDay },
    shipGoals[1],
    { id: 'g3', text: 'Get ShipKit named in 6 of 10 AI answers', metric: null, target: null, baseline: null, start: day(now - 7 * DAY), due: dueDay, status: 'active' },
  ];
  const habitMrr = MRR_NOW.demo0002;
  // App Store downloads as the goal reads them (pro/worker/plan-store.ts readMetricsMany): 'download' rows over the 30 days that
  // end on the newest report day.
  const downloadsOver = (end, days) => {
    const to = Date.parse(`${end}T00:00:00Z`);
    return tally.downloads.filter((r) => Date.parse(`${r.date}T00:00:00Z`) > to - days * DAY && Date.parse(`${r.date}T00:00:00Z`) <= to).reduce((a, r) => a + r.units, 0);
  };
  const lastReport = tally.downloads.reduce((a, r) => (r.date > a ? r.date : a), '');
  const downloadsNow = downloadsOver(lastReport, 30);
  const downloadsThen = downloadsOver(day(Date.parse(`${lastReport}T00:00:00Z`) - 30 * DAY), 30);
  const downloadsTarget = Math.ceil((downloadsNow * 1.3) / 100) * 100;
  const habitGoals = [
    {
      id: 'g1', text: `Reach ${usd(150_000)} a month by ${shortDay(Date.parse(`${dueDay}T00:00:00Z`))}`, metric: 'mrr', target: 150_000,
      baseline: Math.round((habitMrr * 0.85) / 1000) * 1000, start: day(now - 30 * DAY), due: dueDay, status: 'active',
    },
    { id: 'g2', text: 'Turn 6 in 10 trials into paying users', metric: 'trial_to_paid_30d', target: 0.6, baseline: 0.45, start: day(now - 30 * DAY), due: dueDay, status: 'active' },
    {
      id: 'g3', text: `Reach ${downloadsTarget.toLocaleString('en-US')} App Store downloads a month`, metric: 'app_downloads_30d', target: downloadsTarget,
      baseline: downloadsThen, start: day(now - 30 * DAY), due: dueDay, status: 'active',
    },
  ];

  // ----- ShipKit's plan
  const RULES_SHIP = {
    alone: [
      'Rewrite and add guides and docs pages, sent as pull requests',
      'Change titles, descriptions and copy on the home and pricing pages, sent as pull requests',
      'Fix broken links and typos',
    ],
    ask: ['Prices and plans', 'Ad spend', 'Emails to customers'],
    never: ['Merge or deploy anything', 'Buy links, reviews or followers'],
  };
  const REACH_SHIP = { can: ['The website repository on GitHub, through pull requests', 'FounderData'], cannot: ['Stripe', 'Dodo Payments', 'The email tool'] };
  const priceDay = shortDay(noteAt(17, 11));
  const bodyShip = (when, final = true) => `## Where we stand

ShipKit gets about ${clicksNow.toLocaleString('en-US')} Google clicks a month. Three guides lost a third of their impressions over the last five weeks: the SaaS landing page checklist, the Stripe vs Paddle comparison and the Next.js boilerplate guide. ${
    final
      ? `The Pro plan went from $79 to $99 on ${priceDay}, and revenue per visitor rose ${rpvSpan(priceRead)} over 14 days, so the price stays. A product video on the home page cut it ${rpvSpan(videoRead)} over 7 days, so it was taken out on ${VIDEO_OUT_DAY} and the three screenshots are back.`
      : 'The Pro plan costs $79 a month.'
  }

## What we do first

1. Rewrite the three guides that lose Google clicks, starting with the landing page checklist.
2. Add a comparison table to the LaunchFast page, which ranks around position 6.
3. Change one pricing page element at a time and wait for each result before the next.

## What we leave alone

- The free trial length.
- Social posts. You write those.

## How we know it works

Each change gets a chart note, and its result shows on this page when its window closes. Last updated ${when}.`;
  // The check-in 9 days ago saw both windows open. The plan was last rewritten when the results were in, 2 days ago.
  const reviewAt = now - 9 * DAY - 6 * HOUR;
  const planNow = now - 2 * DAY - 6 * HOUR + 30 * MIN;
  const bodyNow = bodyShip(shortDay(planNow));
  const shipSession = (n) => now - n;
  const shipVersions = [
    {
      version: 1, created_at: shipCreated, title: 'Grow ShipKit to $1,000 a month', reason: null,
      summary: 'Win more Google visitors with guides that hold their rank. Prices and ad spend need your yes first.',
      body: `## Where we stand\n\nShipKit sells mostly to founders who find it through Google and the guides. Revenue per visitor is the number to move.\n\n## What we do first\n\n1. Fix the guides that lose Google clicks.\n\n## What we leave alone\n\n- The free trial length.`,
      goals: [shipGoals[0]],
    },
    {
      version: 2, created_at: now - 29 * DAY - 6 * HOUR, title: 'Grow ShipKit to $1,000 a month', reason: 'Added a Google clicks goal after Search Console data came in.',
      summary: 'Win more Google visitors with guides that hold their rank, then turn more of them into customers on the pricing page. Prices and ad spend need your yes first.',
      body: bodyShip(shortDay(now - 29 * DAY - 6 * HOUR), false).replace(/\n\n## How we know it works[\s\S]*$/, ''),
      goals: shipGoals,
    },
  ];
  const shipPlan = {
    site_id: 'demo0001', created_at: shipCreated, updated_at: planNow, version: 3, version_at: planNow,
    reason: 'Kept the new price, took the home page video out after their results, and added a goal for AI answers.',
    title: 'Grow ShipKit to $1,000 a month',
    summary: 'Win more Google visitors with guides that hold their rank, then turn more of them into customers on the pricing page. Prices and ad spend need your yes first.',
    body: nl(bodyNow), rules: JSON.stringify(RULES_SHIP), reach: JSON.stringify(REACH_SHIP),
    share: JSON.stringify({ hours_per_week: 3, money_per_month: 5_000 }), goals: JSON.stringify(shipGoalsNow), cadence_hours: 24,
    last_session_at: shipSession(6 * HOUR), away_alerted_at: null, last_failure: null, actor: AGENT, questions_pushed_at: shipSession(6 * HOUR),
  };

  /** A plan_tasks row with the Worker's defaults (migration 0077, 0081, 0104). */
  const taskRow = (siteId, t) => {
    const made = t.created_at;
    const done = t.done_at ?? null;
    return {
      site_id: siteId, id: t.id, created_at: made, updated_at: t.updated_at ?? done ?? made, title: t.title, detail: nl(t.detail ?? null), why: t.why ?? null,
      owner: t.owner ?? 'agent', status: t.status ?? 'todo', goal_id: t.goal_id ?? null, note_id: t.note_id ?? null, outcome: t.outcome ?? null, due: t.due ?? null,
      position: t.position ?? 0, done_at: done, done_by: t.done_by ?? null, actor: t.actor ?? (t.owner === 'human' ? null : AGENT), result_cache: t.result_cache ? JSON.stringify(t.result_cache) : null, tick_undo: null,
      kind: t.kind ?? 'task', expect: json(t.expect), allowed_by: json(t.allowed_by), claimed_by: t.claimed_by ?? null, claimed_at: t.claimed_at ?? null, action: json(t.action),
      question: json(t.question), answer: json(t.answer), request: json(t.request),
    };
  };
  const ruleBy = (rule) => ({ kind: 'rule', rule });
  const approvalId = rid('ship:task:price-approval');
  const priceApprovalAt = noteAt(18, 9);
  const shipTasks = [
    // Waiting on the owner
    { id: rid('ship:task:demo-video'), owner: 'human', title: 'Record a 60-second demo for the pricing page', created_at: now - 12 * DAY, goal_id: 'g1', position: 0,
      why: 'I cannot film you. Visitors read the pricing page and leave without seeing the product, and a short demo shows it without a call.' },
    // Doing
    { id: requestId('seo_decay:demo0001'), title: 'Refresh the SaaS landing page checklist', status: 'doing', created_at: now - 3 * DAY, updated_at: now - 6 * HOUR, goal_id: 'g2', position: 0,
      detail: `Its Google impressions fell by a third and its average position slid from 5 to 9 over the last five weeks.\n\nScreen: ${HOST}/site/demo0001/seo/pages\n\nHalf rewritten. The 2026 examples are in. Next: the checklist table and a new intro.`,
      claimed_by: AGENT, claimed_at: now - 6 * HOUR, actor: AGENT, request: { key: 'seo_decay:demo0001', href: '/site/demo0001/seo/pages', by: 'owner' },
      expect: { text: '+15% search clicks', metric: 'search_clicks', change_pct: 15 } },
    { id: rid('ship:task:launchfast-table'), title: 'Add a comparison table to the LaunchFast page', status: 'doing', created_at: now - 2 * DAY, updated_at: now - 2 * DAY - 6 * HOUR, goal_id: 'g2', position: 1,
      why: 'The page ranks around position 6 for "launchfast alternative". Searchers want the comparison in one table.',
      claimed_by: AGENT, claimed_at: now - 2 * DAY - 6 * HOUR, expect: { text: '+10% search clicks', metric: 'search_clicks', change_pct: 10 } },
    // To do
    { id: rid('ship:task:nextjs-guide'), title: 'Refresh the Next.js SaaS boilerplate guide', created_at: now - 12 * DAY, goal_id: 'g2', position: 0,
      why: 'It lost a third of its impressions over the last five weeks and slid from position 6 to 10.', expect: { text: '+10% search clicks', metric: 'search_clicks', change_pct: 10 } },
    { id: rid('ship:task:revenue-guide'), title: 'Write a guide on tracking SaaS revenue by source', created_at: now - 12 * DAY, goal_id: 'g2', position: 1,
      why: 'The query "how to track saas revenue by source" ranks around position 14 and has no page of ours that answers it.', expect: { text: '+5% search clicks', metric: 'search_clicks', change_pct: 5 } },
    { id: rid('ship:task:yearly-test'), title: 'Test a yearly plan with two months free', created_at: now - 12 * DAY, goal_id: 'g1', position: 2,
      why: 'Customers on yearly plans cancel less often. A discount is a price change, so I will ask you before I start.', expect: { text: '+5% revenue per visitor', metric: 'revenue_per_visitor', change_pct: 5 } },
    // Done: the approval, then four changes with a chart note each. Two windows are closed, two are still measuring.
    { id: approvalId, owner: 'human', kind: 'approval', status: 'done', title: 'Approve raising the Pro plan from $79 to $99', created_at: now - 21 * DAY - 6 * HOUR + 30 * MIN, done_at: priceApprovalAt, done_by: 'human',
      why: 'Prices need your yes.', goal_id: 'g1', outcome: 'Yes',
      answer: { choices: ['yes'], text: null, via: 'app', answered_at: iso(priceApprovalAt) } },
    { id: rid('ship:task:price'), title: 'Raise the Pro plan from $79 to $99', status: 'done', created_at: priceApprovalAt, done_at: noteAt(17, 11) + 30 * MIN, done_by: 'agent', goal_id: 'g1', note_id: 'note_demo_3',
      outcome: `Kept. Revenue per visitor rose ${rpvSpan(priceRead)} over 14 days, so the new price stays.`, expect: { text: '+10% revenue per visitor', metric: 'revenue_per_visitor', change_pct: 10 },
      allowed_by: { kind: 'approval', task_id: approvalId, at: iso(priceApprovalAt), title: 'Approve raising the Pro plan from $79 to $99' } },
    { id: rid('ship:task:paddle-guide'), title: 'Refresh the Stripe vs Paddle guide with 2026 fees', status: 'done', created_at: noteAt(13, 9), done_at: noteAt(11, 10) + 30 * MIN, done_by: 'agent', goal_id: 'g2', note_id: 'note_demo_11',
      outcome: 'Published the new fee table and an FAQ.', expect: { text: '+20% visitors to the guide', metric: 'visitors', change_pct: 20 }, allowed_by: ruleBy(RULES_SHIP.alone[0]) },
    { id: rid('ship:task:video'), title: 'Put a product video above the fold on the home page', status: 'done', created_at: noteAt(11, 9), updated_at: now - 2 * DAY - 6 * HOUR + 25 * MIN, done_at: noteAt(10, 14) + 30 * MIN, done_by: 'agent',
      goal_id: 'g1', note_id: 'note_demo_video', outcome: `Taken out on ${VIDEO_OUT_DAY}, 7 days after it went live. Revenue per visitor fell ${rpvSpan(videoRead)}, so the three screenshots are back.`,
      expect: { text: '+10% revenue per visitor', metric: 'revenue_per_visitor', change_pct: 10 }, allowed_by: ruleBy(RULES_SHIP.alone[1]) },
    { id: rid('ship:task:hero'), title: 'Rewrite the home page headline', status: 'done', created_at: noteAt(7, 10), done_at: noteAt(5, 16) + 30 * MIN, done_by: 'agent', goal_id: 'g1', note_id: 'note_demo_12',
      outcome: 'Live as "Launch a paid SaaS this weekend".', expect: { text: '+10% conversion rate', metric: 'conversion_rate', change_pct: 10 }, allowed_by: ruleBy(RULES_SHIP.alone[1]) },
    { id: rid('ship:task:faq'), title: 'Cut the pricing FAQ from 9 questions to 5', status: 'done', created_at: noteAt(4, 10), done_at: noteAt(2, 11) + 30 * MIN, done_by: 'agent', goal_id: 'g1', note_id: 'note_demo_14',
      outcome: 'Live. The four removed answers moved into the docs.', expect: { text: '+5% conversion rate', metric: 'conversion_rate', change_pct: 5 }, allowed_by: ruleBy(RULES_SHIP.alone[1]) },
    // The agent's own count for the AI answers goal, which FounderData has no metric for: the newest closed task on it is what the plan shows.
    { id: rid('ship:task:ai-count'), title: 'Count how many AI answers name ShipKit', status: 'done', created_at: Date.parse(`${aiDay}T07:00:00Z`), done_at: Date.parse(`${aiDay}T09:00:00Z`), done_by: 'agent', goal_id: 'g3',
      outcome: `ShipKit is named in ${aiNamed} of ${aiMeasured} measured answers in the ${shortDay(Date.parse(`${aiDay}T00:00:00Z`))} check. No answer to the Stripe vs Paddle prompt names it.` },
  ];

  // The results the Worker keeps on a task once its window has closed (plan-store.ts cacheVerdicts): the price change, the
  // Stripe vs Paddle refresh and the home page video. The other two changes are still measuring and have none.
  {
    const linked = new Map(shipTasks.filter((t) => t.note_id).map((t) => [t.note_id, t]));
    const titleOfNote = (id) => ({ task_id: linked.get(id)?.id ?? null, title: linked.get(id)?.title ?? null });
    for (const [noteId, win] of [['note_demo_3', 14], ['note_demo_11', 7], ['note_demo_video', 7]]) {
      const t = linked.get(noteId);
      const r = readWindow(noteById(noteId), win, titleOfNote);
      t.result_cache = { note_id: noteId, asked: t.expect?.metric ?? null, full: r.full, public: r.public };
    }
  }

  const shipSessions = [
    [6 * HOUR, 'schedule', 'Checked the last day. Revenue per visitor is steady. Started rewriting the landing page checklist, which lost a third of its Google impressions.',
      'Read the plan and the last 7 days.\n\n- Visitors, trials and revenue are flat against the week before.\n- The home page headline is still inside its 7-day window, so I left it alone.\n- The landing page checklist sits at position 9, down from 5 five weeks ago. It came from your handed list, so I took it first and wrote the 2026 examples.\n\nI did not touch prices. The yearly plan test is in To do, and I will ask you before I start it.',
      'Finish the checklist rewrite and open the pull request. Then start the LaunchFast comparison table.'],
    [2 * DAY + 6 * HOUR, 'schedule', `Both results are in. The Pro price stays, and the home page video comes out. Then I started the LaunchFast table.`,
      `The windows of two changes closed.\n\n- Pro plan from $79 to $99: revenue per visitor ${rpvSpan(priceRead)} over 14 days. Better, so I kept it and marked the change reviewed.\n- Product video on the home page: revenue per visitor ${rpvSpan(videoRead)} over 7 days. Worse, so I opened a pull request that brings the three screenshots back and marked the change reverted.\n- Stripe vs Paddle refresh: ${paddleRead.before.visitors} visitors before and ${paddleRead.after.visitors} after, too few for a verdict. I left it as is.\n- MRR is ${usd(shipMrr)}, past the ${usd(100_000)} goal. I marked the goal reached. The next target is yours to pick.\n\nI did not touch prices.`,
      'Finish the landing page checklist, then the LaunchFast table.'],
    [5 * DAY + 6 * HOUR, 'manual', 'You asked how the price test is going. Revenue per visitor is up after 12 of 14 days, so I keep the new price and wait for the last two.',
      'The Pro plan went from $79 to $99 12 days ago and revenue per visitor is up on enough visitors to trust it. The home page video is on day 5 of 7 and looks worse than the screenshots did, so I wait for its window to close before I act. The Stripe vs Paddle refresh is on a small page, so visits will not settle it. Next I work on the pages that lose Google clicks.',
      'Rewrite the landing page checklist.'],
    [9 * DAY + 6 * HOUR, 'schedule', 'Wrote the second check-in. The price change looks good after 8 days and the home page video is still measuring.', null, 'Wait for both windows to close and move to the guides that lose clicks.'],
    [14 * DAY + 6 * HOUR, 'schedule', 'Read the week. The price change is still measuring. Drafted the Stripe vs Paddle fee table.', null, 'Publish the fee table and log it.'],
    [21 * DAY + 6 * HOUR, 'schedule', 'Wrote the price test and put the approval on your list.', null, 'Wait for your yes on the price.'],
    [29 * DAY + 6 * HOUR, 'schedule', 'Read the Search Console data and added the Google clicks goal to the plan.', null, 'Rank the guides by the clicks they lost.'],
    [37 * DAY + 6 * HOUR, 'manual', 'Read the site and wrote the plan with the first goal.', null, 'Pick the first tasks and ask for what I need.'],
  ].map(([ago, trigger, summary, body, next], i) => ({
    site_id: 'demo0001', started_at: now - ago, id: rid(`ship:session:${i}`), summary, body: nl(body), next, trigger, actor: AGENT, idempotency_key: null, status: 'ok', cause: null, link: null,
  }));

  const r2At = reviewAt;
  const mrr9 = Math.round(shipMrr * 0.9);
  const shipReviewGoals = reviewGoals(shipGoals, { g1: mrr9, g2: Math.round(clicksNow * 0.93) }, r2At);
  const g1Line = goalMath(shipGoals[0], mrr9, r2At);
  const shipReview = {
    site_id: 'demo0001', created_at: r2At, id: rid('ship:review:2'), from_day: day(shipCreated), to_day: day(r2At),
    title: 'The new price looks good so far, the guides come next',
    body: nl(
      `The Pro plan went from $79 to $99 eight days ago and revenue per visitor is up so far. The 14-day window closes in six days, so the price stays until then. The Stripe vs Paddle refresh and a product video on the home page are measuring too, and the Stripe vs Paddle page is too small for visits to settle it.\n\n` +
      `Monthly income is at ${usd(mrr9)}. The line to ${usd(100_000)} asks for ${usd(g1Line.expected)} by now, so we are ${{ behind: 'behind', ahead: 'ahead of the line' }[g1Line.pace] ?? 'on track'}. ` +
      `The next two weeks go to the three guides that lose Google clicks, starting with the landing page checklist. Prices stay where they are.`),
    numbers: JSON.stringify({
      goals: shipReviewGoals,
      tasks: { done: 4, dropped: 0, open: 4, measured: 0, measuring: 3 },
      verdicts: { better: 0, worse: 0, inconclusive: 0, measuring: 3, not_judged: 0 },
      sessions: 5,
    }),
    actor: AGENT, idempotency_key: null,
  };

  // The third check-in, written yesterday after the first goal was reached and both windows had closed: the numbers are today's, so
  // "How the last 4 weeks went" is not a stale story. The one before stays as the older check-in.
  const r3At = now - DAY - 3 * HOUR;
  const shipReviewGoals3 = [
    ...reviewGoals(shipGoals.slice(0, 2), { g1: shipMrr, g2: clicksNow }, r3At).map((g, i) => (i === 0 ? { ...g, status: 'reached' } : g)),
    { id: 'g3', text: shipGoalsNow[2].text, metric: null, baseline: null, current: null, target: null, progress: null, pace: null, status: 'active' },
  ];
  const clicks3 = goalMath(shipGoals[1], clicksNow, r3At);
  const shipReview3 = {
    site_id: 'demo0001', created_at: r3At, id: rid('ship:review:3'), from_day: day(r3At - 28 * DAY), to_day: day(r3At),
    title: 'The price change helped, the video is out and MRR is past $1,000',
    body: nl(
      `Monthly recurring revenue is ${usd(shipMrr)}, past the ${usd(100_000)} goal. The Pro plan went from $79 to $99 on ${priceDay} and revenue per visitor rose ${rpvSpan(priceRead)} over 14 days. That change helped, and the new price stays.\n\n` +
      `The home page video did the opposite. Revenue per visitor fell ${rpvSpan(videoRead)} over 7 days, so I took it out on ${VIDEO_OUT_DAY} and the three screenshots are back. ` +
      `The Stripe vs Paddle refresh is on a page too small for visits to give a verdict. The headline and the shorter pricing FAQ are still measuring.\n\n` +
      `Google sent ${clicksNow.toLocaleString('en-US')} clicks in the last 28 days, ${clicks3.pace === 'behind' ? 'behind' : clicks3.pace === 'ahead' ? 'ahead of' : 'on'} the line to ${shipGoals[1].target.toLocaleString('en-US')}. ` +
      `${aiNamed} of ${aiMeasured} AI answers name ShipKit in the ${shortDay(Date.parse(`${aiDay}T00:00:00Z`))} check. The next two weeks go to the guides that lose clicks, then the LaunchFast table. Prices stay where they are until you pick a next target.`),
    numbers: JSON.stringify({
      goals: shipReviewGoals3,
      tasks: { done: 7, dropped: 0, open: 6, measured: 3, measuring: 2 },
      verdicts: { better: 1, worse: 1, inconclusive: 1, measuring: 2, not_judged: 0 },
      sessions: 5,
    }),
    actor: AGENT, idempotency_key: null,
  };

  // ----- Habitly's plan: one session, a question waiting on the owner, a couple of tasks
  const habitCreated = now - 30 * DAY - 6 * HOUR;
  const habitSession = now - 9 * HOUR;
  const bodyHabit = `## Where we stand

About half of Habitly's trials turn paid. Installs come from App Store search, TikTok and two Apple Search Ads campaigns, one for the brand and one for the generic keywords "habit tracker" and "daily habit app".

## What we do first

1. Test three more generic keywords in Apple Search Ads, once you approve the budget.
2. Reply to new one-star reviews with a fix or a link.

## What we leave alone

- The price and the length of the free trial.
- App builds. You ship those.`;
  const RULES_HABIT = {
    alone: ['Change App Store keywords, the subtitle and screenshots', 'Reply to App Store reviews'],
    ask: ['Ad spend', 'The price and the length of the free trial'],
    never: ['Ship an app build', 'Buy reviews or ratings'],
  };
  // The agent edits the store listing through App Store Connect (keywords, subtitle, screenshots), so those sit under "does alone". It
  // cannot ship a build or run Apple Search Ads.
  const REACH_HABIT = { can: ['FounderData', 'The ASO keyword list', 'App Store Connect, for the keywords, subtitle and screenshots'], cannot: ['App builds and releases', 'Apple Search Ads'] };
  const habitPlan = {
    site_id: 'demo0002', created_at: habitCreated, updated_at: habitCreated, version: 1, version_at: habitCreated, reason: null,
    title: 'Grow Habitly to $1,500 a month',
    summary: 'Turn more App Store visitors into trials and more trials into paying users. The agent works on keywords, screenshots and reviews alone, and asks before it spends on ads.',
    body: nl(bodyHabit), rules: JSON.stringify(RULES_HABIT), reach: JSON.stringify(REACH_HABIT), share: JSON.stringify({ hours_per_week: 2, money_per_month: 10_000 }),
    goals: JSON.stringify(habitGoals), cadence_hours: 24, last_session_at: habitSession, away_alerted_at: null, last_failure: null, actor: AGENT,
    questions_pushed_at: habitSession + 2 * MIN,
  };
  const habitTasks = [
    { id: rid('habit:task:ads-approval'), owner: 'human', kind: 'approval', title: 'Approve $100 for a 2-week Apple Search Ads test on 3 generic keywords?', created_at: habitSession + MIN, goal_id: 'g1', position: 0,
      why: 'Your "Habit tracker, generic" campaign costs about $1.35 a tap. These three keywords are not in it, so the test shows whether the same math holds on routine and streak searches.',
      detail: 'The test plan:\n\n- Keywords: routine planner, streak tracker, daily routine app\n- A cap of $7 a day for 14 days, which is $98 at most\n- Stopped early if a trial costs more than $9\n\nYou set the campaign up in Apple Search Ads. I send you the settings after your yes.',
      question: { type: 'single', options: [{ id: 'yes', label: 'Yes, spend up to $100' }, { id: 'no', label: 'No' }], recommended: ['yes'], allow_text: true } },
    { id: rid('habit:task:ads-plan'), title: 'Write the Search Ads test plan for three generic keywords', status: 'doing', created_at: habitSession - 2 * HOUR, updated_at: habitSession, goal_id: 'g1', position: 0,
      detail: 'Done except the budget. Keywords: routine planner, streak tracker, daily routine app. Cap of $7 a day, stop after 14 days or $100.',
      claimed_by: AGENT, claimed_at: habitSession - 2 * HOUR, expect: { text: 'A cost per trial under $9', metric: null, change_pct: null } },
    { id: rid('habit:task:reviews'), title: 'Reply to the three newest one-star reviews', created_at: habitSession - 2 * HOUR, goal_id: 'g2', position: 0,
      why: 'A reply with a fix or a link can change a one-star rating, and replies are allowed without asking.', allowed_by: ruleBy(RULES_HABIT.alone[1]) },
    { id: rid('habit:task:screenshots'), title: 'Replace the App Store screenshots with streak screenshots', status: 'done', created_at: noteAt(10, 9), done_at: noteAt(8, 10) + 20 * MIN, done_by: 'agent', goal_id: 'g2',
      note_id: 'note_demo_10', outcome: 'Live. Each screenshot has a one-line caption.', expect: { text: 'A better rank for "habit tracker"', metric: null, change_pct: null }, allowed_by: ruleBy(RULES_HABIT.alone[0]) },
  ];
  const habitSessions = [
    {
      site_id: 'demo0002', started_at: habitSession, id: rid('habit:session:0'), trigger: 'schedule', actor: AGENT, idempotency_key: null, status: 'ok', cause: null, link: null,
      summary: 'Read the last 7 days of installs and Search Ads. Wrote a test plan for three more generic keywords and put the approval on your list.',
      body: nl('- Reviewed both Apple Search Ads campaigns. The generic one costs about $1.35 a tap.\n- Picked three keywords from the ASO list that it does not cover: routine planner, streak tracker and daily routine app.\n- Capped the test at $7 a day for 14 days, so it cannot pass $100.\n\nI cannot start it without your yes, and I cannot reach Apple Search Ads, so you set it up.'),
      next: 'After your yes, send you the campaign settings to enter in Apple Search Ads.',
    },
  ];

  // ----- Indie Weekly and Tabsaver (round 2): the plan of a quiet, healthy product with nothing to report, and the plan of a
  // product that recovered from an outage. Indie Weekly's agent read the week and has nothing for the owner: no open task.
  // Tabsaver reported nothing from day 10 to day 8 (note_demo_outage); its agent found the cause, the data is fresh again,
  // and a short list of tasks is left.
  const uniques30 = (site, at) => new Set(tally.sessions.filter((x) => x.site_id === site && x.started_at >= at - 30 * DAY && x.started_at < at).map((x) => x.visitor_id)).size;
  const visitorsGoal = (site, created, text) => {
    const current = uniques30(site, now);
    const target = Math.ceil((current * 1.3) / 50) * 50;
    return { id: 'g1', text: text(target), metric: 'visitors_30d', target, baseline: uniques30(site, now - 30 * DAY), start: day(created), due: dueDay, status: 'active' };
  };
  const smallPlan = (site, created, goal, p) => ({
    site_id: site, created_at: created, updated_at: created, version: 1, version_at: created, reason: null, title: p.title, summary: p.summary, body: nl(p.body),
    rules: JSON.stringify(p.rules), reach: JSON.stringify(p.reach), share: JSON.stringify(p.share), goals: JSON.stringify([goal]), cadence_hours: 24,
    last_session_at: p.lastSession, away_alerted_at: null, last_failure: null, actor: AGENT, questions_pushed_at: p.lastSession,
  });
  const smallSessions = (site, key, list) =>
    list.map(([ago, trigger, summary, body, next], i) => ({
      site_id: site, started_at: now - ago, id: rid(`${key}:session:${i}`), summary, body: nl(body), next, trigger, actor: AGENT, idempotency_key: null, status: 'ok', cause: null, link: null,
    }));

  const weeklyCreated = now - 24 * DAY - 5 * HOUR;
  const weeklyGoal = visitorsGoal('demo0005', weeklyCreated, (n) => `Reach ${n.toLocaleString('en-US')} unique visitors a month`);
  const weeklyPlan = smallPlan('demo0005', weeklyCreated, weeklyGoal, {
    title: 'Keep Indie Weekly growing at a steady pace',
    summary: 'Watch each Tuesday issue and tell you when opens, signups or unsubscribes move enough to act on. Nothing is sent without you.',
    body: `## Where we stand

Indie Weekly sends an issue every Tuesday. Opens and signups are steady from week to week, and unsubscribes stay low after each issue.

## What we do first

1. Read opens, signups and unsubscribes after every issue.
2. Tell you when a number moves enough to act on.

## What we leave alone

- What goes in the issue. You write it.
- The list and the sending. You run those.

## How we know it works

Each session note says what the agent read and whether anything needs you. Last updated ${shortDay(weeklyCreated)}.`,
    rules: { alone: ['Fix typos and broken links on the signup page'], ask: ['Anything sent to subscribers', 'Ad spend'], never: ['Email the list', 'Buy subscribers'] },
    reach: { can: ['FounderData'], cannot: ['The email tool', 'The sign-up form'] }, share: { hours_per_week: 1, money_per_month: 0 }, lastSession: now - 7 * HOUR,
  });
  const weeklyTasks = [
    { id: rid('weekly:task:check'), title: 'Set up the weekly read of opens, signups and unsubscribes', status: 'done', created_at: weeklyCreated + HOUR, done_at: weeklyCreated + 3 * HOUR, done_by: 'agent', goal_id: 'g1',
      outcome: 'Done. After each Tuesday issue I read the three numbers and write a session note.' },
  ];
  const weeklySessions = smallSessions('demo0005', 'weekly', [
    [7 * HOUR, 'schedule', 'Read the last 7 days. Opens, signups and unsubscribes match the weeks before, so there is nothing for you to act on.',
      'Read the plan and the last 7 days.\n\n- Signups are in line with the weeks before.\n- Opens after Tuesday\'s issue are in line too.\n- Unsubscribes stayed low.\n\nNo change needs your yes, and I started no task.',
      'Read the numbers again after Tuesday\'s issue.'],
    [8 * DAY + 7 * HOUR, 'schedule', 'Read the week after the last issue. Nothing moved enough to report.', null, 'Read the numbers again after the next issue.'],
    [15 * DAY + 7 * HOUR, 'schedule', 'Read the week after the last issue. Nothing moved enough to report.', null, 'Read the numbers again after the next issue.'],
    [24 * DAY + 5 * HOUR, 'manual', 'Read the site and wrote the plan with one goal.', null, 'Read opens, signups and unsubscribes after each issue.'],
  ]);

  const tabCreated = now - 21 * DAY - 4 * HOUR;
  const tabGoal = visitorsGoal('demo0004', tabCreated, (n) => `Reach ${n.toLocaleString('en-US')} unique visitors a month`);
  const tabPlan = smallPlan('demo0004', tabCreated, tabGoal, {
    title: 'Grow Tabsaver and keep its numbers flowing',
    summary: 'Win more Chrome Web Store installs and find out why people uninstall. The agent writes listing text alone and asks before it touches anything that ships in the extension.',
    body: `## Where we stand

Tabsaver gains about 7 installs a day, and about one in 200 installed browsers uninstalls each day. It reported nothing for two days after version 1.4.0, which shipped without the tracker call. Version 1.4.1 fixed that and the numbers are flowing again.

## What we do first

1. Rewrite the Chrome Web Store description around tab groups.
2. Ask people who uninstall why, with one question on the uninstall page.

## What we leave alone

- The extension code and the Chrome Web Store account. You ship those.

## How we know it works

Each change gets a chart note, and its result shows on this page when its window closes. Last updated ${shortDay(now - 7 * DAY - 6 * HOUR)}.`,
    rules: { alone: ['Rewrite the Chrome Web Store description'], ask: ['Anything that ships in the extension', 'Ad spend'], never: ['Publish an extension update', 'Buy reviews or installs'] },
    reach: { can: ['FounderData'], cannot: ['The extension code', 'The Chrome Web Store account'] }, share: { hours_per_week: 2, money_per_month: 0 }, lastSession: now - 5 * HOUR,
  });
  const tabTasks = [
    { id: rid('tab:task:build-check'), owner: 'human', title: 'Add a check that fails the build when the tracker call is missing', created_at: now - 7 * DAY - 6 * HOUR, goal_id: 'g1', position: 0,
      why: 'I cannot change the extension code. Version 1.4.0 shipped without the tracker call and Tabsaver reported nothing for two days.' },
    { id: rid('tab:task:listing'), title: 'Rewrite the Chrome Web Store description around tab groups', status: 'doing', created_at: now - 4 * DAY, updated_at: now - 5 * HOUR, goal_id: 'g1', position: 0,
      detail: 'The first draft is done: a one-line promise, three short benefits and a sentence on privacy. Next: the screenshot captions.', claimed_by: AGENT, claimed_at: now - 4 * DAY,
      expect: { text: '+10% installs', metric: null, change_pct: 10 }, allowed_by: ruleBy('Rewrite the Chrome Web Store description') },
    { id: rid('tab:task:uninstall-survey'), title: 'Add a one-question survey to the uninstall page', created_at: now - 4 * DAY, goal_id: 'g1', position: 1,
      why: 'About one in 200 installed browsers uninstalls each day and we do not know why. One question on the uninstall page would tell us.' },
    { id: rid('tab:task:gap'), title: 'Find out why Tabsaver reported nothing for two days', status: 'done', created_at: noteAt(8, 6), done_at: noteAt(7, 9), done_by: 'agent', goal_id: 'g1',
      outcome: 'Version 1.4.0 shipped without the tracker call. Version 1.4.1 put it back and data has flowed since. The two days are marked as an outage on the chart.' },
  ];
  const tabSessions = smallSessions('demo0004', 'tab', [
    [5 * HOUR, 'schedule', 'Data has flowed since the 1.4.1 update. Started the Web Store description.',
      'Read the plan and the last 7 days.\n\n- Installs and active browsers are back at their usual level after the two-day gap.\n- Uninstalls are about one in 200 browsers a day, as before.\n- The gap is marked on the chart as an outage, so it stays out of every comparison.\n\nThe first draft of the description is done.',
      'Finish the screenshot captions and put the description on your list.'],
    [3 * DAY + 5 * HOUR, 'schedule', 'Read the last 7 days. Nothing needed action, so I picked the Web Store description as the first task.', null, 'Write the first draft of the description.'],
    [7 * DAY + 6 * HOUR, 'alert', 'Tabsaver had no data for two days. Version 1.4.0 shipped without the tracker call, and 1.4.1 fixed it.',
      'The alert said no visits for 24 hours.\n\n- The tracker call was missing from version 1.4.0, which went out 10 days ago.\n- Version 1.4.1 has it again and events arrived within the hour.\n- I marked the gap on the chart as an outage and put a build check on your list.\n\nI cannot fix the build myself.',
      'Wait for the build check, and keep reading daily.'],
    [14 * DAY + 5 * HOUR, 'schedule', 'Read the week. Installs and uninstalls are steady.', null, 'Pick the first tasks.'],
    [21 * DAY + 4 * HOUR, 'manual', 'Read the site and wrote the plan with one goal.', null, 'Pick the first tasks and ask for what I need.'],
  ]);

  // ----- Indie Notes: no plan. The owner handed over the quiet-site item, and no agent has taken it.
  const quietTask = taskRow('demo0003', {
    id: requestId('quiet:demo0003'), title: 'Find out why Indie Notes has had no visits for 5 days', created_at: now - 3 * HOUR, actor: 'owner', position: 0,
    detail: `Indie Notes has not had a visit in 5 days. Check that the tracker snippet is still on the pages and that the site is up.\n\nScreen: ${HOST}/site/demo0003`,
    request: { key: 'quiet:demo0003', href: '/site/demo0003', by: 'owner' },
  });

  // ----- write the plans
  out.push(`DELETE FROM plan_portfolio WHERE id = 'all';`);
  insert('plan_portfolio', {
    id: 'all', rules: JSON.stringify({ alone: [], ask: ['Any spend over $50 a month'], never: ['Buy reviews, followers or links'] }), hours_per_week: 5,
    money_per_month: 15_000, currency: 'USD', updated_at: now - 20 * DAY, actor: AGENT,
  });
  const planRow = (p) => ({ ...p });
  insert('plans', planRow(shipPlan));
  insert('plans', planRow(habitPlan));
  insert('plans', planRow(weeklyPlan));
  insert('plans', planRow(tabPlan));
  for (const v of shipVersions) {
    insert('plan_versions', {
      site_id: 'demo0001', version: v.version, created_at: v.created_at, title: v.title, summary: v.summary, body: nl(v.body),
      rules: JSON.stringify(RULES_SHIP), reach: JSON.stringify(REACH_SHIP), goals: JSON.stringify(v.goals), reason: v.reason, actor: AGENT,
    });
  }
  for (const t of shipTasks) insert('plan_tasks', taskRow('demo0001', t));
  for (const t of habitTasks) insert('plan_tasks', taskRow('demo0002', t));
  for (const t of weeklyTasks) insert('plan_tasks', taskRow('demo0005', t));
  for (const t of tabTasks) insert('plan_tasks', taskRow('demo0004', t));
  insert('plan_tasks', quietTask);
  for (const s of [...shipSessions, ...habitSessions, ...weeklySessions, ...tabSessions]) insert('plan_sessions', s);
  insert('plan_reviews', shipReview);
  insert('plan_reviews', shipReview3);

  // ----- mail: three ShipKit buyer threads with the agent's flag and draft, and five more that wait for a reply
  // A deployment that already has mail for ShipKit (an import, or a real inbox) keeps it: the flags and drafts attach to its
  // threads by subject, and only the threads it lacks are added to its domain. A database with no ShipKit mail gets the domain
  // shipkit.example.com with its support address and all the threads, so a fresh seed shows the inbox as well.
  const DOMAIN = 'shipkit.example.com';
  const domainId = fid('mail:domain');
  const supportId = `adr_${hash('mail:support').slice(0, 20)}`;
  const catchAllId = `adr_${hash('mail:catchall').slice(0, 20)}`;
  const raw = (sql) => ({ raw: sql });
  const val = (v) => (v && typeof v === 'object' && 'raw' in v ? v.raw : q(v));
  /** One INSERT of a single row that runs only when `where` holds. Values may be raw SQL. */
  const guarded = (table, row, where) =>
    `INSERT INTO ${table} (${Object.keys(row).join(', ')}) SELECT ${Object.values(row).map(val).join(', ')}${where ? ` WHERE ${where}` : ''};`;
  const FOREIGN = `EXISTS (SELECT 1 FROM mail_domains WHERE site_id = 'demo0001' AND id <> ${q(domainId)})`;
  const DOM = `(SELECT id FROM mail_domains WHERE site_id = 'demo0001' ORDER BY id = ${q(domainId)}, created_at LIMIT 1)`;
  const SUPPORT_ADDR = `(SELECT a.local || '@' || d.name FROM mail_addresses a JOIN mail_domains d ON d.id = a.domain_id WHERE a.domain_id = ${DOM} AND a.local = 'support')`;
  const SUPPORT_ID = `(SELECT a.id FROM mail_addresses a WHERE a.domain_id = ${DOM} AND a.local = 'support')`;

  const buyer = (email, fallback) => shipkitBuyers.get(email) ?? { email, name: fallback, paidAt: now - 14 * DAY };
  const lucas = buyer('lucas.schmidt@example.com', 'Lucas Schmidt');
  const mateo = buyer('mateo.sharma@example.com', 'Mateo Sharma');
  const aisha = buyer('aisha.khan@example.com', 'Aisha Khan');
  // Aisha bought today: her mail comes after her payment, and at least 20 minutes before now.
  const aishaAt = Math.min(Math.max(aisha.paidAt + 90 * MIN, now - 8 * HOUR), now - 20 * MIN);
  const others = [...shipkitBuyers.values()]
    .filter((b) => ![lucas.email, mateo.email, aisha.email].includes(b.email) && b.name)
    .sort((a, b) => a.email.localeCompare(b.email))
    .slice(0, 5);
  const OTHER_MAIL = [
    [26 * HOUR + 10 * MIN, 'Export my projects to CSV?', 'Is there a way to export my project list to CSV? I could not find it in the settings.'],
    [31 * HOUR, 'Receipt for November', 'Could you resend the receipt for my November payment? My accountant needs it by Friday.'],
    [44 * HOUR, 'Does Pro include API access?', 'Quick question before I upgrade the team. Does the Pro plan include API access, or is that a separate plan?'],
    [55 * HOUR, 'Stripe integration docs', 'The Stripe integration guide stops after the webhook step. Is there a page for handling failed payments?'],
    [61 * HOUR, 'Thanks, and a feature idea', 'ShipKit has saved me a weekend. One idea: a way to duplicate a project with its settings. Would you consider it?'],
  ];
  // The three flagged threads. Mateo's and Lucas's subjects and last messages are the ones an imported inbox holds.
  const MAILS = [
    {
      key: 'mateo', who: mateo, at: now - 2 * DAY - 2 * HOUR, subject: 'My card was declined, will I lose my projects?', flagged: true,
      text: `Hi,\n\nI just got an email that my Pro payment failed. My company card expired last month. I have 3 live projects on ShipKit. Will they go down? I'll update the card today but I'm travelling and can only do it tonight.\n\nMateo`,
      flag: {
        reason: 'Declined card on a $49 monthly plan. He asks whether his 3 live projects go down.',
        checked: [{ label: 'Plan', value: 'Pro monthly, $49' }, { label: 'Billing', value: 'Last renewal failed, card declined' }, { label: 'Projects', value: '3 live, none paused' }],
        promises: 'Keeps his 3 projects live for 14 days while he fixes the card',
      },
      draft: `Hi Mateo,\n\nNothing goes down. Your 3 projects stay live while you sort out the card. Update it here and the payment retries within a day:\n\nhttps://shipkit.example.com/account/billing\n\nI will keep your projects live for at least 14 days from today, so tonight is fine.\n\nBest,\nAlex`,
      links: ['https://shipkit.example.com/account/billing'],
    },
    {
      key: 'lucas', who: lucas, at: now - 2 * DAY - 3 * HOUR, subject: 'Team seats on the annual plan?', flagged: true,
      text: `Yes please, sign us up. One more question: can the extra seats be added to our current annual plan, prorated?\n\nLucas`,
      flag: {
        reason: 'Asks to add extra seats to a yearly plan, prorated. Prices and plans are yours to set.',
        checked: [{ label: 'Plan', value: 'Pro yearly, $490, paid by card' }, { label: 'Seats', value: 'Team seats are not built yet' }],
        promises: 'Adds the extra seats and bills only the months left on the plan',
      },
      draft: `Hi Lucas,\n\nYes, I can add the extra seats to your yearly plan. You pay only for the months left on it, not for a full year. I will send the exact amount before I charge anything.\n\nBest,\nAlex`,
      links: [],
    },
    {
      key: 'aisha', who: aisha, at: aishaAt, subject: 'VAT invoice for the Team license I bought today', flagged: true,
      text: `Hello,\n\nI bought a second Team license today. Could you send an invoice with our company name and VAT number? The company is Khan Studio GmbH, VAT ID DE 123 456 789.\n\nThank you,\nAisha`,
      flag: {
        reason: 'A paying customer asks for a VAT invoice. Dodo Payments issues invoices, so check the VAT ID before you reply.',
        checked: [{ label: 'Payment', value: 'Dodo Payments, $299, today' }, { label: 'Receipt', value: 'Sent by Dodo, no VAT ID on it' }],
        promises: 'Sends the VAT invoice by tomorrow noon',
      },
      draft: `Hi Aisha,\n\nThanks for the second license. I will send the invoice for Khan Studio GmbH with VAT ID DE 123 456 789 by tomorrow noon. If the company name or the ID is wrong, reply here and I will fix it before I send it.\n\nBest,\nAlex`,
      links: [],
    },
    ...others.map((b, i) => ({
      key: `wait${i}`, who: b, at: now - OTHER_MAIL[i][0], subject: OTHER_MAIL[i][1], flagged: false,
      text: `Hi,\n\n${OTHER_MAIL[i][2]}\n\nThanks,\n${b.name.split(' ')[0]}`,
    })),
  ];
  const threadId = (m) => fid(`mail:thread:${m.key}`);
  const messageId = (m) => fid(`mail:message:${m.key}`);
  // Replace what an earlier run wrote: its threads, messages and domain by id, and the agent's flags, drafts and log rows.
  const myThreads = MAILS.map((m) => q(threadId(m))).join(', ');
  const myMessages = MAILS.map((m) => q(messageId(m))).join(', ');
  out.push(
    `DELETE FROM mail_flags WHERE flagged_by = ${q(AGENT)} OR thread_id IN (${myThreads});`,
    `DELETE FROM mail_drafts WHERE written_by = ${q(AGENT)} OR thread_id IN (${myThreads});`,
    `DELETE FROM today_log WHERE actor = ${q(AGENT)} OR thread_id IN (${myThreads});`,
    `DELETE FROM mail_parties WHERE message_id IN (${myMessages});`,
    `DELETE FROM mail_message_ids WHERE message_id IN (${myMessages});`,
    `DELETE FROM mail_messages WHERE id IN (${myMessages});`,
    `DELETE FROM mail_threads WHERE id IN (${myThreads});`,
    `DELETE FROM mail_addresses WHERE domain_id = ${q(domainId)};`,
    `DELETE FROM mail_domains WHERE id = ${q(domainId)};`,
    `DELETE FROM today_settings WHERE id = 1;`,
  );
  // The Agent drafts setting: on, so Needs you shows the agent's drafts (migration 0084).
  insert('today_settings', { id: 1, reply: 1, decide: 1, fix: 1, agent_drafts: 1, push: 1, updated_at: now - 30 * DAY });
  const mail = [];
  mail.push(
    guarded('mail_domains', {
      id: domainId, name: DOMAIN, site_id: 'demo0001', zone_id: null, sending: 1, receiving: 1, created_at: now - 60 * DAY, checked_at: now - 2 * HOUR,
      status_json: JSON.stringify({
        state: 'verified', records: [], routing: { enabled: true, status: 'ready', catch_all_to_worker: true },
        sending_settings: { enabled: true, dkim_selector: 'cf2024-1', return_path_domain: `cf-bounce.${DOMAIN}` }, events_subscribed: true, problems: [],
      }),
    }, `NOT ${FOREIGN}`),
    guarded('mail_addresses', { id: catchAllId, domain_id: domainId, local: '*', action: 'inbox', forward_to: null, display_name: null, created_at: now - 60 * DAY, signature_text: null, signature_html: null }, `NOT ${FOREIGN}`),
    guarded('mail_addresses', { id: supportId, domain_id: domainId, local: 'support', action: 'inbox', forward_to: null, display_name: 'ShipKit support', created_at: now - 60 * DAY, signature_text: null, signature_html: null }, `NOT ${FOREIGN}`),
  );
  const bodies = [];
  for (const m of MAILS) {
    const tid = threadId(m);
    const mid = messageId(m);
    const header = `<${hash(`mail:header:${m.key}`).slice(0, 24)}@mail.example.com>`;
    // The other four threads, and Mateo's and Lucas's when the deployment has them, are not added twice. Aisha's is always new.
    const isNew = m.key === 'aisha' ? null : m.flagged ? `NOT EXISTS (SELECT 1 FROM mail_threads t WHERE t.domain_id = ${DOM} AND t.subject = ${q(m.subject)})` : `NOT ${FOREIGN}`;
    const snippet = m.text.replace(/\s+/g, ' ').trim().slice(0, 200);
    const search = raw(
      `${q(`${m.subject.toLowerCase()}\u0002${`${m.who.name ?? ''} ${m.who.email}`.toLowerCase()}\u0003`)} || ${SUPPORT_ADDR} || ${q(`\u0004${m.text.replace(/\s+/g, ' ').trim().toLowerCase()}`)}`,
    );
    mail.push(
      guarded('mail_threads', {
        id: tid, domain_id: raw(DOM), address_id: raw(SUPPORT_ID), subject: m.subject, last_at: m.at, unread: 1, message_count: 1, participants_json: JSON.stringify([m.who.email]),
        archived_at: null, created_at: m.at, trashed_at: null, sent_count: 0, attachment_count: 0, last_in_at: m.at, last_out_at: null, updated_at: m.at, last_in_auto: 0,
      }, isNew),
      guarded('mail_messages', {
        id: mid, direction: 'in', domain_id: raw(DOM), thread_id: tid, provider_id: null, from_addr: m.who.email, from_name: m.who.name, to_json: raw(`json_array(${SUPPORT_ADDR})`),
        cc_json: null, bcc_json: null, reply_to_json: null, subject: m.subject, snippet, status: 'received', status_rank: 0, has_attachments: 0, size: 1200 + m.text.length, tags_json: null,
        headers_json: JSON.stringify({
          'message-id': header, 'authentication-results': 'mx.cloudflare.net; dkim=pass header.d=example.com; spf=pass smtp.mailfrom=example.com; dmarc=pass header.from=example.com', 'x-cf-spamh-score': '0.1',
        }),
        source: 'inbound', key_id: null, read_at: null, archived_at: null, created_at: m.at, updated_at: m.at, error: null, recipients: 1, settled_at: null,
        template_id: null, template_version: null, template_language: null, device_id: null, search_text: search, new_recipients: 0,
      }, `EXISTS (SELECT 1 FROM mail_threads WHERE id = ${q(tid)})`),
      guarded('mail_parties', { message_id: mid, address: m.who.email }, `EXISTS (SELECT 1 FROM mail_messages WHERE id = ${q(mid)})`),
      guarded('mail_parties', { message_id: mid, address: raw(SUPPORT_ADDR) }, `EXISTS (SELECT 1 FROM mail_messages WHERE id = ${q(mid)})`),
      guarded('mail_message_ids', { message_id_header: header, message_id: mid }, `EXISTS (SELECT 1 FROM mail_messages WHERE id = ${q(mid)})`),
    );
    bodies.push({
      key: `msg/${mid}/body.json`,
      json: JSON.stringify({ text: m.text, html: null, meta: { remote_content: false, unparsed: false, truncated: false, spam_score: 0.1, auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, dropped_attachments: 0 } }),
    });
  }
  // The agent read each flagged mail 12 minutes after it came, flagged it and wrote the draft two minutes later. The thread is
  // found by its subject, and the message is its newest received one, so it fits an imported thread as well as a new one.
  const NEWEST_IN = (t) => `(SELECT n.id FROM mail_messages n WHERE n.thread_id = ${t}.id AND n.direction = 'in' ORDER BY n.created_at DESC, n.id DESC LIMIT 1)`;
  for (const m of MAILS.filter((x) => x.flagged)) {
    const where = `t.domain_id = ${DOM} AND t.subject = ${q(m.subject)}`;
    const flaggedAt = `MIN(g.created_at + ${12 * MIN}, ${now - 10 * MIN})`;
    const draftedAt = `MIN(g.created_at + ${14 * MIN}, ${now - 8 * MIN})`;
    const FROM = `FROM mail_threads t JOIN mail_messages g ON g.id = ${NEWEST_IN('t')} WHERE ${where}`;
    mail.push(
      `INSERT OR REPLACE INTO mail_flags (thread_id, message_id, message_at, important, reason, checked, promises, flagged_by, flagged_at, dismissed_at)
         SELECT t.id, g.id, g.created_at, 1, ${q(m.flag.reason)}, ${q(JSON.stringify(m.flag.checked))}, ${q(m.flag.promises)}, ${q(AGENT)}, ${flaggedAt}, NULL ${FROM};`,
      `INSERT OR REPLACE INTO mail_drafts (thread_id, message_id, to_addr, text, new_links, written_by, written_at)
         SELECT t.id, g.id, g.from_addr, ${q(nl(m.draft))}, ${q(JSON.stringify(m.links))}, ${q(AGENT)}, ${draftedAt} ${FROM};`,
      `INSERT OR REPLACE INTO today_log (id, at, kind, thread_id, message_id, actor, detail)
         SELECT ${q(`log_${hash(`mail:flag:${m.key}`).slice(0, 10)}`)}, ${flaggedAt}, 'flag', t.id, g.id, ${q(AGENT)}, ${q(JSON.stringify({ important: true, reason: m.flag.reason, checked: m.flag.checked, promises: m.flag.promises }))} ${FROM};`,
      `INSERT OR REPLACE INTO today_log (id, at, kind, thread_id, message_id, actor, detail)
         SELECT ${q(`log_${hash(`mail:draft:${m.key}`).slice(0, 10)}`)}, ${draftedAt}, 'draft', t.id, g.id, ${q(AGENT)}, ${q(JSON.stringify({ text: m.draft, new_links: m.links }))} ${FROM};`,
    );
  }
  // One statement per line.
  late.push(...mail.map((sql) => sql.replace(/\s*\n\s*/g, ' ')));
  // The text values above carry their line breaks as \n: put them back (migration columns only the agent block wrote).
  const breaks = (table, col, where) => `UPDATE ${table} SET ${col} = replace(${col}, '\\n', char(10)) WHERE ${where};`;
  late.push(
    breaks('plans', 'body', `site_id IN (${ids})`),
    breaks('plan_versions', 'body', `site_id IN (${ids})`),
    breaks('plan_tasks', 'detail', `site_id IN (${ids}) AND detail IS NOT NULL`),
    breaks('plan_sessions', 'body', `site_id IN (${ids}) AND body IS NOT NULL`),
    breaks('plan_reviews', 'body', `site_id IN (${ids})`),
    breaks('mail_drafts', 'text', `written_by = ${q(AGENT)}`),
  );
  mailBodies.push(...bodies);
}

// ---------- Round 2: growth on autopilot with proof (link building, AI answers, Google ranks, backlink history)
// ShipKit's agent has been at work for five weeks, so the pages that show its work have something to show: link targets in
// every status, three weekly AI answer checks with a rising mention rate, 30 days of Google ranks that agree with the
// Keywords table, and four weekly backlink snapshots. Each row is shaped as the Worker writes it (migrations 0100 link_targets,
// 0041 and 0079 and 0101 ai_*, 0040 and 0068 ranks, 0037 research). Every row goes away with the site's other rows on a reseed.
// Own random sequence and no rand() above: every row before this block stays the same.
{
  const DAY_MS = DAY;
  const AGENT_NAME = 'growth-agent';
  const SITE = shipkit;
  const SITE_HOST = 'shipkit.example.com';
  const nlq = (v) => (typeof v === 'string' ? v.replace(/\n/g, '\\n') : v);
  const sha = (text) => createHash('sha256').update(text).digest('hex');
  const mid = (d, h = 9, m = 0) => Date.parse(`${day(now - d * DAY_MS)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
  const hostOf = (url) => new URL(url).host.replace(/^www\./, '');

  // ----- link building: pages the agent wants a link from, and where each pitch stands (pro/worker/links.ts)
  // The owner sends the pitches from their own inbox. Two are drafted and wait for that (Needs you), one is answered and waits for
  // a reply, one link is live and was seen on its page 2 days ago, one author declined.
  {
    const link = (url, o) => {
      const history = o.history.map(([ago, status, actor, note]) => [mid(ago, 10, 15), status, actor, note]);
      const last = history.at(-1);
      insert('link_targets', {
        site_id: SITE, url, domain: hostOf(url), title: o.title, kind: o.kind, status: o.status, status_at: last[0], found_via: o.via, found_for: o.for,
        competitors: JSON.stringify(o.competitors ?? []), contact: o.contact ?? null, angle: o.angle, draft: nlq(o.draft ?? null), link_url: o.link_url ?? null, rel: o.rel ?? null,
        authority: o.authority ?? null, authority_source: o.authority === undefined ? null : 'Domain rating from a backlink tool', price_minor: o.price ?? null, price_currency: o.price ? 'USD' : null,
        follow_up_on: o.follow_up_in === undefined ? null : day(now + o.follow_up_in * DAY_MS), follow_ups: o.follow_ups ?? 0, checked_at: o.checked_ago === undefined ? null : mid(o.checked_ago, 8, 40),
        history: JSON.stringify(history), actor: AGENT_NAME, created_at: history[0][0], updated_at: Math.max(last[0], o.checked_ago === undefined ? 0 : mid(o.checked_ago, 8, 40)),
      });
    };
    const ME = 'owner';
    link('https://indiestack-weekly.example.com/best-saas-starter-kits', {
      title: 'The best SaaS starter kits for 2026', kind: 'list', status: 'found', via: 'serp', for: 'nextjs saas boilerplate', competitors: ['LaunchFast', 'ShipFast'], authority: 48,
      contact: 'Contact form: https://indiestack-weekly.example.com/contact',
      angle: 'The list names LaunchFast and ShipFast and asks every kit to have a live demo and billing set up. ShipKit has both and is not on it.',
      history: [[3, 'found', AGENT_NAME, 'In the top 10 for "nextjs saas boilerplate"']],
    });
    link('https://devtools-digest.example.com/resources/launch-checklists', {
      title: 'Launch checklists for solo founders', kind: 'resource', status: 'found', via: 'competitor_links', for: 'launch on product hunt', competitors: ['LaunchFast'], authority: 37,
      contact: 'Submit a resource: https://devtools-digest.example.com/submit',
      angle: 'It links LaunchFast\'s launch checklist and no other kit. ShipKit\'s Product Hunt guide covers the same ground with a day-by-day plan.',
      history: [[1, 'found', AGENT_NAME, 'Links a competitor, found in its backlinks']],
    });
    link('https://makers-journal.example.com/guides/first-100-customers', {
      title: 'How to get your first 100 customers', kind: 'mention', status: 'drafted', via: 'mention', for: 'how to get first customers for saas', authority: 44,
      contact: 'Editor: Dana Whitfield, dana@makers-journal.example.com', link_url: 'https://shipkit.example.com/blog/how-to-get-first-customers',
      angle: 'The guide names ShipKit in its tools list without a link, so readers cannot reach the site.',
      draft: `Hi Dana,\n\nYour guide on getting the first 100 customers names ShipKit in the tools list. Thank you. The mention has no link, so readers cannot reach us from it.\n\nCould you link the name to https://shipkit.example.com/? If you want a page for the guide's topic, https://shipkit.example.com/blog/how-to-get-first-customers lists the ten steps we used for ShipKit's own first 100.\n\nThanks,\nAlex`,
      history: [[4, 'found', AGENT_NAME, 'Names ShipKit with no link'], [1, 'drafted', AGENT_NAME, 'Pitch written, waiting for the owner to send it']],
    });
    link('https://launchpad-list.example.com/tools/saas-boilerplates', {
      title: 'SaaS boilerplates worth paying for', kind: 'list', status: 'drafted', via: 'ai_answer', for: 'Alternatives to LaunchFast', competitors: ['LaunchFast', 'ShipFast', 'Supastarter'], authority: 41,
      contact: 'Submit form: https://launchpad-list.example.com/submit', link_url: 'https://shipkit.example.com/templates/saas-starter',
      angle: 'An AI answer to "Alternatives to LaunchFast" cites this page. It lists three kits and not ShipKit.',
      draft: `Hi,\n\nYour list of SaaS boilerplates names LaunchFast, ShipFast and Supastarter. ShipKit fits it: Next.js, billing through Stripe and Dodo Payments, auth, and a live demo you can click through without signing up.\n\nDemo: https://shipkit.example.com/templates/saas-starter\nLicenses start at $49.\n\nWould you add it? I can send screenshots or a trial account.\n\nAlex`,
      history: [[2, 'found', AGENT_NAME, 'Cited in an AI answer for "Alternatives to LaunchFast"'], [1, 'drafted', AGENT_NAME, 'Pitch written, waiting for the owner to send it']],
    });
    link('https://indie-founders.example.com/resources/pricing-page-teardowns', {
      title: 'Pricing page teardowns', kind: 'resource', status: 'sent', via: 'serp', for: 'saas pricing page examples', competitors: ['ShipFast'], authority: 35,
      contact: 'Editor: Priya Raman, priya@indie-founders.example.com', link_url: 'https://shipkit.example.com/pricing',
      angle: 'The teardowns collect pricing pages founders can copy. ShipKit\'s pricing page changed from $79 to $99 and the numbers behind it are public.',
      draft: `Hi Priya,\n\nYour pricing page teardowns are the best list I found for the search "saas pricing page examples". ShipKit's pricing page moved from $79 to $99 a month last month, and revenue per visitor went up after it. I wrote up what we changed and what we measured: https://shipkit.example.com/blog/saas-pricing-page-examples\n\nIt could be a short entry in your list, if it fits.\n\nThanks,\nAlex`,
      follow_up_in: 2,
      history: [[9, 'found', AGENT_NAME, 'In the top 10 for "saas pricing page examples"'], [8, 'drafted', AGENT_NAME, 'Pitch written'], [6, 'sent', ME, 'Sent from my inbox']],
    });
    link('https://builders-newsletter.example.com/write-for-us', {
      title: 'Write for Builders Weekly', kind: 'guest_post', status: 'replied', via: 'manual', for: 'how to get first customers for saas', authority: 53,
      contact: 'Editor: Jonas Meier, jonas@builders-newsletter.example.com', link_url: 'https://shipkit.example.com/',
      angle: 'They take one guest post a month from founders. A post on pricing a SaaS starter kit would link ShipKit twice.',
      draft: `Hi Jonas,\n\nI run ShipKit, a SaaS starter kit. I would like to write one post for Builders Weekly: how we moved the Pro plan from $79 to $99 and what happened to revenue per visitor, with the numbers. About 900 words, no sales pitch.\n\nWould that fit your guest post slots?\n\nAlex`,
      history: [[12, 'found', ME, 'Found on their write-for-us page'], [11, 'drafted', AGENT_NAME, 'Pitch written'], [9, 'sent', ME, 'Sent from my inbox'], [2, 'replied', ME, 'Jonas replied: the next free slot is Dec 18, send a draft by Dec 11']],
    });
    link('https://stackpicks.example.com/tools/saas-starters', {
      title: 'SaaS starter picks', kind: 'list', status: 'live', via: 'serp', for: 'nextjs saas boilerplate', competitors: ['LaunchFast', 'ShipFast'], authority: 52,
      contact: 'Contact form: https://stackpicks.example.com/contact', link_url: 'https://shipkit.example.com/', rel: 'follow', checked_ago: 2,
      angle: 'The list names two kits and had no entry for ShipKit.',
      draft: `Hi,\n\nYour SaaS starter picks list names LaunchFast and ShipFast. ShipKit is the third kit I would put next to them: Next.js, Stripe and Dodo Payments billing, auth, and a live demo at https://shipkit.example.com/templates/saas-starter.\n\nWould you add it?\n\nAlex`,
      history: [[26, 'found', AGENT_NAME, 'In the top 10 for "nextjs saas boilerplate"'], [25, 'drafted', AGENT_NAME, 'Pitch written'], [24, 'sent', ME, 'Sent from my inbox'], [17, 'replied', ME, 'They will add it after the next update'], [12, 'live', AGENT_NAME, 'link seen on the page'], [2, 'live', AGENT_NAME, 'link seen on the page']],
    });
    link('https://oldschool-seo.example.com/best-saas-tools', {
      title: 'Best SaaS tools, updated yearly', kind: 'list', status: 'declined', via: 'serp', for: 'stripe vs paddle', competitors: ['LaunchFast'], authority: 61, price: 15_000,
      contact: 'Contact form: https://oldschool-seo.example.com/advertise',
      angle: 'It ranks 7 for "stripe vs paddle" and lists kits, but takes paid placements only.',
      draft: `Hi,\n\nYour best SaaS tools list ranks for "stripe vs paddle". ShipKit would fit next to the kits it already lists. Is there a way to be included without a paid placement?\n\nAlex`,
      history: [[22, 'found', AGENT_NAME, 'Ranks 7 for "stripe vs paddle"'], [21, 'drafted', AGENT_NAME, 'Pitch written'], [20, 'sent', ME, 'Sent from my inbox'], [14, 'declined', ME, 'They only list paid placements and asked $150. We do not buy links.']],
    });
    late.push(`UPDATE link_targets SET draft = replace(draft, '\\n', char(10)) WHERE site_id = ${q(SITE)} AND draft IS NOT NULL;`);
  }

  // ----- AI answers: three weekly checks of the saved prompts on four engines (pro/worker/ai-visibility.ts answerRow)
  const AI = (() => {
    const PROMPTS = [
      ['What is a good tool to track SaaS revenue by marketing source?', 'For tracking SaaS revenue by marketing source, the usual picks are', ['Plausible', 'Baremetrics'], '/features', 'saas revenue by marketing source tool'],
      ['Best analytics for indie hackers who sell through Stripe', 'Indie hackers who sell through Stripe usually look at', ['Plausible', 'Fathom', 'Baremetrics'], '/features', 'best analytics indie hackers stripe'],
      ['How do I see which blog post brings paying customers?', 'To see which blog post brings paying customers, founders usually use', ['Plausible'], '/blog/how-to-get-first-customers', 'which blog post brings paying customers'],
      ['Alternatives to LaunchFast', 'People looking for alternatives to LaunchFast usually compare', ['ShipFast', 'Supastarter'], '/vs/launchfast', 'launchfast alternatives'],
      ['How to get the first 100 customers for a SaaS', 'For the first 100 customers of a SaaS, the advice usually points to', ['Indie Hackers', 'Y Combinator'], '/blog/how-to-get-first-customers', 'first 100 customers saas'],
      ['Stripe vs Paddle for a solo founder', 'For a solo founder choosing between Stripe and Paddle, the answers usually name', ['Lemon Squeezy', 'Paddle'], '/blog/stripe-vs-paddle-for-indie-saas', 'stripe vs paddle solo founder'],
      ['Which SaaS pricing pages are worth copying?', 'Pricing pages worth copying usually come from', ['Linear', 'Notion'], '/blog/saas-pricing-page-examples', 'saas pricing pages worth copying'],
    ].map(([prompt, intro, competitors, page, search]) => ({ prompt, intro, competitors, page, search, id: sha(prompt.toLowerCase()).slice(0, 12) }));
    // Engines in the order that the first k of them name ShipKit: Perplexity cites sources most, Gemini least.
    const ENGINES = [
      ['perplexity', 'Perplexity', 'sonar', 9_000], ['openai', 'OpenAI API', 'gpt-6-luna', 21_000], ['anthropic', 'Anthropic API', 'claude-haiku-5-5', 17_000], ['gemini', 'Gemini API', 'gemini-3.8-flash', 6_000],
    ];
    // How many of the 4 engines name ShipKit, per prompt, in the checks 15, 8 and 1 days ago: 7, 10 and 13 of 28 answers. The
    // second prompt-by-prompt story: "How do I see which blog post brings paying customers?" named ShipKit on 3 engines twice
    // and on none in the last check, a miss to hand to the agent.
    const NAMED = [[1, 2, 3], [0, 1, 2], [3, 3, 0], [2, 2, 3], [1, 1, 2], [0, 0, 1], [0, 1, 2]];
    const CHECKS = [15, 8, 1];
    const DOMAIN_OF = {
      Plausible: 'plausible.io', Baremetrics: 'baremetrics.com', Fathom: 'usefathom.com', ShipFast: 'shipfa.st', Supastarter: 'supastarter.dev', 'Indie Hackers': 'indiehackers.com',
      'Y Combinator': 'ycombinator.com', 'Lemon Squeezy': 'lemonsqueezy.com', Paddle: 'paddle.com', Linear: 'linear.app', Notion: 'notion.so',
    };
    const rows = [];
    CHECKS.forEach((ago, week) => {
      const dayText = day(now - ago * DAY_MS);
      PROMPTS.forEach((p, pi) => {
        ENGINES.forEach(([engine, label, model, cost], ei) => {
          const mentioned = ei < NAMED[pi][week];
          const names = [...p.competitors];
          if (mentioned) names.splice((pi + ei) % (names.length + 1), 0, 'ShipKit');
          const text = `${p.intro} ${names.join(', ')}.${mentioned ? ' ShipKit is the one that ties each sale to the page or channel behind it.' : ''}`;
          const cites = mentioned && (engine === 'perplexity' || engine === 'gemini' || (pi + ei) % 2 === 0);
          const urls = [...(cites ? [`https://${SITE_HOST}${p.page}`] : []), ...p.competitors.filter((c, k) => (k + ei + week) % 2 === 0 || k === 0).map((c) => `https://${DOMAIN_OF[c]}/`), ...((pi === 1 || pi === 5) && ei % 2 === 0 ? ['https://www.reddit.com/r/SaaS/'] : [])];
          const mentions = names.map((name, k) => ({ name, kind: name === 'ShipKit' ? 'brand' : 'competitor', position: k + 1, count: name === 'ShipKit' ? 2 : 1 }));
          const at = Date.parse(`${dayText}T06:00:00Z`) + (pi * 4 + ei) * 90_000;
          rows.push({
            day: dayText, surface: label, prompt: p.prompt, sample: 0, prompt_id: p.id, checked_at: at, measured: 1, mentioned: mentioned ? 1 : 0,
            rank_position: mentioned ? names.indexOf('ShipKit') + 1 : null, cited_urls: JSON.stringify(urls), domain_cited: cites ? 1 : 0, competitors: JSON.stringify(p.competitors),
            factual_errors: '[]', model_label: model, signed_in: null, country: null, language: null, excerpt: text, reason: null, actor: 'ai-runner', updated_at: at, engine,
            mentions: JSON.stringify(mentions), cited_domains: JSON.stringify([...new Set(urls.map(hostOf))]), cost_micro: cost, aio_present: null, answer_text: text,
            sentiment: null, sentiment_reason: null, sentiment_at: null,
            queries: JSON.stringify([p.search, `${p.search} ${new Date(at).getUTCFullYear()}`]),
          });
        });
      });
    });
    return { PROMPTS, ENGINES, rows, CHECKS, NAMED };
  })();
  const created22 = mid(22, 9);
  for (const p of AI.PROMPTS) insert('ai_prompts', { site_id: SITE, id: p.id, prompt: p.prompt, created_at: created22 });
  insert('ai_settings', {
    site_id: SITE, brands: JSON.stringify(['ShipKit']), competitors: JSON.stringify([...new Set(AI.PROMPTS.flatMap((p) => p.competitors)), 'LaunchFast']),
    engines: JSON.stringify(Object.fromEntries(AI.ENGINES.map(([id, , model]) => [id, { enabled: true, model }]))), monthly_cap_micro: 20_000_000, errors: '{}', updated_at: created22,
    sentiment_per_day: 0, schedule: 'smart', done_day: day(now),
  });
  for (const r of AI.rows) insert('ai_answers', { site_id: SITE, ...r });
  // The hourly AI counts production keeps in cron_state (pro/worker/growth.ts refreshAiDaily): one row per site with
  // [day, checks, mentioned, cited] per UTC day, and the run row whose time is the counts' counted_at. Without them the
  // Brief's reach row would fall back to the pushed panel (Dec 1) while the AI answers page leads with the newest check.
  {
    const days = new Map();
    for (const r of AI.rows) {
      const d = days.get(r.day) ?? [r.day, 0, 0, 0];
      d[1] += 1;
      d[2] += r.mentioned;
      d[3] += r.domain_cited;
      days.set(r.day, d);
    }
    const counted = [...days.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    out.push(`DELETE FROM cron_state WHERE key >= 'ai_daily:demo' AND key < 'ai_daily:demp';`);
    out.push(`INSERT OR REPLACE INTO cron_state (key, value, at) VALUES (${q(`ai_daily:${SITE}`)}, ${q(JSON.stringify(counted))}, ${now});`);
    out.push(`INSERT OR REPLACE INTO cron_state (key, value, at) VALUES ('ai_daily', ${q(day(now))}, ${now});`);
  }
  {
    const spend = new Map();
    for (const r of AI.rows) {
      const key = `${r.day.slice(0, 7)}|${r.engine}`;
      const e = spend.get(key) ?? { spent_micro: 0, checks: 0, searches: 0 };
      e.spent_micro += r.cost_micro;
      e.checks += 1;
      e.searches += JSON.parse(r.queries).length;
      spend.set(key, e);
    }
    for (const [key, e] of spend) insert('ai_spend', { site_id: SITE, month: key.split('|')[0], engine: key.split('|')[1], ...e });
  }

  // ----- Google ranks: one row per tracked keyword and day for the last 30 days (pro/worker/dataforseo.ts), ending at the
  // positions the Keywords table shows (the targets' latest SERP check, 3 days ago, and no change since).
  {
    const targets = seoParts.meta.targets;
    // Where each ranking keyword stood 29 days ago. Keywords with no SERP position stay out of the first 20 results.
    const START = { shipkit: 1, 'shipkit pricing': 1, 'shipkit alternative': 7, 'seo for saas': 13, 'how to get first customers for saas': 9, 'saas pricing page examples': 10, 'launch on product hunt': 8, 'stripe vs paddle': 5, 'saas landing page checklist': 6, 'nextjs saas boilerplate': 7 };
    let s = 77;
    const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const POOL = ['ahrefs.com', 'reddit.com', 'stripe.com', 'indiehackers.com', 'producthunt.com', 'backlinko.com', 'baremetrics.com', 'semrush.com', 'medium.com', 'dev.to', 'hubspot.com', 'paddle.com', 'lemonsqueezy.com', 'vercel.com'];
    // Pages from the link targets that hold a top 10 place for a tracked keyword, so Links can offer them as candidates.
    const EXTRA = {
      'nextjs saas boilerplate': [[3, 'indiestack-weekly.example.com', '/best-saas-starter-kits'], [5, 'stackpicks.example.com', '/tools/saas-starters']],
      'launch on product hunt': [[6, 'devtools-digest.example.com', '/resources/launch-checklists']],
      'how to get first customers for saas': [[4, 'makers-journal.example.com', '/guides/first-100-customers']],
      'saas pricing page examples': [[5, 'indie-founders.example.com', '/resources/pricing-page-teardowns']],
      'stripe vs paddle': [[7, 'oldschool-seo.example.com', '/best-saas-tools']],
    };
    const slug = (t) => t.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const DAYS = 30;
    const months = new Map();
    insert('rank_settings', { site_id: SITE, enabled: 1, location_code: 2840, language_code: 'en', device: 'desktop', depth: 20, ai_overview: 1, monthly_cap_micros: 5_000_000, last_error: null, last_error_at: null, done_day: day(now) });
    targets.forEach((t, k) => {
      insert('rank_keywords', { site_id: SITE, keyword: t.term, created_at: mid(DAYS, 7) });
      const end = t.serp.selfPosition;
      const start = end === null ? null : (START[t.term] ?? end);
      const owned = t.role === 'brand';
      const aio = t.serp.aiOverview ? 1 : 0;
      const features = JSON.stringify({
        types: [...(t.serp.aiOverview ? ['ai_overview'] : []), ...(t.serp.peopleAlsoAsk ? ['people_also_ask'] : []), 'related_searches', ...(t.serp.sponsored ? ['paid'] : []), ...(t.serp.video ? ['video'] : [])].sort(),
        snippet: t.term === 'stripe vs paddle' ? 'stripe.com' : null, paa: t.serp.peopleAlsoAsk ? [`How does ${t.term} work?`, `Is ${t.term} worth it?`] : [],
      });
      for (let i = 0; i < DAYS; i++) {
        const d = day(now - (DAYS - 1 - i) * DAY_MS);
        let pos = null;
        if (end !== null) {
          const flat = i >= DAYS - 4 ? 1 : Math.min(1, i / (DAYS - 5));
          const jitter = owned || i >= DAYS - 4 || i === 0 ? 0 : Math.round((r() - 0.5) * 1.6);
          pos = Math.max(1, Math.round(start + (end - start) * flat) + jitter);
          if (i >= DAYS - 4) pos = end;
        } else r();
        // The first 10 organic results: the site at its place when it is in them, the other pages around it.
        const top = [];
        const taken = new Set(pos !== null && pos <= 10 ? [pos] : []);
        for (const [rank, host, path] of EXTRA[t.term] ?? []) {
          let at = rank;
          while (taken.has(at) && at < 10) at++;
          if (!taken.has(at)) (taken.add(at), top.push([at, host, `https://${host}${path}`]));
        }
        if (pos !== null && pos <= 10) top.push([pos, SITE_HOST, `https://${SITE_HOST}${t.page ?? '/'}`]);
        for (let rank = 1, n = 0; rank <= 10; rank++) {
          if (taken.has(rank)) continue;
          const host = POOL[(k * 3 + n++) % POOL.length];
          top.push([rank, host, `https://${host}/${slug(t.term)}`]);
        }
        top.sort((a, b) => a[0] - b[0]);
        insert('ranks', {
          site_id: SITE, keyword: t.term, day: d, position: pos, url: pos === null ? null : `https://${SITE_HOST}${t.page ?? '/'}`, aio, aio_cited: aio && t.serp.aiOverviewCitesUs ? 1 : 0,
          serp_top: JSON.stringify(top), serp_features: features,
        });
        months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1);
      }
    });
    // What the checks cost: about $0.0018 each, a search and an AI Overview.
    for (const [month, tasks] of months) insert('dfs_spend', { site_id: SITE, month, micros: tasks * 1800, calls: tasks, post_micros: tasks * 1800, post_tasks: tasks });
  }

  // ----- research log (pro/worker/agent-memory.ts): the weekly backlink snapshots, and what each AI answers check found
  {
    const rid8 = (label) => sha(`founderdata-demo:research:${label}`).slice(0, 8);
    BACKLINK_HISTORY.forEach((b, i) => {
      const prev = BACKLINK_HISTORY[i - 1];
      const at = Date.parse(`${b.date}T09:00:00Z`);
      insert('research', {
        site_id: SITE, created_at: at, id: rid8(`backlinks:${b.date}`), kind: 'backlinks',
        title: `Backlinks: domain rating ${b.domainRating}, ${b.backlinks.toLocaleString('en-US')} backlinks from ${b.linkingWebsites} websites`,
        body: prev
          ? `Domain rating ${b.domainRating} (${b.domainRating - prev.domainRating >= 0 ? '+' : ''}${b.domainRating - prev.domainRating} in a week). ${b.backlinks.toLocaleString('en-US')} backlinks, ${b.backlinks - prev.backlinks} more. ${b.linkingWebsites} linking websites, ${b.linkingWebsites - prev.linkingWebsites} more.`
          : `First snapshot. Domain rating ${b.domainRating}, ${b.backlinks.toLocaleString('en-US')} backlinks from ${b.linkingWebsites} linking websites.`,
        urls: '[]', cost_minor: null, cost_currency: null, actor: AGENT_NAME, tags: JSON.stringify(['backlinks', 'weekly']), valid_until: at + 7 * DAY_MS, idempotency_key: `backlinks:${b.date}`,
      });
    });
    AI.CHECKS.forEach((ago, week) => {
      const rows = AI.rows.filter((x) => x.day === day(now - ago * DAY_MS));
      const named = rows.filter((x) => x.mentioned).length;
      const lost = week ? AI.PROMPTS.filter((p, pi) => AI.NAMED[pi][week - 1] > 0 && AI.NAMED[pi][week] === 0) : [];
      const at = Date.parse(`${day(now - ago * DAY_MS)}T07:30:00Z`);
      insert('research', {
        site_id: SITE, created_at: at, id: rid8(`ai:${ago}`), kind: 'ai_answers',
        title: `AI answers: ShipKit named in ${named} of ${rows.length} answers (${Math.round((named / rows.length) * 100)}%)`,
        body: `${AI.PROMPTS.length} saved prompts on ${AI.ENGINES.length} engines. ${lost.length ? `Stopped naming ShipKit on every engine: "${lost[0].prompt}".` : 'No prompt stopped naming ShipKit since the last check.'}`,
        urls: '[]', cost_minor: Math.round(rows.reduce((a, x) => a + x.cost_micro, 0) / 10_000), cost_currency: 'USD', actor: AGENT_NAME, tags: JSON.stringify(['ai-visibility', 'weekly']), valid_until: at + 7 * DAY_MS, idempotency_key: `ai:${day(at)}`,
      });
    });
  }
}

// Nothing a product records lies in the future: the last visits of the 60 days run a few minutes past `now`.
flushInserts();
late.push(`UPDATE events SET ts = ${now} WHERE site_id IN (${ids}) AND ts > ${now};`);
out.push(...late);
// ShipKit records visits (People and recordings). After the flush: the sites row is one of the rows it writes.
out.push(`UPDATE sites SET record_visits = 1, record_on_at = ${now - 30 * DAY} WHERE id = ${q(shipkit)};`);
// The snapshot parts go in after the rows above: each is one row, its text appended in chunks under the statement limit.
for (const [part, value] of Object.entries(seoParts)) {
  const text = JSON.stringify(value);
  const chunks = text.match(/[\s\S]{1,60000}/g);
  out.push(`INSERT INTO seo_snapshots (site_id, part, json, pushed_at) VALUES (${q(shipkit)}, ${q(part)}, ${q(chunks[0])}, ${now});`);
  for (const c of chunks.slice(1)) out.push(`UPDATE seo_snapshots SET json = json || ${q(c)} WHERE site_id = ${q(shipkit)} AND part = ${q(part)};`);
}
mkdirSync('.wrangler', { recursive: true });
writeFileSync('.wrangler/seed.sql', out.join('\n'));
console.log(`Wrote .wrangler/seed.sql (${out.length} statements, ${payN + stripeN} web payments, ${txN} App Store transactions)`);

// The mail bodies live in R2, not in D1 (pro/worker/mail/store.ts bodyKey). With the MAIL_BUCKET binding in the wrangler
// config, put them in its local bucket, so Needs you and the Inbox show what the buyers wrote. Without it, the threads
// show their one-line snippet and no text.
{
  // Run from another folder (the tests do), there is no config: nothing to put.
  const file = existsSync('wrangler.local.jsonc') ? 'wrangler.local.jsonc' : 'wrangler.jsonc';
  const binding = existsSync(file) ? /\{[^{}]*"binding"\s*:\s*"MAIL_BUCKET"[^{}]*\}/.exec(readFileSync(file, 'utf8'))?.[0] : null;
  const bucket = binding && /"bucket_name"\s*:\s*"([^"]+)"/.exec(binding)?.[1];
  if (!bucket) {
    if (existsSync(file)) console.log('No MAIL_BUCKET in the wrangler config: the seeded mail has no message text (npm run setup -- --mail adds the bucket).');
  } else {
    const dir = '.wrangler/seed-mail';
    mkdirSync(dir, { recursive: true });
    const list = mailBodies.map((b, i) => {
      writeFileSync(`${dir}/${i}.json`, b.json);
      return { key: b.key, file: `${dir}/${i}.json` };
    });
    writeFileSync(`${dir}/list.json`, JSON.stringify(list));
    const bin = path.join(path.dirname(createRequire(import.meta.url).resolve('wrangler/package.json')), 'bin/wrangler.js');
    const r = spawnSync(process.execPath, [bin, 'r2', 'bulk', 'put', bucket, '--filename', `${dir}/list.json`, '--content-type', 'application/json', '--local', '--config', file], { stdio: 'pipe', encoding: 'utf8' });
    console.log(r.status === 0 ? `Put ${list.length} mail bodies in the local ${bucket} bucket.` : `Could not put the mail bodies in ${bucket}: ${(r.stderr || r.stdout).trim().split('\n').pop()}`);
  }
}

