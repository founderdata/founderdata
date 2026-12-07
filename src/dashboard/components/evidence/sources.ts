/**
 * Words the evidence drawer shows: provider names, and the counting rule of each headline number. The rules say what
 * get_definitions says for the agent (src/worker/agent-api.ts DEFINITIONS), in the one or two sentences a founder reads.
 */

const PROVIDERS: Record<string, string> = {
  stripe: 'Stripe',
  dodo: 'Dodo Payments',
  lemonsqueezy: 'Lemon Squeezy',
  polar: 'Polar',
  paddle: 'Paddle',
  gumroad: 'Gumroad',
  revenuecat: 'RevenueCat',
  app_store: 'App Store purchases',
  app_store_report: "Apple's daily sales report",
  api: 'Payments API',
  income: 'Income sent by script',
  datafast: 'DataFast import',
};

/** "Stripe" for "stripe"; an unknown id keeps its own spelling. */
export const providerName = (id: string) => PROVIDERS[id] ?? id;

/** The metric key the agent knows the number by (get_definitions topics, askAgentWhy's `metric`). */
export const METRIC_KEYS: Record<string, string> = {
  visitors: 'visitors',
  revenue: 'revenue',
  conversionRate: 'conversion_rate',
  revenuePerVisitor: 'revenue_per_visitor',
  bounceRate: 'bounce_rate',
  avgDuration: 'session_time',
  pageviews: 'pageviews',
  newInstalls: 'new_installs',
  mrr: 'mrr',
  trialToPaid: 'trial_to_paid',
  asaCpp: 'cpa',
  goal: 'primary_goal',
};

/** The counting rule per tile key, one or two sentences. */
export const RULES: Record<string, string> = {
  visitors:
    'Unique visitor ids in the period. Without cookies the id changes every day at 00:00 UTC, so a visitor who comes back the next day counts again.',
  revenue:
    "Every payment after refunds, plus App Store sales. On days with Apple's sales report imported, the report counts for the App Store. On other days, the purchases FounderData recorded count.",
  conversionRate: 'New customers over visitors. A new customer is a buyer whose payment in the period is not a renewal.',
  revenuePerVisitor: 'Revenue over visitors, in the site currency.',
  bounceRate: 'Sessions with at most one pageview and no goal, over all sessions. Web sessions only.',
  avgDuration: 'The average length of a session. A session ends after 30 minutes without activity.',
  pageviews: 'Every page or screen viewed in the period. A page viewed twice counts twice.',
};
