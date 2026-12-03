// What the MCP tools are built from (docs/MCP.md): the tool shape, the JSON Schema helpers, the shared output schemas and
// the argument checks. mcp.ts (the server and core's tools) and FounderData Pro's tools both import it, so it imports
// nothing that is Pro and nothing that reads the edition.
import type { WriteScope } from './keys';

export type Args = Record<string, unknown>;
export type Json = Record<string, unknown>;

export interface Tool {
  name: string;
  /** Pro tools only: the tool this one follows in tools/list, so the order stays the same with the Pro tools merged in. */
  after?: string;
  title: string;
  description: string;
  inputSchema: Json;
  /** The JSON Schema of structuredContent. test/agent-access.test.ts validates every tool's live answer against it. */
  outputSchema: Json;
  annotations: Json;
  /** The scope a write tool needs; the route checks it. */
  scope?: WriteScope;
  /**
   * tools/list shows the tool to a scoped key with one of these scopes (toolScopes has the default: read for a read
   * tool, `scope` or notes:write for a write tool). The route still checks each call.
   */
  scopes?: string[];
  /** The route names unknown fields in `ignored`, so callTool passes them on instead of refusing them (the plan's writes). */
  namesUnknown?: true;
  /** The route and query, from the arguments. Throws ArgError for a bad argument. */
  route: (a: Args) => { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; path: string; query?: string[]; body?: Json; auth?: 'write'; scope?: WriteScope };
  /** Turns the route's JSON into the tool's answer. */
  shape?: (body: unknown, res: Response, a: Args) => unknown;
  /** What to do when the answer is cut to fit. */
  more?: string;
}

export class ArgError extends Error {}

export const PERIODS = ['today', 'yesterday', '24h', '48h', '7d', '30d', '90d', '12m', 'thisquarter', 'lastquarter', 'all'];
export const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const RANGE_PROPS = {
  period: { type: 'string', enum: PERIODS, description: 'Default 30d; from or to replace it.' },
  from: { type: 'string', pattern: DAY.source, description: 'First day.' },
  to: { type: 'string', pattern: DAY.source, description: 'Last day.' },
  filters: {
    type: 'object',
    additionalProperties: { type: 'string' },
    description: 'Only matching visits, such as {"country":"DE"}; keys in get_definitions. "" matches none.',
  },
};
export const RANGE = ['period', 'from', 'to', 'filters'];
export const SITE_PROP = {
  site: { type: 'string', description: 'Site id, for a multi-site key.' },
};

export const schema = (props: Json, required: string[] = []): Json => ({
  type: 'object',
  properties: { ...props, ...SITE_PROP },
  ...(required.length ? { required } : {}),
  additionalProperties: false,
});
export const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

// ---------- output schemas: what structuredContent holds. Loose on purpose: extra fields are allowed (a cut answer adds
// `trimmed`), and a field is required only when every answer of the tool has it, for every key.

export const str = { type: 'string' };
export const num = { type: 'number' };
export const bool = { type: 'boolean' };
export const nstr = { type: ['string', 'null'] };
export const nnum = { type: ['number', 'null'] };
export const nbool = { type: ['boolean', 'null'] };
export const anyObj = { type: 'object' };
export const nobj = { type: ['object', 'null'] };
export const alwaysNull = { type: 'null', description: 'Always null: names, emails and user ids never leave FounderData.' };
export const out = (properties: Json, required: string[] = [], description?: string): Json => ({
  type: 'object',
  ...(description ? { description } : {}),
  properties,
  ...(required.length ? { required } : {}),
});
export const arr = (items?: Json) => (items ? { type: 'array', items } : { type: 'array' });
export const strs = arr(str);
export const RANGE_OUT = { site_id: str, timezone: str, from: str, to: str, currency: str, currency_decimals: num };
export const STATUS = { type: 'string', enum: ['ok', 'stale', 'error', 'off'] };
/** tracking_since (src/worker/sources.ts): when each kind of data starts. */
export const TRACKING_OUT = out({ web: nstr, app: nstr, imported: nstr, payments: nstr, app_store: nstr, gsc: nstr, visitors: nstr, revenue: nstr });
/** The short form of source health for a list of sites: each status, and the ones that need a look. */
export const SOURCES_SHORT = out({ status: anyObj, problems: arr(out({ source: str, status: STATUS, last_ok_at: nstr, last_error: nstr, detail: str }, ['source', 'status'])) }, ['status', 'problems']);
/** Attribution coverage (stats.ts coverageOut). */
export const COVERAGE_OUT = out(
  { payments: num, linked_payments: num, linked_share: nnum, amount: num, linked_amount: num, app_store_no_source: num, attributed_share: nnum, not_linked: anyObj },
  ['payments', 'linked_payments', 'attributed_share'],
);
/** One group of get_web_vitals: page loads and, per metric, the p75 (null below min_sample) and the rating shares. */
export const VITAL_OUT = out({ p75: nnum, samples: num, good: nnum, needs_improvement: nnum, poor: nnum, rating: nstr }, ['p75', 'samples']);
export const VITALS_OUT = out({ page_loads: num, device: str, path: str, lcp: VITAL_OUT, inp: VITAL_OUT, cls: VITAL_OUT, ttfb: VITAL_OUT, fcp: VITAL_OUT }, ['page_loads', 'lcp', 'inp', 'cls', 'ttfb', 'fcp']);
export const MONEY_OUT = out({ currency: str, amount: num }, ['currency', 'amount']);
/** One next action (pro/worker/actions-store.ts). */
export const ACTION_OUT = out(
  { site_id: str, kind: str, title: str, value: nnum, currency: nstr, value_basis: nstr, clicks: nnum, evidence: anyObj, next: anyObj, skill: nstr, link: str },
  ['site_id', 'kind', 'title', 'value', 'next'],
);
export const NOTE_OUT = out(
  {
    site_id: str,
    id: str,
    ts: num,
    time: str,
    bucket: str,
    text: str,
    kind: nstr,
    origin: str,
    actor: nstr,
    target: nstr,
    before: nstr,
    after: nstr,
    idempotency_key: nstr,
    metric: nstr,
    window_days: { type: ['number', 'null'] },
    group: nstr,
    ends_at: nstr,
    created_at: num,
    review_after: str,
    review: nobj,
    impact: anyObj,
    group_notes: strs,
  },
  ['id', 'time', 'text'],
);
export const limitProp = (max: number, def: number, what: string) => ({ type: 'integer', minimum: 1, maximum: max, description: `${what} Default ${def}.` });

export function oneOf(a: Args, key: string, allowed: readonly string[], fallback?: string): string | undefined {
  const v = a[key] ?? fallback;
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || !allowed.includes(v)) throw new ArgError(`${key} is one of ${allowed.join(', ')}`);
  return v;
}

/** A real calendar day as YYYY-MM-DD: 2026-02-30 and 2026-13-01 match DAY but are not days. */
export function isDay(s: unknown): s is string {
  if (typeof s !== 'string' || !DAY.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}

interface PropSchema {
  type?: string | string[];
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  maxItems?: number;
  pattern?: string;
  description?: string;
  additionalProperties?: unknown;
}

/** "a whole number from 1 to 500", "a whole number of at least 0": the range of a number argument in words. */
function rangeText(p: PropSchema): string {
  const what = p.type === 'integer' || (Array.isArray(p.type) && p.type.includes('integer')) ? 'a whole number' : 'a number';
  if (p.minimum !== undefined && p.maximum !== undefined) return `${what} from ${p.minimum} to ${p.maximum}`;
  if (p.minimum !== undefined) return `${what} of at least ${p.minimum}`;
  if (p.maximum !== undefined) return `${what} of at most ${p.maximum}`;
  return what;
}

/**
 * Checks each argument against its property in the tool's inputSchema: type, enum, minimum, maximum, maxLength,
 * maxItems and pattern, the same rules the schema states, so a call the schema refuses never reaches the route with a
 * different question. A number or true/false sent as text ("50", "true") is turned into the value. Nested objects are
 * left to the route. Returns the message for the first argument that does not fit, or null.
 */
/** Arguments that hold words for a person to read: checkArgs refuses a number there instead of reading it as text. */
const PROSE = ['text', 'title', 'summary', 'body', 'comment', 'cause', 'next', 'detail', 'why', 'question', 'description', 'name'];

export function checkArgs(inputSchema: Json, a: Args): string | null {
  const props = (inputSchema.properties ?? {}) as Record<string, PropSchema>;
  for (const k of (inputSchema.required ?? []) as string[]) {
    if (a[k] !== undefined && a[k] !== null) continue;
    const p = props[k];
    return `${k} is required${p?.enum ? `: one of ${p.enum.filter((x) => x !== null).join(', ')}` : p?.description ? `. ${p.description}` : ''}`;
  }
  for (const [k, raw] of Object.entries(a)) {
    const p = props[k];
    if (!p || raw === undefined) continue;
    const types = p.type === undefined ? [] : Array.isArray(p.type) ? p.type : [p.type];
    if (raw === null) {
      if (types.length && !types.includes('null')) return `${k} is not null. Leave it out for the default.`;
      continue;
    }
    let v: unknown = raw;
    // A property of several kinds ("string or list") is the route's to check.
    if (types.filter((t) => t !== 'null' && t !== 'integer').length > 1) {
      if (p.enum && !p.enum.includes(v)) return `${k} is one of ${p.enum.filter((x) => x !== null).join(', ')}`;
      continue;
    }
    if (types.includes('integer') || types.includes('number')) {
      if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) v = Number(v);
      const whole = types.includes('integer') && !types.includes('number');
      if (typeof v !== 'number' || !Number.isFinite(v) || (whole && !Number.isInteger(v))) return `${k} is ${rangeText(p)}`;
      if ((p.minimum !== undefined && v < p.minimum) || (p.maximum !== undefined && v > p.maximum)) return `${k} is ${rangeText(p)}`;
    } else if (types.includes('boolean')) {
      if (v === 'true' || v === 'false') v = v === 'true';
      if (typeof v !== 'boolean') return `${k} is true or false`;
    } else if (types.includes('string')) {
      // An id sent as a number (an app id, a product id) is read as its text. A line or a body a person reads is not:
      // text: 5 is a mistake, not a note.
      if (typeof v === 'number' && PROSE.includes(k)) return `${k} is text, not a number`;
      if (typeof v === 'number' && Number.isFinite(v)) v = String(v);
      if (typeof v !== 'string') return `${k} is text`;
      if (p.maxLength !== undefined && v.length > p.maxLength) return `${k} is at most ${p.maxLength} characters`;
      if (p.pattern === DAY.source) {
        if (!DAY.test(v)) return `${k} is a day as YYYY-MM-DD`;
        if (!isDay(v)) return `${k} ${v} is not a day in the calendar`;
      } else if (p.pattern && !new RegExp(p.pattern).test(v)) {
        return `${k} has the wrong format${p.description ? `: ${p.description}` : ''}`;
      }
    } else if (types.includes('array')) {
      if (!Array.isArray(v)) return `${k} is a list`;
      if (p.maxItems !== undefined && v.length > p.maxItems) return `${k} has at most ${p.maxItems} items`;
    } else if (types.includes('object')) {
      if (typeof v !== 'object' || Array.isArray(v)) {
        return k === 'filters' ? 'filters is an object such as {"country":"DE"}, not text. get_definitions lists the keys.' : `${k} is an object`;
      }
      const values = p.additionalProperties as PropSchema | undefined;
      if (values?.type === 'string' && Object.values(v as Json).some((x) => typeof x !== 'string')) return `Each value of ${k} is text, such as {"country":"DE"}`;
    }
    if (p.enum && !p.enum.includes(v)) return `${k} is one of ${p.enum.filter((x) => x !== null).join(', ')}`;
    a[k] = v;
  }
  return null;
}

export const BREAKDOWN_DIMS = [
  'channel', 'source', 'referrer', 'campaign', 'keyword', 'utm_source', 'utm_medium', 'utm_content', 'ref',
  'country', 'region', 'city', 'browser', 'os', 'device', 'platform', 'app_version', 'hostname',
  'page', 'entry_page', 'exit_page', 'goal', 'exit_link', 'x_post', 'referrer_domain', 'click_network', 'language',
  'heard_about',
];
export const NOTE_VIEWS = ['list', 'actors'];
/** get_overview and get_portfolio: the numbers, or the next actions (pro/worker/actions.ts). */
export const ACTION_VIEWS = ['summary', 'actions'];

/** Arguments that belong to some modes of a tool only: an argument of another mode is refused, never dropped. */
export function onlyIn(a: Args, mode: string, homes: Record<string, string[]>, what: string | Record<string, { label: string; how: string }>) {
  for (const [arg, home] of Object.entries(homes)) {
    if (a[arg] === undefined || home.includes(mode)) continue;
    // A tool whose modes are not one argument (list_notes) names each mode by the arguments that pick it.
    if (typeof what !== 'string') {
      throw new ArgError(`${arg} works only with ${home.map((m) => what[m].label).join(' or ')}. This call asks for ${what[mode].label}, which ignores it. Drop ${arg}, or ${what[home[0]].how}.`);
    }
    throw new ArgError(`${arg} is only for ${what} ${home.join(' or ')}. You asked for ${what} ${mode}, which ignores it. Drop ${arg}, or set ${what} to ${home[0]}.`);
  }
}

/** list_notes modes in the arguments that pick them: it has view and due, not mode. */
export const NOTE_MODES = {
  list: { label: 'the note list', how: 'leave out view and due' },
  due: { label: 'due true', how: 'set due to true and leave out view' },
  actors: { label: 'view "actors"', how: 'set view to "actors" and leave out due' },
};

/** Scopes that read: a read tool is listed for a key with either. */
export const READ_SCOPES = ['read', 'read:revenue'];

/** The scopes that make a tool worth listing for a key: its own, else read for a read tool, else its write scope. */
export const toolScopes = (t: Tool): string[] | null =>
  t.scopes ?? (t.name === 'whoami' ? null : t.annotations.readOnlyHint === true ? READ_SCOPES : [t.scope ?? 'notes:write']);

export const wrapRows = (body: unknown) => (Array.isArray(body) ? { rows: body } : body);


/** A tool, as mcp.ts lists it and `Pro.mcpTools` contributes it. */
export type McpTool = Tool;

/**
 * The API's errors name REST parameters and routes; a tool takes arguments instead. Exported for tests: no MCP error
 * may say ?site=, a URL or an /api/ path.
 */
export const forAgents = (msg: string, tool = 'this tool') =>
  msg
    .replace(/Add \?site=<site id>; GET \/api\/v1\/portfolio lists the ids\./, 'Pass the site argument; whoami and get_portfolio list the ids.')
    .replace(/Add \?site=<site id>; GET \/api\/v1\/whoami lists the sites it covers\./, 'Pass the site argument; whoami lists the sites it covers.')
    .replace(/Add \?site=<site id> to the URL\./, 'Pass the site argument; whoami lists the sites it covers.')
    .replace(/GET \/api\/v1\/portfolio lists the ids\./, 'Call whoami or get_portfolio for the site ids.')
    .replace(/GET \/api\/v1\/whoami lists the sites it covers\./, 'Call whoami for the sites it covers.')
    .replace(/\?(\w+)=<[^>]*>/g, 'the $1 argument')
    .replace(/(?:(?:GET|POST|PUT|DELETE) )?\/api\/v1\/[\w/{}<>.:-]*\w/g, tool);
