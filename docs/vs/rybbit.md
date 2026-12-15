# FounderData vs Rybbit

Rybbit is open-source web and product analytics under the AGPL-3.0 license. You can use Rybbit Cloud, or run it yourself
with Docker Compose on a server with ClickHouse, PostgreSQL and Redis. It counts visits without cookies and has goals,
funnels, journeys, retention, Web Vitals, error tracking and user profiles. On the Pro plan it also records session
replays. It has a hosted MCP server with 44 tools that can read and change your analytics.

We make FounderData, so read this page with that in mind. FounderData runs on your own Cloudflare account, ties every
visit to the payments that came after it, and lets your AI agent read the numbers over MCP. It is built for people who
sell something. If you want a hosted dashboard, an analytics server you run on Docker, session replay on its Pro plan, or an
agent that can create goals and funnels for you, Rybbit fits and FounderData does not.

Checked on 16 December 2026, from Rybbit's pricing page, its documentation, its feature pages and its GitHub repository
(see [Sources](#sources)). They may have changed, so check them before you decide. For a shorter note on other web
analytics tools, see [FounderData vs Plausible](plausible.md#a-note-on-fathom-umami-and-posthog).

## Side by side

| | Rybbit | FounderData | Keep Rybbit for |
| --- | --- | --- | --- |
| Hosting | Rybbit Cloud, or self-hosted under AGPL-3.0 with Docker Compose: Caddy, ClickHouse, PostgreSQL, Redis, a backend and a client container. The quick start asks for a VPS with at least 2 GB of RAM and a domain with HTTPS. It was tested on Ubuntu 24 LTS (x86_64), and an ARM server must be at least ARMv8.2-A. Its docs give 30 to 120 minutes for a self-hosted setup, with regular updates | Your own Cloudflare account: a Worker and a D1 database. No hosted version, no Docker image and no ClickHouse or PostgreSQL option. `npm run setup` takes Node.js 20 and a free Cloudflare account | A hosted version, and a server stack you already run |
| Price | Cloud has no free plan, only a 7-day trial with no charge until it ends. Standard is $13 a month billed annually, shown at the page's default of 100,000 monthly pageviews: up to 5 websites, up to 3 team members, 3 years of data. Pro is $26 a month billed annually: unlimited websites, session replays, 5 years of data, a 5x higher API rate limit and priority support. Enterprise is custom, with SSO, a dedicated isolated instance, on-premise installation and whitelabeling. The page says "4 months free" on the annual toggle. Its text shows no monthly-billing price, and the price at other slider positions loads in the browser. Self-hosting costs your server | Core is free under MIT. FounderData Pro is €99.99 or $99.99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) | A hosted plan that includes session replay |
| What counts toward the limit | Events, per organization and calendar month in UTC: pageviews, custom events, web vitals, outbound link clicks, and autocaptured button clicks, copies, form submits and input changes. Over the limit, "its sites stop collecting until the next month or until you upgrade". Bot traffic that bot detection filters out does not count. The pricing slider is labeled in pageviews and the billing docs count events | Nothing is metered by FounderData. Cloudflare's limits apply | |
| Where the data lives | Rybbit Cloud runs on Hetzner servers. Its subprocessor page lists Germany and Finland for the application and database servers, and the Netherlands for encrypted backups, all in the EU. It also says Rybbit is operated by a US company and that some subprocessors process personal data outside the EEA, under Standard Contractual Clauses. Self-hosted data lives on your server | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the Cloudflare data center nearest the visitor, so the data is stored in the EU and not processed only there. See [Privacy](../PRIVACY.md) | |
| Cookies and visitor id | Its pricing page lists "No cookies required". The visitor id is "a unique identifier generated from a hash of the visitor's IP address and browser user-agent". The docs name no salt. The script docs mention localStorage keys, among them an opt-out key. Country, region and city come from IP geolocation. Its MCP page says visitor IP addresses are returned "where a site has IP tracking enabled", so a site can store them | No cookies by default. The visitor id is a hash with a daily-rotating salt, and the IP is never stored. Cookies only when your site turns them on after consent | |
| How long data stays | Cloud: 3 years on Standard, 5 years on Pro, infinite on Enterprise. The pages we read give no figure for a self-hosted install | You set it. Visits and events go after 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted | |
| Revenue and attribution | Its pricing page, docs and comparison table list no revenue report and no payment provider connection. Custom events carry JSON properties, and its goal and funnel docs use event names such as `purchase_completed`, so a purchase can be sent as an event | Payment webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, credited to the buyer's last visit from a real source. Source panels can credit the first visit instead. Renewals and refunds count. Without cookies, linking a signup to its earlier visits needs `identify()`. MRR, churn and cohorts are in Pro | |
| Goals and funnels | Goals on a path, an event or an autocapture, with conversion stats. Funnels with page and event steps. Journeys and retention are listed on the pricing page, and its comparison page marks goals, funnels, journeys and retention as in every current Cloud plan. Segments, annotations and bot detection are in the docs | Goals and funnels in core. Pro adds web retention and lifecycle, and Paths of up to 3 pages | Autocapture goals and saved segments |
| Session replay and heatmaps | Replay is on Pro and Enterprise on Cloud, and included when you self-host. Pro includes replays equal to 10% of the monthly event allowance, such as 10,000 a month on the 100k plan. It records with rrweb, samples 100% of sessions by default, masks all inputs by default and caps a session at 50 MB. Replay ignores the script's URL skip and mask patterns and records the full URL with its query string. Its pricing page lists no heatmaps | Pro, web only. Recordings go to an R2 bucket in your account, every input is masked, and recording can wait for cookie consent. Click maps and scroll depth are drawn over your real https page. Each visit can be filtered by paying customer, error issue or funnel step | Replay on a hosted plan, and replay when you self-host on a server you already run |
| Page speed | Web vitals are on Cloud Standard and Pro, and its comparison page marks them Cloud. Its feature page lists LCP, INP and CLS at P75, P90 and P99, by device, browser, operating system and region, and its MCP tool also returns FCP and TTFB | Core Web Vitals from real visitors: the 75th percentile of LCP, INP, CLS, FCP and TTFB with Google's rating, overall, per device and per page. Core collects them and serves them over the API and MCP, and the Page speed card is in Pro | P90 and P99, and a map of vitals by region |
| Tracker size | `script.js` from Rybbit Cloud was 37,351 bytes and 11,789 bytes gzipped on 16 December 2026. Its docs state no size | `script.js` is 15,554 bytes, 6,670 gzipped | |
| Search Console | Google Search Console data on the dashboard is Cloud only. Its MCP tools return clicks, impressions, CTR and average position by query, page, country, device or date, up to 25,000 rows, from the property you connect | In Pro, with 16 months of queries next to visits and revenue per page | |
| Bots and AI tools | A Bots page, on Cloud only, covers AI agents, AI crawlers and "visits sent back" from AI products, per operator. It counts only bots that run JavaScript. Crawlers that fetch HTML and run nothing reach Rybbit only if your server reports them through the tracking API | A Channel AI and AI assistants under Referrer. Pro's Content tab lists ChatGPT, Claude, Perplexity, Gemini and Copilot with visitors, customers and revenue. For crawlers, your server forwards bot hits to an endpoint, and FounderData counts them per bot and page. No IP is received | A ready-made page of AI agent and crawler reads |
| Agents | A hosted MCP server at `https://app.rybbit.io/api/mcp` on Cloud, or `/api/mcp` on your own domain when self-hosted. It has 44 tools that read and write: overview, breakdowns, live stats, errors, web vitals, retention, journeys, Search Console, raw sessions and events, read-only ClickHouse SQL, and create, update or delete for sites, goals, funnels, user profiles, members and teams. Login through OAuth or an API key with `resource:action` scopes, so a read-only key is possible. Destructive tools carry a hint so clients ask first. The MCP page names no plan, and the billing page says API keys need Standard or Pro. A separate REST API is in beta | An MCP server at `/mcp` on your own Worker, with scoped keys: 10 tools in core, 41 with Pro, and fourteen workflows. A key without `read:revenue` sees no money. A key with `notes:write` can log a change, and FounderData compares the days after it with the days before. Its `query` tool takes up to 2 dimensions and no SQL. See [MCP](../MCP.md) | An agent that creates goals and funnels, runs SQL, and signs in with OAuth |
| Teams | Standard has up to 3 team members. Its pricing page says Pro has unlimited, and its billing docs say 100. Roles run from owner and admin down to viewer, a member can be limited to chosen sites, and teams group sites. SSO is Enterprise. Public dashboards and private share links are in the docs. A self-hosted instance sends no email, so an admin creates each user directly | One admin password and one shared viewer password in core. Pro adds teammates with their own login, each an owner or a viewer for every site | Roles per person, teams and public dashboards |
| Apps | The repository has a React Native SDK, `@rybbit/react-native`. We found no Swift or Android SDK | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android | React Native apps |
| Import | Imports from Umami and Simple Analytics (CSV) and Plausible (ZIP). Cloud Standard reaches back 24 months and Pro 60 months, and each imported event counts against the month it happened in. Self-hosted has no window and no quota. The pages we read describe no export of its own data | No Rybbit import. Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). CSV export of every panel, visit, event, payment and subscription | Bringing Umami, Simple Analytics or Plausible history into the dashboard |

## What FounderData does not do

- **No hosted version.** There is no signup page. You deploy it to your own Cloudflare account, and that needs a
  terminal. Rybbit Cloud has a 7-day trial.
- **No Docker, ClickHouse or PostgreSQL.** FounderData runs on Cloudflare Workers and D1 only.
- **No Rybbit import.** Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). Your
  Rybbit history stays in Rybbit, even though Rybbit itself imports Umami, Simple Analytics and Plausible.
- **No raw SQL for an agent.** The `query` tool takes metrics and up to 2 dimensions. Rybbit's `run_query` tool runs
  read-only ClickHouse SQL.
- **No agent writes to sites, goals, funnels or members.** Rybbit's MCP tools create, update and delete them.
  FounderData's write scopes cover notes, research, the plan, dashboards, alert rules and mail, not site settings
  ([MCP](../MCP.md)).
- **Logins for a team are in Pro.** Core has one admin password and one viewer password.
- **No React Native SDK and no Android SDK.** Apps are iOS only, and recordings and click maps are web only.
- **No Bots page for AI crawlers in the dashboard.** FounderData counts the bot hits your server forwards, and lists AI
  crawler hits and AI citations separately.
- **Replay and click maps need Pro.** Rybbit includes replay on its $26 plan and in a self-hosted install.

## Moving over

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Rybbit's script. The two can run side by side while you compare numbers. Expect different
   counts, because Rybbit counts events against a monthly limit and builds a visitor id from the IP address and user
   agent, and FounderData counts daily visitor ids.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
4. Keep Rybbit running until FounderData has the weeks of history you need. FounderData cannot read Rybbit, and the
   pages we read describe no export from it. Rybbit's API and its MCP `get_sessions` and `get_events` tools list raw
   sessions and events, so a script can copy what you want to keep before you cancel.
5. Remove Rybbit's script when you are done, and turn on in Settings what you use from Pro. In Pro, connect
   [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe) and [Page speed](../GUIDE.md#page-speed)
  in the guide
- [Recordings](../GUIDE.md#people-and-recordings-pro) and
  [Click maps and scroll depth](../GUIDE.md#click-maps-heatmaps-and-scroll-depth-pro)
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

Rybbit's pages, read on 16 December 2026:

- [Pricing](https://rybbit.com/pricing): plans, prices, limits, trial, features by plan, retention, "No cookies required"
- [Introduction](https://rybbit.com/docs): what Rybbit is, the script tag, Docker setup
- [Billing](https://rybbit.com/docs/billing-settings): plan limits, trial, events counted, what happens over the limit, sites without a plan
- [Comparison](https://rybbit.com/docs/comparison) and [Self-hosted vs Cloud](https://rybbit.com/docs/self-host-vs-cloud): which features are on which plan, Cloud only features, setup time, email on self-hosted instances
- [Self-hosting quick start](https://rybbit.com/docs/self-hosting) and [manual Docker Compose setup](https://rybbit.com/docs/self-hosting-guides/self-hosting-manual): VPS size, Docker, domain, Ubuntu and ARM notes
- [Tracking script](https://rybbit.com/docs/script): the script tag, replay attributes, localStorage keys, the 50 MB replay cap
- [Definitions](https://rybbit.com/docs/definitions): how the user id is made
- [MCP](https://rybbit.com/docs/mcp) and [MCP Server feature page](https://rybbit.com/features/mcp): the endpoint, 44 tools, read and write, OAuth and scoped keys, Search Console tools
- [API getting started](https://rybbit.com/docs/api/getting-started): API keys, roles, scopes, beta status
- [Data import](https://rybbit.com/docs/data-import) and [Roadmap](https://rybbit.com/docs/roadmap): supported sources, windows and quotas
- [Goals](https://rybbit.com/docs/goals) and [Funnels](https://rybbit.com/docs/funnels): goal types and event steps
- [Bots](https://rybbit.com/docs/feature-guides/bots): the AI and agents view, Cloud only, JavaScript bots only
- [Session replay](https://rybbit.com/features/session-replay) and [Web vitals](https://rybbit.com/features/web-vitals): replay quota, percentiles and breakdowns
- [Security](https://rybbit.com/security) and [Subprocessors](https://rybbit.com/subprocessors): hosting in Germany and Finland, backups in the Netherlands, transfers
- [Rybbit on GitHub](https://github.com/rybbit-io/rybbit): AGPL-3.0 (`LICENSE.md`), `docker-compose.yml` services, the React Native SDK
- [Rybbit Cloud's tracker script](https://app.rybbit.io/api/script.js): size measured with `curl`
