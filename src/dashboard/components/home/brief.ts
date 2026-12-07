// The Brief's words and lists, as plain functions over GET /api/home and GET /api/v1/setup, so test/brief.test.ts
// covers them without a browser. The components live next to this file (Brief*.tsx).
//
// FounderData Pro plugs into the Brief through ProSlots (pages/Home.tsx): `briefLastNight`, `briefReach`,
// `briefNeedsYou`, `briefChanges`, `briefAgent` and `handToAgent`. Their props are the types below, so a change here
// fails Pro's typecheck instead of its screen. Every card header is one link to its page: Pro's cards use
// CardHeaderLink (components/home/CardHeaderLink.tsx) for it.

import type { SetupState, Step } from '../../../shared/setup-steps';
import { isPro } from '../../lib/pro';
import { currencyDecimals, fmtMoney, fmtNumber } from '../../lib/format';
import type { HomeData, NextAction, SiteRow } from './types';
import type { GrowthData } from '../../../shared/growth';
import { brokenReason, freshnessText, lateFor, productHealth, type ProductHealth } from '../shell/health';

// ---------------------------------------------------------------------------------------------------------------------
// Items: one row of Needs you or What changed

/**
 * The severity of an item (docs/DESIGN.md, "Severity"). Needs you holds the first three, in this order:
 * - broken: data stopped arriving past the product's normal gap, payments or webhooks failing, an error hitting paying
 *   customers, the write cap (red).
 * - money: revenue at risk: a declined card, a refund ask, failed renewals, a decision that spends money (teal).
 * - waits: replies and other decisions only the owner makes (neutral).
 * What changed adds:
 * - down, up: a measured move against the period before (a first sale is `up`).
 * - idea: a next action computed once a day, with an estimate.
 * - agent: what an agent logged (changes and their verdicts).
 */
export type BriefTone = 'broken' | 'money' | 'waits' | 'down' | 'up' | 'idea' | 'agent';

/** A product an item is about, for the favicon and the group's list of links. */
export interface BriefPlace {
  id: string;
  name: string;
  href: string;
}

/**
 * One row of Needs you or What changed. Pro's `briefChanges` slot hands rows of this shape to `onItems`, and they rank
 * with core's by `stake`.
 */
export interface BriefItem {
  /** Stable across loads: kind plus site ids. Pro's hand-to-agent status keys on it. */
  id: string;
  /** The attention or action kind ('quiet', 'seo_decay', ...), 'revenue_move', 'verdict', 'changes', 'setup', or Pro's own. */
  kind: string;
  tone: BriefTone;
  places: BriefPlace[];
  /** One line, no final period. */
  title: string;
  /** One line of measured numbers under the title. */
  evidence: string;
  /** More words behind "Evidence": the server's other sentences, how a worth was estimated. */
  detail?: string;
  /** What Open opens: a dashboard path. */
  href: string;
  /** Money at stake per month, in minor units of the reporting currency. 0 ranks by tone after every item with money. */
  stake: number;
  /** The chip on the right: "$1,240 a month", "+$8,200", "140 clicks". */
  worth?: string;
  /** The worth is an estimate (a next action), so the chip says "about". */
  estimate?: boolean;
}

/**
 * Slot `briefLastNight`: the agent card right under the headline (round 2, decision 1), above the vitals and, on a
 * phone, before Needs you. Pro draws "Last night": Did (one line per product), Result (one measured number, or "measuring
 * until Dec 9"), the Needs you count, and Tonight (the next planned work); its header links to /plan. Core's fallback
 * (BriefSide LastNight) is a compact card that says whether a coding agent is connected over MCP. When a Pro build has
 * this slot, the right column's `briefAgent` panel is not drawn, so the agent shows once.
 *
 * Height budget (round 3, decision 3): the headline, this card, the vitals and the reach row all fit on the first
 * screen. Core's parts measured with six reach cells: the card starts at 319 px from the top at 1440x900 and 312 px
 * at 1100x800, and the vitals and reach under it take 272 px and 333 px (reach is one row from xl, three by two below).
 * So the card may be about 300 px tall at 1440 and about 155 px at 1100: one line per part there (Did as names, the
 * newest Result, the count, Tonight). On a phone it may grow: the card wraps every line in full, and reach follows it.
 * Pro's card, measured with the demo data on Dec 5, 2026: 238 px at 1440x900 (reach row ends at 829) and 152 px at
 * 1100x800 (reach row ends at 797).
 */
export interface BriefLastNightProps {
  sites: SiteRow[];
  /** The app's period (`?period=`), for the links it carries and the window a result is read over. */
  period: string;
  setup: SetupState | null;
  /** The read-only viewer login: no actions. */
  viewer: boolean;
  /** The headline's counts (broken, waiting), or null while the queue has not answered. Optional: Pro may count itself. */
  needs?: { broken: number; waiting: number } | null;
}

/**
 * Slot `briefReach`: one row under the four vitals with reach next to money (round 2, decision 1): Google clicks,
 * average position, AI answers that name you, linking sites, and App Store top-10 keywords for apps. Each with its
 * change against the period before, and only the ones with data. Core has none of these numbers in GET /api/home, so
 * its fallback is nothing; the slot renders nothing too when no product has any of them. Draw the cells with ReachStrip
 * (components/home/ReachStrip.tsx): its grid never leaves one tile alone on a row, and it keeps the row low enough for
 * the first screen at 1440x900 and 1100x800 (round 3, decision 3). On a phone the Brief puts the row right after the
 * agent's card.
 */
export interface BriefReachProps {
  sites: SiteRow[];
  period: string;
  /** GET /api/home as the Brief has it, for the period's bounds and the reporting currency and timezone. */
  data: HomeData;
  /**
   * Optional (round 3, decision 3): the headline's reach sentence, from the numbers the row shows, so the two agree.
   * The Brief writes one itself from GET /api/home/growth (reachSentence below); a slot that calls this replaces it.
   * Call it with one or two short sentences that state their basis ("Google sent 21% more clicks, and AI answers named
   * you in 9 of 19 answers on Dec 1."), or with null to keep reach out of the headline. Never call it with a rate
   * that the row beside it does not show.
   */
  onSentence?: (sentence: string | null) => void;
}

const TONE_RANK: Record<BriefTone, number> = { broken: 0, money: 1, waits: 2, down: 3, idea: 4, up: 5, agent: 6 };

/** What changed: most money at stake first; without money, broken before falling before good news. */
export function rankItems(items: BriefItem[]): BriefItem[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => b.it.stake - a.it.stake || TONE_RANK[a.it.tone] - TONE_RANK[b.it.tone] || a.i - b.i)
    .map(({ it }) => it);
}

/**
 * What changed, core's rows and Pro's together, ranked. Pro's plan count (`kind: 'changes'`) counts every change its
 * agent made from the plans, so when Pro sends one, core's own count of chart notes (`changes:7d`) is dropped: two
 * counts of one thing over two windows would disagree on the same card.
 */
export function mergeChanges(core: BriefItem[], pro: BriefItem[]): BriefItem[] {
  const proCounts = pro.some((it) => it.kind === 'changes');
  return rankItems([...(proCounts ? core.filter((it) => it.id !== 'changes:7d') : core), ...pro]);
}

/**
 * Needs you: broken, then money, then waits (decision 1 of the redesign's fix round), and within a tone the most money
 * at stake first, then the order the list came in. Pro's queue sorts with this too, so the Brief card and the full page
 * agree.
 */
export function sortNeeds<T extends Pick<BriefItem, 'tone' | 'stake'>>(items: T[]): T[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => TONE_RANK[a.it.tone] - TONE_RANK[b.it.tone] || b.it.stake - a.it.stake || a.i - b.i)
    .map(({ it }) => it);
}

/**
 * Whether an item has something an agent can do: a break, money at risk, a drop, an idea, a wait. Good news and the
 * agent's own log have nothing to hand over, so they get no Hand to agent (decision 5).
 */
export const agentCanHelp = (item: Pick<BriefItem, 'tone'>) => item.tone !== 'up' && item.tone !== 'agent';

// ---------------------------------------------------------------------------------------------------------------------
// Small words

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** "three", or "12" from 11 up. */
export const countWord = (n: number) => (n >= 0 && n < NUMBER_WORDS.length ? NUMBER_WORDS[n] : fmtNumber(n));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "ShipKit, Habitly and Tabsaver". */
export const andList = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** "$15K": compact, for chips. */
export const wholeMoney = (minor: number, currency: string) => fmtMoney(minor, currency, currencyDecimals(currency), true);
/** "$25,291": whole units, never compact, for sentences. */
export function fullMoney(minor: number, currency: string): string {
  const major = minor / 10 ** currencyDecimals(currency);
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(major);
  } catch {
    return `${fmtNumber(Math.round(major))} ${currency}`;
  }
}

/** The reporting currency: the server's, else the largest one in the period, else the first site's. */
export function mainCurrency(data: HomeData): string {
  const byAmount = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0];
  return data.currency ?? byAmount(data.totals.current.revenue) ?? byAmount(data.totals.previous.revenue) ?? data.sites[0]?.currency ?? 'USD';
}

/** Days the period covers, at least one. */
export const periodDays = (data: HomeData) => Math.max(1, Math.round((data.range.to - data.range.from) / 86_400_000));

/** A change in percent, rounded half away from zero; null without a base. */
export function pctChange(cur: number, prev: number): number | null {
  if (prev <= 0) return null;
  const p = ((cur - prev) / prev) * 100;
  return Math.sign(p) * Math.round(Math.abs(p));
}

/** ", up 166%", ", down 12%", ", about the same as before", or "" without a base. */
function changeWords(cur: number, prev: number): string {
  const p = pctChange(cur, prev);
  if (p === null) return '';
  if (p === 0) return ', the same as before';
  return p > 0 ? `, up ${fmtNumber(p)}%` : `, down ${fmtNumber(-p)}%`;
}

/**
 * The Revenue vital's two parts, split by product so they add up to the Products panel's numbers: a product whose
 * revenue is mostly App Store sales (Apple's report, gross) counts in `appStore`, every other product in `net`. Split by
 * kind of money instead, a few App Store payments on a web product (ShipKit's $4.99) moved $5 from one product's total
 * to the other's, and the line disagreed with the products under it. Null when the total is not a mix of both.
 */
export function revenueSplit(data: HomeData, cc: string): { net: number; appStore: number } | null {
  if (data.totals.basis !== 'mixed') return null;
  let appStore = 0;
  let net = 0;
  for (const s of data.sites) {
    // Rows in another currency (no rate) are not in the reporting total either.
    if (s.currency !== cc) continue;
    const rev = s.current.revenue[cc] ?? 0;
    const apple = s.current.appStoreRevenue?.[cc] ?? 0;
    if (apple * 2 > rev) appStore += rev;
    else net += rev;
  }
  if (appStore <= 0 || net <= 0) return null;
  return { net, appStore };
}

/** Whether any money is connected or ever arrived: without it the Brief leads with visitors. */
export function hasMoney(data: HomeData): boolean {
  const c = data.totals.current.revenue;
  const p = data.totals.previous.revenue;
  return Object.values(c).some((v) => v !== 0) || Object.values(p).some((v) => v !== 0) || data.sites.some((s) => s.payments === true);
}

// ---------------------------------------------------------------------------------------------------------------------
// The headline sentence

/** "Dec 1" from "2026-12-01". */
function shortDay(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** A share of AI answers as a percent; under 10% with one decimal, so 1 of 40 does not read 3%. */
function checkPct(named: number, answers: number): string {
  const r = answers > 0 ? (named / answers) * 100 : 0;
  return r > 0 && r < 10 ? `${r.toFixed(1)}%` : `${Math.round(r)}%`;
}

/**
 * The headline's reach sentence (round 3, decision 3), from GET /api/home/growth, or null when no product has reach
 * numbers. At most two parts, in this order: Google clicks with their change, AI answers that name the product with
 * their basis, App Store keywords in the top 10, sites linking to you. The AI part is the newest AI check when Pro sends
 * `ai_check` ("46% of 28 AI answers on Dec 4 named it"), the number the reach row and the AI answers page lead with.
 * From an older Worker it adds runner checks and pushed panels and says which it counted: "in 36% of 84 checks", or
 * "9 of 19 AI answers on Dec 1" when one panel is all there is. Pro's `briefReach` slot hands this same sentence to
 * `onSentence`.
 */
export function reachSentence(growth: Pick<GrowthData, 'sites'> | null | undefined): string | null {
  if (!growth?.sites.length) return null;
  const parts: string[] = [];
  const searched = growth.sites.filter((s) => s.search);
  if (searched.length) {
    const clicks = searched.reduce((n, s) => n + s.search!.clicks, 0);
    const prev = searched.every((s) => s.search!.previous) ? searched.reduce((n, s) => n + s.search!.previous!.clicks, 0) : null;
    const p = prev !== null ? pctChange(clicks, prev) : null;
    if (p !== null && p !== 0) parts.push(`Google sent ${fmtNumber(Math.abs(p))}% ${p > 0 ? 'more' : 'fewer'} clicks`);
    else if (p === 0) parts.push(`Google sent as many clicks as before, ${fmtNumber(clicks)}`);
    else if (clicks > 0) parts.push(`Google sent ${fmtNumber(clicks)} ${clicks === 1 ? 'click' : 'clicks'}`);
  }
  const checks = growth.sites.filter((s) => s.ai_check && s.ai_check.answers > 0);
  const checked = checks.length ? [] : growth.sites.filter((s) => s.ai && s.ai.checks > 0);
  const panels = checks.length ? [] : growth.sites.filter((s) => !(s.ai && s.ai.checks > 0) && s.ai_panel && s.ai_panel.measured > 0);
  const who = growth.sites.length === 1 ? 'it' : 'you';
  if (checks.length) {
    // The newest check of each product (Pro's ai_check), as the reach row and the AI answers page state it.
    const named = checks.reduce((n, s) => n + s.ai_check!.named, 0);
    const asked = checks.reduce((n, s) => n + s.ai_check!.answers, 0);
    parts.push(
      checks.length === 1
        ? `${checkPct(named, asked)} of ${fmtNumber(asked)} AI ${asked === 1 ? 'answer' : 'answers'} on ${shortDay(checks[0].ai_check!.day)} named ${who}`
        : `${checkPct(named, asked)} of ${fmtNumber(asked)} AI answers in each product's newest check named ${who}`,
    );
  } else if (checked.length || panels.length) {
    const named = checked.reduce((n, s) => n + s.ai!.mentioned, 0) + panels.reduce((n, s) => n + s.ai_panel!.mentioned, 0);
    const asked = checked.reduce((n, s) => n + s.ai!.checks, 0) + panels.reduce((n, s) => n + s.ai_panel!.measured, 0);
    if (!checked.length && panels.length === 1) parts.push(`${fmtNumber(named)} of ${fmtNumber(asked)} AI answers on ${shortDay(panels[0].ai_panel!.date)} named ${who}`);
    else parts.push(`AI answers named ${who} in ${Math.round((named / asked) * 100)}% of ${fmtNumber(asked)} ${checked.length ? 'checks' : 'answers'}`);
  }
  const apps = growth.sites.filter((s) => s.aso);
  if (parts.length < 2 && apps.length) {
    const top10 = apps.reduce((n, s) => n + s.aso!.top10, 0);
    if (top10 > 0) parts.push(`${fmtNumber(top10)} App Store ${top10 === 1 ? 'keyword ranks' : 'keywords rank'} in the top 10`);
  }
  const linked = growth.sites.filter((s) => s.backlinks && s.backlinks.linking_sites > 0);
  if (parts.length < 2 && linked.length) {
    const n = linked.reduce((a, s) => a + s.backlinks!.linking_sites, 0);
    parts.push(`${fmtNumber(n)} ${n === 1 ? 'site links' : 'sites link'} to ${growth.sites.length === 1 ? 'it' : 'you'}`);
  }
  if (!parts.length) return null;
  const two = parts.slice(0, 2);
  // Every part starts with a name or a number (Google, AI, 12), so it joins without a change of case.
  return `${cap(two.join(', and '))}.`;
}

/** The status part: "Nothing needs you.", "One thing is broken and three things wait on you." */
export function statusSentence(broken: number, waiting: number): string {
  if (!broken && !waiting) return 'Nothing needs you.';
  const b = broken ? `${countWord(broken)} ${broken === 1 ? 'thing is' : 'things are'} broken` : '';
  const w = waiting ? `${countWord(waiting)} ${waiting === 1 ? 'thing waits' : 'things wait'} on you` : '';
  return `${cap([b, w].filter(Boolean).join(' and '))}.`;
}

/**
 * The money or traffic part of the headline, built from the measured totals, never from a model:
 * "Your products made $25,291, up 166%. ShipKit brought in 83% of it." One product says its name; no money connected
 * leads with visitors, or with a newsletter's or an extension's main count when every product is one.
 */
export function numbersSentence(data: HomeData, previousPhrase: string, reach?: string | null): string {
  const lead = moneySentence(data, previousPhrase, !!reach);
  return reach ? `${lead} ${reach}` : lead;
}

/** numbersSentence without reach. `short`: the first sentence only, so a reach sentence takes the second place. */
function moneySentence(data: HomeData, previousPhrase: string, short: boolean): string {
  const sites = data.sites;
  const one = sites.length === 1;
  const subject = one ? sites[0].name : 'Your products';
  if (hasMoney(data)) {
    const cc = mainCurrency(data);
    const cur = data.totals.current.revenue[cc] ?? 0;
    const prev = data.totals.previous.revenue[cc] ?? 0;
    // No phrase (all time): nothing before to compare with.
    if (!previousPhrase) {
      if (cur <= 0) return `${subject} made no sales yet.`;
    } else {
      if (cur <= 0 && prev <= 0) return `${subject} made no sales in this period or ${previousPhrase}.`;
      if (cur <= 0) return `${subject} made no sales in this period, against ${fullMoney(prev, cc)} ${previousPhrase}.`;
    }
    const first = !previousPhrase
      ? `${subject} made ${fullMoney(cur, cc)}.`
      : prev > 0
        ? `${subject} made ${fullMoney(cur, cc)}${changeWords(cur, prev)}.`
        : `${subject} made ${fullMoney(cur, cc)}, against nothing ${previousPhrase}.`;
    if (one || short) return first;
    const earners = sites.map((s) => ({ s, v: s.current.revenue[cc] ?? 0 })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    if (earners.length < 2) return earners.length ? `${first} All of it came from ${earners[0].s.name}.` : first;
    const share = Math.round((earners[0].v / cur) * 100);
    return share >= 40 ? `${first} ${earners[0].s.name} brought in ${share}% of it.` : `${first} ${earners[0].s.name} brought in the most, ${fullMoney(earners[0].v, cc)}.`;
  }
  // No money: a newsletter or an extension on its own counts its own way.
  const typed = sites.filter((s) => s.product);
  if (typed.length === sites.length && typed.length === 1 && typed[0].product) {
    const p = typed[0].product;
    const m = p.metrics.find((x) => x.key === p.headline)!;
    const verb = m.key === 'subscribers' ? 'has' : 'had';
    return `${subject} ${verb} ${fmtNumber(m.value)} ${m.label.toLowerCase()}${changeWords(m.value, m.previous)}.`;
  }
  const v = data.totals.current.visitors;
  const pv = data.totals.previous.visitors;
  if (!v && !pv) return `${subject} had no visitors yet in this period.`;
  return `${subject} had ${fmtNumber(v)} ${v === 1 ? 'visitor' : 'visitors'}${previousPhrase ? changeWords(v, pv) : ''}.`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Needs you, core's list

const BROKEN_KINDS = new Set(['payments_stopped', 'webhook_refused']);

/** "The first sentence" and "the rest", as the server writes attention texts. */
export function splitSentences(text: string): { first: string; rest: string } {
  const m = /^(.*?[.!?])(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!m) return { first: text.trim(), rest: '' };
  return { first: m[1].replace(/[.!?]+$/, ''), rest: (m[2] ?? '').trim() };
}

const hrefOf = (a: HomeData['attention'][number]) =>
  a.link === 'apps' ? '/apps' : a.link === 'settings' ? `/site/${a.siteId}/settings` : a.link === 'seo' ? `/site/${a.siteId}/seo` : `/site/${a.siteId}`;

function placeOf(siteId: string, byId: Map<string, SiteRow>, href: string): BriefPlace {
  return { id: siteId, name: byId.get(siteId)?.name ?? siteId, href };
}

const HOUR = 3_600_000;

/** Products whose data is late (productHealth's freshness), with their newest data and how long ago it came. */
export function lateProducts(data: HomeData, setup: SetupState | null, now = Date.now()): { site: SiteRow; health: ProductHealth; age: number }[] {
  const out: { site: SiteRow; health: ProductHealth; age: number }[] = [];
  for (const site of data.sites) {
    const h = healthOf(site, data, setup, now);
    if (!h.freshness || site.lastSeen === null) continue;
    out.push({ site, health: h, age: now - site.lastSeen });
  }
  return out;
}

/**
 * The muted line under the headline when data is late: "Data is 28 hours old for 4 products." or, with two ages,
 * "Data is 28 hours old for 4 products and 5 days old for Indie Notes." Null while every product is fresh.
 */
export function staleCaveat(data: HomeData, setup: SetupState | null = null, now = Date.now()): string | null {
  const late = lateProducts(data, setup, now);
  if (!late.length) return null;
  // Grouped by the hour the data stopped, as Needs you groups them, and said with the group's oldest age.
  const hours = new Map<number, { site: SiteRow; age: number }[]>();
  for (const l of late) {
    const k = Math.floor(l.site.lastSeen! / HOUR);
    hours.set(k, [...(hours.get(k) ?? []), l]);
  }
  const groups = new Map<string, SiteRow[]>();
  for (const g of [...hours.values()].sort((a, b) => Math.max(...a.map((x) => x.age)) - Math.max(...b.map((x) => x.age)))) {
    const k = lateFor(Math.max(...g.map((x) => x.age)));
    groups.set(k, [...(groups.get(k) ?? []), ...g.map((x) => x.site)]);
  }
  const parts = [...groups].map(([age, sites]) => `${age} old for ${sites.length === 1 ? sites[0].name : `${sites.length} products`}`);
  return `Data is ${andList(parts)}.`;
}

/**
 * What only the owner can fix, from data core has, sorted broken, then money, then waits (sortNeeds): broken payments
 * and integrations, products whose data stopped arriving past their normal gap (productHealth), broken setup steps the
 * rows above do not name, then products that never sent data. Products that went silent in the same hour become one
 * row: "No data from 4 products since Dec 3, 14:00".
 */
export function coreNeedsYou(data: HomeData, setup: SetupState | null, now = Date.now()): BriefItem[] {
  const byId = new Map(data.sites.map((s) => [s.id, s]));
  const out: BriefItem[] = [];
  for (const a of data.attention) {
    if (!BROKEN_KINDS.has(a.kind)) continue;
    const { first, rest } = splitSentences(a.text);
    out.push({ id: `${a.kind}:${a.siteId}`, kind: a.kind, tone: 'broken', places: [placeOf(a.siteId, byId, hrefOf(a))], title: first, evidence: rest || first, href: hrefOf(a), stake: 0 });
  }
  for (const a of data.actions ?? []) {
    if (a.kind !== 'integration_failing') continue;
    const { first, rest } = splitSentences(a.title);
    out.push({ id: `${a.kind}:${a.site_id}`, kind: a.kind, tone: 'broken', places: [placeOf(a.site_id, byId, a.link)], title: first, evidence: rest || a.value_basis || first, href: a.link, stake: 0 });
  }
  // Late data, grouped by the hour the data stopped. A product broken for another reason above keeps that row only.
  const named = new Set(out.flatMap((o) => o.places.map((p) => p.id)));
  const hours = new Map<number, { site: SiteRow; age: number }[]>();
  for (const l of lateProducts(data, setup, now)) {
    if (named.has(l.site.id)) continue;
    const k = Math.floor(l.site.lastSeen! / HOUR);
    hours.set(k, [...(hours.get(k) ?? []), l]);
  }
  for (const group of [...hours.values()].sort((a, b) => b.length - a.length || b[0].age - a[0].age)) {
    const since = freshnessText(group[0].site.lastSeen, data.tz).replace(/^No data /, '');
    const cause = (id: string) => splitSentences(data.attention.find((a) => a.siteId === id && a.kind === 'quiet')?.text ?? '').rest;
    const settings = (id: string) => `/site/${id}/settings#install`;
    if (group.length === 1) {
      const { site, age } = group[0];
      out.push({
        id: `quiet:${site.id}`,
        kind: 'quiet',
        tone: 'broken',
        places: [placeOf(site.id, byId, settings(site.id))],
        title: `No data from ${site.name} ${since}`,
        evidence: [`${cap(lateFor(age))} without data`, cause(site.id) || 'Check that it still sends events.'].join('. ').replace(/\.\.$/, '.'),
        href: settings(site.id),
        stake: 0,
      });
      continue;
    }
    const names = group.map((g) => g.site.name);
    out.push({
      id: `quiet:${group.map((g) => g.site.id).join(',')}`,
      kind: 'quiet',
      tone: 'broken',
      places: group.map((g) => placeOf(g.site.id, byId, settings(g.site.id))),
      title: `No data from ${group.length} products ${since}`,
      evidence: `${andList(names)}. ${cap(lateFor(Math.max(...group.map((g) => g.age))))} without data. Check that each one still sends events.`,
      detail: group.map((g) => data.attention.find((a) => a.siteId === g.site.id && a.kind === 'quiet')?.text).filter(Boolean).join(' ') || undefined,
      href: settings(group[0].site.id),
      stake: 0,
    });
  }
  // Setup steps that are set up and failing, unless a row above already names their product.
  for (const s of setup?.steps ?? []) {
    if (s.status !== 'broken') continue;
    if (s.site && out.some((o) => o.tone === 'broken' && o.places.some((p) => p.id === s.site!.id))) continue;
    const href = `/get-started?step=${encodeURIComponent(s.id)}`;
    out.push({
      id: `setup:${s.id}`,
      kind: 'setup',
      tone: 'broken',
      places: s.site ? [{ id: s.site.id, name: s.site.name, href }] : [],
      title: s.site ? `${s.title}: ${s.site.name}` : s.title,
      evidence: s.evidence ?? s.next ?? s.outcome,
      href,
      stake: 0,
    });
  }
  // Products that never sent anything: broken once that is past 72 hours (productHealth), else they wait on the owner.
  for (const a of data.attention) {
    if (a.kind !== 'no_data' && a.kind !== 'apps_no_data') continue;
    const { first, rest } = splitSentences(a.text);
    const site = byId.get(a.siteId);
    const tone = site && healthOf(site, data, setup, now).performance === 'broken' ? 'broken' : 'waits';
    out.push({ id: `${a.kind}:${a.siteId}`, kind: a.kind, tone, places: [placeOf(a.siteId, byId, hrefOf(a))], title: first, evidence: rest, href: hrefOf(a), stake: 0 });
  }
  return sortNeeds(out);
}

/** Broken rows and the rest, for the headline. */
export function needsCounts(items: Pick<BriefItem, 'tone'>[]): { broken: number; waiting: number } {
  const broken = items.filter((i) => i.tone === 'broken').length;
  return { broken, waiting: items.length - broken };
}

// ---------------------------------------------------------------------------------------------------------------------
// What changed

/** "$1,240 a month" or "140 clicks": what a next action is worth. */
function actionWorth(items: NextAction[]): { worth?: string; stake: number; estimate?: boolean } {
  const cc = items[0].currency;
  if (cc && items.every((a) => a.value !== null && a.value > 0 && a.currency === cc)) {
    const total = items.reduce((t, a) => t + a.value!, 0);
    return { worth: `${wholeMoney(total, cc)} a month`, stake: total, estimate: true };
  }
  if (items.every((a) => a.clicks)) return { worth: `${fmtNumber(items.reduce((t, a) => t + a.clicks!, 0))} clicks`, stake: 0 };
  return { stake: 0 };
}

/** Consecutive actions with the same words for different sites become one row. */
function groupActions(actions: NextAction[]): NextAction[][] {
  const out: NextAction[][] = [];
  for (const a of actions) {
    const last = out[out.length - 1];
    if (last && last[0].title === a.title && last[0].kind === a.kind && !last.some((x) => x.site_id === a.site_id)) last.push(a);
    else out.push([a]);
  }
  return out;
}

const signed = (d: number, cc: string) => `${d > 0 ? '+' : '−'}${wholeMoney(Math.abs(d), cc)}`;

/**
 * What moved, ranked by the money at stake per month: next actions (their estimate), revenue that moved on a product
 * (the measured change, scaled to a month), revenue that fell week after week, first sales, traffic that halved or
 * doubled, a Google drop, and the agents' changes with their verdicts. Pro adds its own rows (`briefChanges`).
 */
export function coreChanges(data: HomeData, phrase: string): BriefItem[] {
  // All time passes no phrase: it has nothing before it, so no revenue move is measured against it.
  const previousPhrase = phrase || 'the period before';
  const byId = new Map(data.sites.map((s) => [s.id, s]));
  const cc = mainCurrency(data);
  const month = 30 / periodDays(data);
  const out: BriefItem[] = [];
  const moved = new Set<string>();

  for (const g of groupActions((data.actions ?? []).filter((a) => a.kind !== 'integration_failing'))) {
    const a = g[0];
    const { first, rest } = splitSentences(a.title);
    const w = actionWorth(g);
    out.push({
      id: `${a.kind}:${g.map((x) => x.site_id).join(',')}`,
      kind: a.kind,
      tone: 'idea',
      places: g.map((x) => placeOf(x.site_id, byId, x.link)),
      title: first,
      evidence: rest || (g.length > 1 ? andList(g.map((x) => byId.get(x.site_id)?.name ?? x.site_id)) : a.value_basis ?? ''),
      detail: a.value_basis ?? undefined,
      href: a.link,
      ...w,
    });
  }

  for (const a of data.attention) {
    const site = byId.get(a.siteId);
    const { first, rest } = splitSentences(a.text);
    const base = { places: [placeOf(a.siteId, byId, hrefOf(a))], href: hrefOf(a), detail: undefined as string | undefined };
    if (a.kind === 'falling' && site?.falling) {
      const f = site.falling;
      const weekly = f.metric === 'revenue' ? Math.max(0, f.from - f.to) : 0;
      out.push({ id: `falling:${a.siteId}`, kind: a.kind, tone: 'down', ...base, title: first, evidence: rest || `Weekly ${f.metric}, ${f.weeks} weeks in a row`, stake: Math.round(weekly * 4.3), worth: weekly ? `${signed(-weekly, site.currency)} a week` : undefined });
      if (f.metric === 'revenue') moved.add(a.siteId);
    } else if (a.kind === 'first_sale' && site) {
      const v = site.current.revenue[site.currency] ?? 0;
      out.push({ id: `first_sale:${a.siteId}`, kind: a.kind, tone: 'up', ...base, title: first, evidence: rest || `${fullMoney(v, site.currency)} in this period`, stake: Math.round(v * month), worth: v ? signed(v, site.currency) : undefined });
      moved.add(a.siteId);
    } else if ((a.kind === 'traffic_up' || a.kind === 'traffic_down') && site) {
      const d = site.trend.revenueChange;
      out.push({
        id: `${a.kind}:${a.siteId}`,
        kind: a.kind,
        tone: a.kind === 'traffic_up' ? 'up' : 'down',
        ...base,
        title: first,
        evidence: rest || (d ? `Revenue ${signed(d, site.currency)} against ${previousPhrase}` : `Visitors against ${previousPhrase}`),
        stake: Math.round(Math.abs(d) * month),
        worth: d ? signed(d, site.currency) : undefined,
      });
      if (d) moved.add(a.siteId);
    } else if (a.kind === 'search_drop') {
      out.push({ id: `search_drop:${a.siteId}`, kind: a.kind, tone: 'down', ...base, title: first, evidence: rest, stake: 0 });
    }
  }

  // Revenue that moved a lot on a product no row above explains: a fifth or more against the period before.
  for (const s of phrase ? data.sites : []) {
    if (moved.has(s.id) || s.payments === false) continue;
    const cur = s.current.revenue[s.currency] ?? 0;
    const prev = s.previous.revenue[s.currency] ?? 0;
    const d = s.trend.revenueChange;
    if (!d || (prev > 0 && Math.abs(d) < prev * 0.2)) continue;
    const p = pctChange(cur, prev);
    const up = d > 0;
    const goal = s.goal && s.goal.count + s.goal.previous > 0 ? `. ${fmtNumber(s.goal.count)} ${s.goal.label.toLowerCase()}${changeWords(s.goal.count, s.goal.previous)}` : '';
    out.push({
      id: `revenue_move:${s.id}`,
      kind: 'revenue_move',
      tone: up ? 'up' : 'down',
      places: [{ id: s.id, name: s.name, href: `/site/${s.id}` }],
      title: up ? `${s.name} made ${fullMoney(d, s.currency)} more` : `${s.name} made ${fullMoney(-d, s.currency)} less`,
      evidence: `${fullMoney(cur, s.currency)} against ${fullMoney(prev, s.currency)} ${previousPhrase}${p !== null ? `, ${p > 0 ? 'up' : 'down'} ${fmtNumber(Math.abs(p))}%` : ''}${goal}`,
      href: `/site/${s.id}`,
      stake: Math.round(Math.abs(d) * month),
      worth: signed(d, s.currency === cc ? cc : s.currency),
    });
  }

  const c = data.changes;
  if (c?.worst) {
    const w = c.worst;
    const pct = w.change_pct !== null ? `${w.change_pct < 0 ? '−' : '+'}${Math.abs(w.change_pct)}%` : null;
    out.push({
      id: `verdict:${w.note_id}`,
      kind: 'verdict',
      tone: 'agent',
      places: [{ id: w.site_id, name: w.site_name, href: `/site/${w.site_id}?period=30d#changes` }],
      title: `A change made ${w.site_name} worse: ${w.text}`,
      evidence: [w.actor ? `Made by ${w.actor}` : null, w.reason].filter(Boolean).join('. '),
      href: `/site/${w.site_id}?period=30d#changes`,
      stake: 0,
      worth: pct ?? undefined,
    });
  }
  if (c && (c.count > 0 || c.due > 0)) {
    // "4 changes logged, 1 helped": plain words for the verdicts, no verdict names.
    const count = c.count === 1 ? 'One change' : `${fmtNumber(c.count)} changes`;
    const title = c.count ? `${count} logged in the last 7 days${c.better ? `, ${fmtNumber(c.better)} helped` : ''}` : 'No change logged in the last 7 days';
    const parts = [
      c.worse ? `${fmtNumber(c.worse)} made things worse` : null,
      c.inconclusive ? `${fmtNumber(c.inconclusive)} had no clear effect` : null,
      c.due ? `${fmtNumber(c.due)} ${c.due === 1 ? 'is' : 'are'} ready for a check` : null,
    ].filter(Boolean) as string[];
    const first = c.worst?.site_id ?? data.sites[0]?.id;
    out.push({
      id: 'changes:7d',
      kind: 'changes',
      tone: 'agent',
      places: [],
      title,
      evidence: parts.length ? `${cap(andList(parts))}.` : c.better ? 'The rest are too new to judge. A change is judged 7 days after it was made.' : 'A change is judged 7 days after it was made.',
      // Pro lists every change with its verdict on the Plan page; core opens the product's chart notes.
      href: isPro ? '/plan' : first ? `/site/${first}?period=30d#changes` : '/',
      stake: 0,
    });
  }
  return rankItems(out);
}

// ---------------------------------------------------------------------------------------------------------------------
// Products: health and main number

/**
 * A product's health on the Brief: the same rule as the sidebar's dot and the product header's chip
 * (productHealth in components/shell/health.ts), from the Brief's answer and the setup state.
 */
export function healthOf(site: SiteRow, data: HomeData, setup: SetupState | null, now = Date.now()): ProductHealth {
  return productHealth(
    {
      type: site.type ?? (site.kind === 'app' ? 'app' : 'website'),
      createdAt: site.createdAt,
      lastSeen: site.lastSeen,
      broken: brokenReason(site.id, data, setup),
      quiet: data.attention.some((a) => a.siteId === site.id && a.kind === 'quiet'),
      trend: site.trend.status,
      hasNumbers: true,
      perDay: site.current.visitors / periodDays(data),
      tz: data.tz,
    },
    now,
  );
}

/** The one number a product row shows: revenue, else its type's main count, else visitors, with the period before. */
export function mainNumber(site: SiteRow, cc: string): { value: number; previous: number; text: string; label: string; money: boolean } {
  const rev = site.current.revenue[site.currency] ?? 0;
  const prevRev = site.previous.revenue[site.currency] ?? 0;
  if (site.payments !== false && (rev > 0 || prevRev > 0)) return { value: rev, previous: prevRev, text: wholeMoney(rev, site.currency || cc), label: 'Revenue', money: true };
  const p = site.product;
  if (p) {
    const m = p.metrics.find((x) => x.key === p.headline)!;
    return { value: m.value, previous: m.previous, text: fmtNumber(m.value), label: m.label, money: false };
  }
  const app = site.kind === 'app' && !!site.appVisitors;
  const v = app ? site.appVisitors : site.current.visitors;
  return { value: v, previous: app ? v : site.previous.visitors, text: fmtNumber(v), label: 'Visitors', money: false };
}

/**
 * A product's one-line verdict for the Products panel, so the first screen ranks the portfolio: "+$1,799, up 44%",
 * "Down 12%", or for a broken product what broke ("No data since Nov 29, 09:00").
 */
export function productVerdict(site: SiteRow, n: ReturnType<typeof mainNumber>, health: ProductHealth): { text: string; tone: 'up' | 'down' | 'flat' | 'broken' } {
  if (health.performance === 'broken') return { text: health.text, tone: 'broken' };
  const p = pctChange(n.value, n.previous);
  if (n.money) {
    const d = n.value - n.previous;
    if (!d) return { text: 'Same as before', tone: 'flat' };
    const sign = d > 0 ? '+' : '−';
    return { text: `${sign}${fullMoney(Math.abs(d), site.currency)}${p !== null ? `, ${p > 0 ? 'up' : 'down'} ${fmtNumber(Math.abs(p))}%` : ''}`, tone: d > 0 ? 'up' : 'down' };
  }
  if (p === null) return { text: n.value ? 'New in this period' : 'Nothing yet', tone: 'flat' };
  if (p === 0) return { text: 'Same as before', tone: 'flat' };
  return { text: `${p > 0 ? 'Up' : 'Down'} ${fmtNumber(Math.abs(p))}%`, tone: p > 0 ? 'up' : 'down' };
}

// ---------------------------------------------------------------------------------------------------------------------
// Setup line and Grow

/** "7 setup steps left · your agent can do 5": required steps still open, and how many the agent does alone. */
export function setupLine(state: SetupState): { left: number; agent: number } | null {
  const open = state.steps.filter((s) => s.required && s.status !== 'done' && s.status !== 'off' && s.status !== 'locked');
  if (!open.length) return null;
  return { left: open.length, agent: open.filter((s) => s.who === 'agent').length };
}

/** One Grow row: a feature not set up yet, for every product it applies to. */
export interface GrowRow {
  /** The first step's id; Get started opens it. */
  id: string;
  title: string;
  outcome: string;
  /** How many products it is open for; 0 when it belongs to the whole deployment. */
  products: number;
  /** Needs FounderData Pro (a core deployment). */
  locked: boolean;
  /** Paste-ready text for the coding agent, when the step has one. */
  prompt: string | null;
  /** Where Set up goes. */
  href: string;
}

/**
 * Features not set up yet, one row each across products: optional steps still to do, growth steps nobody started, and
 * in core the Pro steps (locked). Required steps stay out: the setup line counts them.
 */
export function growRows(state: SetupState | null): GrowRow[] {
  if (!state) return [];
  const open = (s: Step) => !s.required && (s.status === 'todo' || (s.group === 'growth' && (s.status === 'off' || s.status === 'locked')));
  const rows = new Map<string, GrowRow>();
  for (const s of state.steps.filter(open)) {
    const key = `${s.title}|${s.status === 'locked'}`;
    const row = rows.get(key);
    if (row) {
      row.products += s.site ? 1 : 0;
      continue;
    }
    const url = s.url && s.url.startsWith('/') ? s.url : null;
    rows.set(key, {
      id: s.id,
      title: s.title,
      outcome: s.outcome,
      products: s.site ? 1 : 0,
      locked: s.status === 'locked',
      prompt: s.prompt,
      href: url ?? `/get-started?step=${encodeURIComponent(s.id)}`,
    });
  }
  // What the owner can turn on now comes before what needs Pro.
  return [...rows.values()].sort((a, b) => Number(a.locked) - Number(b.locked));
}

/** The agent's connection, from the setup steps core has: a key, and whether the agent has called. */
export function agentState(state: SetupState | null): { connected: boolean; keyed: boolean; evidence: string | null; stepId: string } {
  const used = state?.steps.find((s) => s.id === 'agent-used');
  const key = state?.steps.find((s) => s.id === 'agent-key');
  return {
    connected: used?.status === 'done',
    keyed: key?.status === 'done',
    evidence: used?.evidence ?? key?.evidence ?? null,
    stepId: key?.status === 'done' ? 'agent-used' : 'agent-key',
  };
}

/** The text "Copy for agent" copies when Pro's Hand to agent is not there. Never holds a secret. */
export function agentPrompt(item: Pick<BriefItem, 'title' | 'evidence' | 'places' | 'href'>, origin: string): string {
  const where = item.places.length ? ` (${item.places.map((p) => `${p.name}, site id ${p.id}`).join('; ')})` : '';
  return [
    `FounderData${where}: ${item.title}.`,
    item.evidence ? `Evidence: ${item.evidence}` : null,
    `Screen: ${origin}${item.href}`,
    'Find the cause with the FounderData MCP tools, tell me what you found, and propose the fix before you change anything.',
  ]
    .filter(Boolean)
    .join('\n');
}
