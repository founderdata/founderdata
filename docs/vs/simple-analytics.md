# FounderData vs Simple Analytics

Simple Analytics is hosted web analytics with the data stored in the Netherlands. It sets no
cookies and creates no visitor id at all: it counts a visitor by the referrer of each pageview. It has a free plan and
one paid plan from $20 a month. It has events, goals, funnels, a Google Analytics 4 importer, an API and an MCP server
that works on every plan.

We make FounderData, so read this page with that in mind. FounderData runs on your own Cloudflare account, ties every
visit to the payments that came after it, and lets your AI agent read the numbers over MCP. It is built for people who
sell something. If you want a hosted dashboard with nothing to deploy, a tracker that never builds a visitor id, or a
free plan with a badge on your site, Simple Analytics fits and FounderData does not.

Checked on 14 December 2026, from Simple Analytics' pricing, features and documentation pages and its GitHub
organization (see [Sources](#sources)). They may have changed, so check them before you decide. For a shorter note on
other web analytics tools, see [FounderData vs Plausible](plausible.md#a-note-on-fathom-umami-and-posthog).

## Side by side

| | Simple Analytics | FounderData | Keep Simple Analytics for |
| --- | --- | --- | --- |
| Hosting | Hosted only. Its Plausible comparison page says it is "a hosted product, not open source". Its user-facing scripts are MIT-licensed on GitHub. Its docs describe no self-hosting | Your own Cloudflare account: a Worker and a D1 database. No hosted version. `npm run setup` takes Node.js 20 and a free Cloudflare account | A service with nothing to deploy |
| Price | Free plan: 1 user, 5 websites, 1 month of history, and a badge on your site. Self-serve plan: $20 a month with the estimate at 100k pageviews, on a slider that ends at 2.5M. It includes 1 user, and each extra user is $20 a month. Yearly billing shows "2 months free". 14-day trial without a card. Enterprise is custom, with a free 30-day trial next to GA4. You can pay in euros, dollars or pounds. The pricing page text does not state the website count or the history of the paid plan, and the price at other slider positions loads in the browser | Core is free under MIT. FounderData Pro is €99.99 or $99.99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) | A free hosted plan for 5 small sites |
| What counts toward the limit | The pricing FAQ bills on "data points" and does not define the term. It sets your price from the last month, then the average of the previous three. The free plan has unlimited pageviews under a fair use policy | Nothing is metered by FounderData. Cloudflare's limits apply | |
| Where the data lives | The EU, with the main infrastructure in the Netherlands. Its data security page names Worldstream, a Dutch company, as the host and says the data never leaves the Netherlands. A CDN in Slovenia (Bunny) serves the script. The legacy AI chat sends aggregated stats to OpenAI, only after you agree | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the Cloudflare data center nearest the visitor, so the data is stored in the EU and not processed only there. See [Privacy](../PRIVACY.md) | Data kept in one EU country |
| Cookies and visitor id | No cookies, no local storage, no fingerprinting. It drops the IP address, does not hash it, and gets the country from the visitor's time zone. It derives no visitor id. A pageview counts as unique when its referrer is empty or on another host, so "visitors" are unique pageviews, and it cannot recognize a returning person, not even on the same day | No cookies by default. The visitor id is a hash with a daily-rotating salt, and the IP is never stored. Cookies only when your site turns them on after consent | Counting with no visitor id of any kind |
| How long data stays | Free plan: the dashboard shows the last month and older data is deleted. Paid plans: "depends on your plan", and the pricing page text gives no figure. Data of a deleted account is permanently deleted after 90 days | You set it. Visits and events go after 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted | |
| Revenue and attribution | Its docs list no revenue report and no payment provider. One events page shows a Circle paywall snippet that records a successful payment as an event. A page on sessions shows an event sent with `price` and `currency` fields. It says plainly that Simple Analytics cannot tell you that a Friday purchase came from Monday's ad click, because that needs tracking across visits | Payment webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, credited to the buyer's last visit from a real source. Source panels can credit the first visit instead. Renewals and refunds count. Without cookies, linking a signup to its earlier visits needs `identify()`. MRR, churn and cohorts are in Pro | |
| Goals and funnels | Goals need a plan that includes them, and the pricing page text does not say which. A goal is a filter on pageviews or events. A funnel has several steps, and each step counts on its own, so it is an aggregate funnel and not the same people followed from step to step. Its sessions page lists retention, cohorts and user-level funnels as things it does not do | Goals and funnels in core. Pro adds web retention and lifecycle, and Paths of up to 3 pages | Aggregate funnels with no per-person data |
| Session replay and heatmaps | The features page, pricing page and docs index list neither | Pro, web only. Recordings go to an R2 bucket in your account, every input is masked, and recording can wait for cookie consent. Click maps and scroll depth are drawn over your real https page | |
| Page speed | Its pages list no page speed report | Core Web Vitals from real visitors: the 75th percentile of LCP, INP, CLS, FCP and TTFB with Google's rating, overall, per device and per page. Core collects them and serves them over the API and MCP, and the Page speed card is in Pro | |
| Tracker size | `latest.js` was 9,627 bytes and 4,800 bytes gzipped on 14 December 2026. The lighter `light.js`, which has fewer features, was 3,675 and 2,050. Its docs give about 4.7 KB and 2.0 KB gzipped | `script.js` is 15,554 bytes, 6,670 gzipped | The smaller script |
| Search Console | Its pages do not mention Search Console. Its MCP tools can split visits from search engines into paid and organic, from the referrer | In Pro, with 16 months of queries next to visits and revenue per page | |
| Visits from AI tools | An AI chat site such as `chatgpt.com` is a referrer you can filter on, and the MCP page asks "How many visitors came from ChatGPT in the last 90 days". Its docs describe no separate AI report | A Channel AI and AI assistants under Referrer. Pro's Content tab lists ChatGPT, Claude, Perplexity, Gemini and Copilot with visitors, customers and revenue | |
| Agents | An MCP server at `mcp.simpleanalytics.com/mcp/v1`, on every plan including Free, with login through your browser. The tools page lists 53 tools. They read stats, goals and events, and create goals, annotations, email reports and custom views, add websites and check the script. They cannot delete anything, change billing or manage users. A Query API, a Raw Data export API (on plans that include it) and a Management API need an API key. A dashboard AI chat is marked legacy | An MCP server at `/mcp` on your own Worker, with scoped keys: 10 tools in core, 41 with Pro. A key without `read:revenue` sees no money. A key with `notes:write` can log a change, and FounderData compares the days after the change with the days before and answers better, worse or inconclusive. See [MCP](../MCP.md) | A hosted MCP server with a browser login and a tool that installs and checks the script |
| Teams | The free plan has 1 user. A paid plan includes 1, and each extra user is $20 a month. Roles are owner, admin, analyst, developer, finance manager and viewer, and a member can be limited to chosen websites. SAML single sign-on for Okta and Microsoft Entra is in the docs, and Okta's guide says to ask support if the setting is not shown. Public stats pages, email reports and embedded charts are in the docs | One admin password and one shared viewer password in core. Pro adds teammates with their own login, each an owner or a viewer for every site | Roles per person, public stats pages and email reports |
| Apps | A Swift package (MIT) tracks screens as pageviews and named events from an iOS app, under a placeholder website name you add in the dashboard. Its last commit was on 4 January 2025. Its docs list no Android SDK | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android | |
| Import | A GA4 importer that takes `page_view` events only, with no other events, no user data and no ad attribution. It stops at your first Simple Analytics pageview. No one-click Plausible import. Export as CSV, TSV, JSON, NDJSON, Avro or Parquet needs a plan with the Export API | No Simple Analytics import. See Moving over | Bringing GA4 pageview history into the dashboard |

## What FounderData does not do

- **No hosted version.** There is no signup page. You deploy it to your own Cloudflare account, and that needs a
  terminal.
- **No free hosted plan.** The free part is core, which you run yourself.
- **A visitor id exists.** FounderData hashes the IP address and user agent with a salt that rotates daily. Simple
  Analytics says it derives no visitor id at all.
- **No EU-only processing.** The database can be pinned to the EU. The Worker still runs near each visitor.
- **No Simple Analytics import.** Only a Plausible-format export or a DataFast read comes in
  ([IMPORT.md](../IMPORT.md)). Your Simple Analytics history stays in Simple Analytics.
- **No GA4 import.** Simple Analytics' importer reads GA4 pageviews. FounderData has none for Google Analytics.
- **Logins for a team are in Pro.** Core has one admin password and one viewer password.
- **Search Console is in Pro.**
- **A larger tracker.** 6,670 bytes gzipped against Simple Analytics' 4,800, or 2,050 for its light script.
- **No Android SDK.** Apps are iOS only, and recordings and click maps are web only.

## Moving over

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Simple Analytics' script. The two can run side by side while you compare numbers. Expect
   different visitor counts, because Simple Analytics counts unique pageviews and FounderData counts daily visitor ids.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
4. Keep Simple Analytics running until FounderData has the weeks of history you need. Export what you want to keep from
   its export page, because FounderData cannot read it, and the raw export needs a plan that includes the Export API.
5. Remove Simple Analytics' script when you are done, and turn on in Settings what you use from Pro. In Pro, connect
   [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe) and [Page speed](../GUIDE.md#page-speed)
  in the guide
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

Simple Analytics' pages, read on 14 December 2026:

- [Pricing](https://www.simpleanalytics.com/pricing): plans, prices, estimator, users, trial, free plan limits, data points, payment currencies
- [Features](https://www.simpleanalytics.com/features): events, goals and funnels, email reports, embedded charts, GA4 import, export
- [MCP server](https://www.simpleanalytics.com/features/mcp) and [AI assistant](https://www.simpleanalytics.com/features/ai): what the MCP server does and which plans have it
- [API](https://www.simpleanalytics.com/api): Query, Raw Data and Management APIs
- [Simple Analytics vs Plausible](https://www.simpleanalytics.com/plausible-alternative): hosted only, not open source
- [Sessions without consent](https://www.simpleanalytics.com/sessions-without-consent): no visitor id, aggregate funnels, no cross-visit attribution, the `price` and `currency` event example
- [Switch from Google Analytics](https://www.simpleanalytics.com/migrate-from-google-analytics): what the GA4 import brings and leaves out
- [Security](https://www.simpleanalytics.com/security): retention by plan, deletion after 90 days
- [What we collect](https://docs.simpleanalytics.com/what-we-collect): cookies, IP addresses, user agents, country, IDs
- [Unique visits](https://docs.simpleanalytics.com/explained/unique-visits): how a visitor is counted
- [Data security and ownership](https://docs.simpleanalytics.com/data-security-and-ownership) and [Protecting your data](https://docs.simpleanalytics.com/protecting-your-data): hosting in the Netherlands, the CDN, the opt-in AI chat, retention
- [Events](https://docs.simpleanalytics.com/events) and [Goals](https://docs.simpleanalytics.com/goals): event syntax, the Circle paywall snippet, goal fields
- [AI chat](https://docs.simpleanalytics.com/ai-chat): the legacy chat and the data sent to OpenAI
- [MCP server](https://docs.simpleanalytics.com/mcp) and [All tools](https://docs.simpleanalytics.com/tools): 53 tools, what an app cannot do, filters on AI chat referrers
- [Export your data](https://docs.simpleanalytics.com/export-data) and [Import Google Analytics data](https://docs.simpleanalytics.com/import-google-analytics-data)
- [Team roles](https://docs.simpleanalytics.com/explained/team-roles) and [Okta SAML SSO](https://docs.simpleanalytics.com/okta-saml-sso) (Entra is in the docs menu)
- [Swift package](https://docs.simpleanalytics.com/install-simple-analytics-with-swift) and [simpleanalytics/swift-package on GitHub](https://github.com/simpleanalytics/swift-package): MIT, last commit 4 January 2025
- [Light script](https://docs.simpleanalytics.com/light): the sizes its docs give
- [simpleanalytics/scripts on GitHub](https://github.com/simpleanalytics/scripts): MIT license
- [Simple Analytics' tracker script](https://scripts.simpleanalyticscdn.com/latest.js) and [light script](https://scripts.simpleanalyticscdn.com/light.js): size measured with `curl`
