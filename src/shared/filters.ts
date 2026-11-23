/**
 * The filter keys the read routes take (docs/API.md "Filters"), shared by the Worker, which refuses any other key,
 * and the dashboard, which explains a link with one instead of showing each card's error.
 */
export const SESSION_FILTERS = [
  'channel',
  'source',
  'referrer_domain',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'country',
  'region',
  'city',
  'browser',
  'os',
  'device',
  'entry_page',
  'exit_page',
  'hostname',
  'app_version',
  'language',
  'click_network',
] as const;

/** Every filter key, besides `prop:<key>`. */
export const FILTER_KEYS: readonly string[] = [...SESSION_FILTERS, 'page', 'goal', 'platform'];

/** A session property filter: `prop:<key>` (sessions.props, FounderDataKit API v2). */
export const PROP_FILTER = /^prop:([a-z0-9_]{1,40})$/;
