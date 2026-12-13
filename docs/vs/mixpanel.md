# FounderData vs Mixpanel

Mixpanel is a hosted product analytics platform built for events and users. It has funnels, retention, flows, cohorts,
session replay, heatmaps, experiments, feature flags, an AI analyst and an MCP server, with data stored in the US, the
EU or India. It has a free plan with 1 million events a month, and the Growth plan is priced by event volume.

We make FounderData, so read this page with that in mind. Mixpanel does far more than FounderData in event and user
analysis at scale, and this page does not pretend otherwise. FounderData runs on your own Cloudflare account, ties
every visit to the payments that came after it, and lets your AI agent read the numbers over MCP. It is built for a solo
founder or a small team that wants web analytics and revenue per source on their own account, with no per-event price.
If you need arbitrary event analysis across many products and many people, Mixpanel fits and FounderData does not.

Checked on 14 December 2026, from Mixpanel's pricing page and documentation (see [Sources](#sources)). They may have
changed, so check them before you decide. For a closer match to Mixpanel's feature set inside one tool, see
[FounderData vs PostHog](posthog.md).

## Side by side

| | Mixpanel | FounderData | Keep Mixpanel for |
| --- | --- | --- | --- |
| Hosting | Hosted only. Its pricing page and docs list no self-hosted edition | Your own Cloudflare account: a Worker and a D1 database. No hosted version. `npm run setup` takes Node.js 20 and a free Cloudflare account | A service with nothing to deploy |
| Price | Free: unlimited seats, up to 1M events a month. Growth: "Starts at $0", with 1M events free and a price per event tier above that. On yearly billing the pricing page shows $100 a month at 1.5M events a month, $438 at 5M, $840 at 10M and $1,635 at 20M. Monthly billing shows $140, $613, $1,176 and $2,289 for the same tiers. Above 20M events a month, Growth says contact sales. Enterprise is custom, up to 1T events a month. A startup program gives the first year free to companies under 5 years old with up to $8M in funding | Core is free under MIT. FounderData Pro is €99.99 or $99.99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) | Free analytics for up to 1M events a month with no server to run |
| What counts toward billing | Events across all projects in the organization, counted by ingestion time. Identify, alias, merge, opt-in and replay checkpoint calls, user profile updates and, from December 2026, flag exposure events outside an experiment are excluded. Events from warehouse connectors count. Past the free limit the Free plan keeps collecting but pauses querying. Growth bills extra events at the plan's rate on the next invoice, and Mixpanel says there is no billing limit setting. A separate monthly tracked user (MTU) plan starts at $20,000 a year and is sold only through sales | Nothing is metered by FounderData. Cloudflare's limits apply | |
| Where the data lives | US by default, on Google Cloud. EU and India residency are chosen when you create a project, and each has its own ingestion host. Events sent to the wrong host are dropped, and a wrong choice means a new project. Comments and metric trees use a service in the US for EU and India projects, while event data stays in the region. India access is requested through an account manager or a contact form | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the Cloudflare data center nearest the visitor, so the data is stored in the EU and not processed only there. See [Privacy](../PRIVACY.md) | Choosing between US, EU and India storage, with a vendor DPA and SOC 2 Type II |
| Cookies and visitor id | The JavaScript SDK generates a `distinct_id`. Its docs say super properties live in a cookie with a 365-day default, and `persistence: 'localStorage'` switches to local storage, which stops cross-subdomain tracking. The opt-in or opt-out choice is kept in local storage, with a cookie as fallback. Opt out by default is a setting. The page text does not describe a mode with no identifier. Identity merge links an anonymous id to a `$user_id` on login. Simplified ID Merge is the default for organizations created from April 2024, and the choice is fixed once a project has data. The SDK reads the request IP for geolocation unless you set `ip` to false | No cookies by default. The visitor id is a hash with a daily-rotating salt, and the IP is never stored. Cookies only when your site turns them on after consent. Without cookies a person is a new visitor after 00:00 UTC unless the site calls `identify()` | Following a signed-in user across devices, years and apps with one id |
| How long data stays | Events are deleted after 2 years on projects created from 1 September 2025. Older projects keep 5 years, and drop to 2 if the plan changes or moves to Free. Session replays are kept 30 days. Enterprise can customize retention | You set it. Visits and events go after 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted | Custom retention windows under an Enterprise contract |
| Funnels, retention, flows and cohorts | Funnels, Retention, Flows and Insights reports on all plans. Cohorts of users by property or behavior, but the Free plan cannot save them. Custom properties and saved metrics need Growth. Group analytics for accounts and companies is a paid add-on. Anomaly detection, alerts beyond 5 per project and root cause analysis are Enterprise | Goals and funnels in core. Pro adds web retention and lifecycle for people your site recognizes, Paths of up to 3 pages, and subscription cohorts by first payment month. No user cohort builder, no flow chart and no group analytics | Any question you would ask of events, users and cohorts |
| Revenue and attribution | Revenue Analytics, which its docs build on Warehouse Connectors (Mirror and Profile History), so it reads revenue from a data warehouse. Warehouse connectors are not on the Free plan. Its Stripe page is a guide to forward Stripe webhooks to the import API with a Google Cloud Function, and it names a partner, Vendo, for a no-code route. The docs list refunds, charge-backs, MRR and ARR among the metrics. Multi-touch attribution is not on Free. The pages read do not say how a payment is credited to a visit | Payment webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, credited to the buyer's last visit from a real source. Source panels can credit the first visit instead. Renewals and refunds count. Without cookies, linking a signup to its earlier visits needs `identify()`. MRR, churn and cohorts are in Pro | Revenue analysis that joins product events with a warehouse you already run |
| Session replay and heatmaps | Replay on web, iOS, Android, React Native and Flutter. Free: 10k replays a month. Growth: 20k included, up to 500k with the add-on. Replays are kept 30 days. Console logs are on by default and network capture is off by default. Heatmaps (click maps and coordinate heatmaps) cost no extra events, need Session Replay on, and draw only from recorded sessions | Pro, web only. Recordings go to an R2 bucket in your account, every input is masked, and recording can wait for cookie consent. Click maps and scroll depth are drawn over your real https page | Mobile replay, and replay with network and console capture |
| Experiments and flags | Experiments and feature flags on every plan. Free: 1k monthly experiment users and 10 active flags. Growth: 5k included, up to 100k bought, 50 flags, or 500 with purchased volume. The docs list frequentist, sequential, CUPED and other methods, web experiments without code, and SDKs for web, mobile and servers, with OpenFeature providers | Pro, web and iOS. Each version is judged on revenue per visitor and on a goal. No flag call from a server or an app. See [FounderData vs PostHog](posthog.md#side-by-side) for the detail | Flags in your backend or Android app, and the statistics options |
| Page speed | The pricing page and docs index list no page speed report, and a search of its docs for web vitals finds no page about it | Core Web Vitals from real visitors: the 75th percentile of LCP, INP, CLS, FCP and TTFB with Google's rating, overall, per device and per page. Core collects them and serves them over the API and MCP, and the Page speed card is in Pro | |
| Tracker size | `mixpanel-2-latest.min.js`, version 2.87.0, was 128,642 bytes and 41,771 bytes gzipped on 14 December 2026. Session Replay and other modules load as separate files from the same CDN | `script.js` is 15,554 bytes, 6,670 gzipped | |
| Search Console | Its pricing page, docs index and a docs search list no Search Console connection | In Pro, with 16 months of queries next to visits and revenue per page | |
| Agents | The MCP server at `mcp.mixpanel.com/mcp` (EU and India have their own hosts) is on Free, Growth and Enterprise. Its tools page lists 73 tools that read and write: queries, dashboards, Lexicon edits, cohorts, metrics, experiments and flags. Sign in through the browser with OAuth, or use a service account. New Free and Growth accounts have it on by default, and every change lands in the audit log. A built-in AI analyst, Mixpanel Agent, runs in the app on every plan | An MCP server at `/mcp` on your own Worker, with scoped keys: 10 tools in core, 41 with Pro, and fourteen workflows. A key without `read:revenue` sees no money. A key with `notes:write` can log a change, and FounderData compares the days after it with the days before. See [MCP](../MCP.md) | An analyst built into the app and agents that edit your tracking plan, flags and dashboards |
| Teams | All three plans list unlimited seats. Organization roles are Owner, Admin, Billing Admin and Member on Growth and Enterprise, and only Owner and Billing Admin on Free. Report-level permissions, SAML SSO and SCIM need Growth or above. HIPAA tools and a custom data retention policy are Enterprise | One admin password and one shared viewer password in core. Pro adds teammates with their own login, each an owner or a viewer for every site | Roles per project, SSO and audit logs for a larger team |
| Apps | SDKs for iOS (Swift, Apache 2.0, version 7.x needs iOS 15 or later), Android (Apache 2.0), React Native and Flutter. Autocapture covers screen views, and clicks if you turn them on | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android | Android, React Native and Flutter apps |
| Import and export | A GA4 guide that loads history through the BigQuery warehouse connector, and an Amplitude guide. Raw event export and CSV export are on every plan. The Query API needs Growth, and Data Pipelines to a warehouse is a paid add-on | Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). CSV export of every panel, visit, event, payment and subscription | Bringing GA4 or Amplitude history in |

## What FounderData does not do

- **No hosted version.** There is no signup page. You deploy it to your own Cloudflare account, and that needs a
  terminal.
- **No event analysis at scale.** FounderData has a fixed set of reports, custom dashboards that your agent builds with
  the `query` tool, and CSV exports. It has no user cohort builder, no flow chart, no group analytics and no
  warehouse connectors.
- **One identifier for a person needs your help.** Without cookies, a visitor is a new id every day. A signed-in person
  is joined across days only when your site calls `identify()`.
- **No Mixpanel or GA4 import.** Only a Plausible-format export or a DataFast read comes in. Your Mixpanel history stays
  in Mixpanel, and you can export it from there.
- **No EU-only processing.** The database can be pinned to the EU. The Worker still runs near each visitor. There is no
  India region option.
- **No flags or experiments outside the browser and the iOS app.** Your server cannot ask for a flag.
- **No replay or click maps for apps.** Recordings and click maps are web only, and there is no Android SDK.
- **Logins for a team are in Pro.** Core has one admin password and one viewer password. There is no SSO.
- **Fewer MCP tools, and not the same ones.** 41 with Pro against the 73 on Mixpanel's tools page.

## Moving over

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Mixpanel's snippet. The two can run side by side while you compare numbers. Expect different
   visitor counts, because Mixpanel counts distinct ids it keeps in a cookie or local storage and FounderData counts daily visitor ids.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
4. Export what you want to keep from Mixpanel, such as raw events or report CSVs. FounderData cannot read them.
   Mixpanel's docs say the Raw Event Export API and CSV export are on every plan, and the Query API needs Growth.
5. Keep Mixpanel running for the questions only it answers, with its free allowance or a smaller plan. Remove its snippet
   when you are done, and turn on in Settings what you use from Pro. In Pro, connect
   [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe), [Page speed](../GUIDE.md#page-speed)
  and [Retention and lifecycle](../GUIDE.md#retention-and-lifecycle) in the guide
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

Mixpanel's pages, read on 14 December 2026:

- [Pricing](https://mixpanel.com/pricing/): plans, event tiers and prices, seats, replays, experiments and flags, MCP, data residency, retention, roles, startup program
- [Pricing docs](https://docs.mixpanel.com/docs/pricing): what counts as an event, excluded events, overage, billing
- [MTU billing](https://docs.mixpanel.com/docs/pricing/legacy-mtu-billing): the monthly tracked user plan
- [EU residency](https://docs.mixpanel.com/docs/privacy/eu-residency) and [India residency](https://docs.mixpanel.com/docs/privacy/in-residency): ingestion hosts, the US collaboration service, how to request India
- [GDPR compliance](https://docs.mixpanel.com/docs/privacy/gdpr-compliance): event and replay retention
- [JavaScript SDK](https://docs.mixpanel.com/docs/tracking-methods/sdks/javascript): cookie and local storage persistence, opt out, geolocation, the CDN snippet
- [Identity management](https://docs.mixpanel.com/docs/tracking-methods/id-management): `distinct_id`, identity merge, Simplified ID Merge
- [Funnels](https://docs.mixpanel.com/docs/reports/funnels), [Retention](https://docs.mixpanel.com/docs/reports/retention), [Flows](https://docs.mixpanel.com/docs/reports/flows) and [Cohorts](https://docs.mixpanel.com/docs/users/cohorts)
- [Revenue Analytics](https://docs.mixpanel.com/docs/features/revenue-analytics) and [Stripe](https://docs.mixpanel.com/docs/tracking-methods/integrations/stripe): warehouse-based revenue, the Cloud Function guide, Vendo
- [Session Replay](https://docs.mixpanel.com/docs/session-replay) and [Heatmaps](https://docs.mixpanel.com/docs/session-replay/heatmaps): platforms, allowances, retention, billing
- [Experiments](https://docs.mixpanel.com/docs/experiments) and [Feature Flags](https://docs.mixpanel.com/docs/featureflags): plan allowances
- [MCP server](https://docs.mixpanel.com/docs/mcp) and [Mixpanel Agent](https://docs.mixpanel.com/docs/mixpanel-agent): 73 tools, regions, sign-in, defaults, audit log
- [Roles and permissions](https://docs.mixpanel.com/docs/orgs-and-projects/roles-and-permissions): organization roles by plan
- [Swift SDK](https://docs.mixpanel.com/docs/tracking-methods/sdks/swift), [Android SDK](https://docs.mixpanel.com/docs/tracking-methods/sdks/android) and [Autocapture](https://docs.mixpanel.com/docs/tracking-methods/autocapture)
- [Migrating from Google Analytics](https://docs.mixpanel.com/docs/migration/google-analytics), [Migrating from Amplitude](https://docs.mixpanel.com/docs/migration/amplitude) and [Export all your data](https://docs.mixpanel.com/docs/export-methods/export-all-data)
- [Mixpanel's JavaScript library](https://cdn.mxpnl.com/libs/mixpanel-2-latest.min.js): size measured with `curl`
