# FounderData vs Outflare

Outflare is an open-source app for running a company with AI agents. Website analytics, SEO, AI visibility, paid ads,
cold email, a shared inbox, customer records and partner programs sit in one place, and its home page lists money,
people and goals modules too. The engine and web app are AGPL-3.0, and the SDKs and MCP server are Apache-2.0. You can
self-host it with Docker Compose (one Go binary and Postgres) or use Outflare Cloud, which is free during early access.

We make FounderData, so read this page with that in mind. FounderData is narrower: analytics for websites and iOS apps,
revenue attribution, and in Pro the search, AI answer, ads and email tools around them, on your own Cloudflare account.
On breadth and on price, Outflare is ahead: its self-hosted engine is free, and FounderData Pro is paid. If you want a
CRM, cold email, a hosted app or a server you run on Docker, Outflare fits and FounderData does not.

Checked on 24 December 2026, from Outflare's website, documentation and GitHub repository (see [Sources](#sources)).
Its site carries an "alpha" label and it changes often, so check those pages before you decide. FounderData figures come
from this repository on the same day.

## What Outflare does well

- **One workspace for growth work.** Besides analytics and SEO it sends cold email sequences across many mailboxes,
  keeps an inbox, a CRM and a partner program, and tracks social followers and reviews.
- **Reads the tools you already have.** Its analytics dashboard reads Google Analytics 4, Search Console, PostHog,
  Plausible and ten other tools side by side.
- **Its own site crawler.** OutflareBot finds broken links, redirects and noindex pages with no third-party account.
- **Agents with an approval queue.** A connected AI app signs in with OAuth, and each change it makes waits for your yes
  until you turn that off.
- **Product analytics in the free engine.** Funnels, retention, session recordings, heatmaps, errors, feature flags and
  A/B tests.

## Side by side

| | Outflare | FounderData |
| --- | --- | --- |
| Hosting | Outflare Cloud, or self-hosted with Docker Compose: the engine and Postgres 16. Its docs say 1 vCPU and 1 GB of RAM is enough to start. Session recordings also need S3-compatible storage | Your own Cloudflare account: a Worker and a D1 database. No hosted version and no Docker image |
| License and price | Engine and web app AGPL-3.0, SDKs and MCP server Apache-2.0. Self-hosted is free. Cloud is free during early access, and the pricing page says "We may charge for Outflare Cloud one day." Its usage guide already mentions a monthly allowance for a Free plan on Cloud | Core is free under MIT. FounderData Pro is €99.99 or $99.99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) |
| Cloud only | Agents that keep working toward a target (brand agent, PR autopilot), a lead finder and ordering outreach mailboxes, among others | No Cloud. Core and Pro both run on your account |
| Analytics | Its own website script, plus imports of daily numbers from 14 analytics tools | Its own web script and Swift SDK. Imports Plausible-format history and reads DataFast ([IMPORT.md](../IMPORT.md)) |
| Cookies and IP | A first-party cookie, only with consent. By default, visitors in the EEA, Switzerland and the UK and those sending Global Privacy Control get none until they accept. It says it stores no IP address or user agent with a visit. It can show the consent banner for you | No cookies by default for anyone. The visitor id is a daily-rotating hash and the IP is never stored. Cookies only when your site turns them on after consent. No consent banner of its own |
| Payments | Stripe, by sign-in or restricted key. Its revenue guide also names Paddle and Chargebee. Other payments go in through its transactions API or an order event from your server. On 24 December its Stripe guide said "Not yet tested against a live Stripe account" | Webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, plus an API for the rest |
| Attribution | Five models, switchable, over a 90-day lookback: last non-direct touch by default, first touch, linear, 40/20/40 and time decay. Cost per channel from connected ad accounts | Last visit from a real source, with first touch as an option on source panels. Ad spend, MER and CAC are in Pro |
| Subscription revenue | Recurring revenue and its movement, retention, renewals, revenue at risk and a quarterly forecast | MRR, churn, LTV and cohorts in Pro, with ChartMogul and RevenueCat history imports. No revenue forecast |
| Tracker size | `site.js` as Outflare Cloud served it on 24 December was 112,561 bytes, comments included, and 36,009 gzipped | `script.js` as built is 15,567 bytes, 6,687 gzipped |
| Mobile apps | SDKs for iOS, Android, React Native and Flutter, not yet on package registries. App events never count as revenue: your server sends payments | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android. App reports and App Store sales are in Pro |
| App Store | Apple Ads is one of its ad connections. Its reviews guide says App Store reviews come next. We found no App Store sales or keyword rank report on the pages we read | In Pro: App Store sales, Apple Search Ads, keyword ranks, ratings and reviews |
| SEO | Search Console by page and query, up to 16 months. Rank tracking weekly or daily on your DataForSEO (about $0.02 a check of the top 100) or Geonode (about $0.005) account. Backlinks and competitors from Ahrefs or DataForSEO. Its own crawler | In Pro: Search Console, 16 months of queries. Up to 200 keywords a site, checked daily on your DataForSEO account. A page audit of a file your crawler pushes. No crawler, no backlink collection |
| AI visibility | ChatGPT and Gemini as people see them, through your DataForSEO account (about $0.004 an answer), and models through your own AI keys. Source pages, competitors, AI referrals and AI crawler counts from Cloudflare logs or your server | In Pro: OpenAI, Anthropic, Gemini, Perplexity and Google AI Overviews with your own keys or DataForSEO login, share of voice, cited pages and AI crawler hits your server forwards |
| Email and CRM | Cold email, lifecycle email through your Amazon SES, Postmark or Resend account, journeys, a CRM with deals, meetings from your calendar | In Pro: sending and an inbox on your own domains through Cloudflare. No broadcasts, sequences, contact lists, open tracking or CRM |
| Ads | Spend and clicks from Google, Meta, Microsoft, LinkedIn, Reddit, X and other ad platforms, and conversions sent back to them | In Pro: Meta ads with the Conversions API, Apple Search Ads, and other channels through a script, CSV or API |
| Agents | MCP at `app.outflare.ai/mcp` or on your own server, with OAuth, scoped tokens and approvals. The home page says 446 tools. The MCP docs say more than 1,100, with about 55 listed by default. OpenAPI 3.1 for everything, and read-only SQL | MCP at `/mcp` on your own Worker with scoped keys: 41 tools with Pro (10 core, 31 Pro) and fourteen workflows. No OAuth and no SQL. See [MCP](../MCP.md) |
| Teams | Companies, brands, teams and custom roles | One admin password and one viewer password in core. Teammates with their own login, owner or viewer, in Pro |
| Releases | The public repository takes one commit per release. On 24 December the newest on `main` was v0.110.0, dated 21 November, while the changelog had entries through 23 December | Tagged releases with [a changelog](../../CHANGELOG.md), installed into your own copy with git |

## What FounderData does not do

- **No hosted version.** You deploy it to your own Cloudflare account, usually with a coding agent. Outflare has a
  signup page.
- **No Docker or Postgres.** FounderData runs on Cloudflare Workers and D1 only, so it cannot run on your own server.
- **No CRM, cold email, lead finding, partner programs, follower tracking or web review monitoring.** Outflare has all of
  these. FounderData also has no money, people or goals modules.
- **No live view over other analytics tools.** It measures with its own tracker. It does not sit on top of Google
  Analytics or PostHog. It only brings in past history.
- **No crawler and no backlink data.** You push your own crawler's output for the page audit.
- **No approval queue for agents.** A key with a write scope acts at once. Scopes are the limit.
- **No Android, React Native or Flutter SDK.**
- **Much of the comparison needs Pro.** Search, AI visibility, recordings, errors, experiments, subscription metrics and
  ads are paid. Outflare's self-hosted engine has its versions for free.
- **No Outflare import.** Your history stays in Outflare.

## Where FounderData differs

- **Nothing to run on a server.** One Worker and one database, on Cloudflare's free plan at side-project traffic.
- **Eight payment providers by webhook**, including the App Store and RevenueCat.
- **iOS apps and App Store data next to the website**, in Pro.
- **A smaller tracker** and no cookies by default.

## Moving over

The two can also run side by side: keep Outflare for outreach and CRM, and use FounderData for traffic and revenue.

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Outflare's script and compare for a few weeks. Expect different counts, because the two tell
   visitors apart in different ways.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
4. Keep your Outflare history before you stop it. Self-hosted data is in your Postgres, and Outflare has CSV exports
   and an API.
5. If you remove Outflare's script, turn on in Settings what you use from Pro, and connect
   [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe) in the guide
- [MCP](../MCP.md), [SEO](../SEO.md), [AI visibility](../AI-VISIBILITY.md) and [Privacy](../PRIVACY.md)

## Sources

Outflare's pages, read on 24 December 2026:

- [Home](https://outflare.ai/): modules, the "alpha" label, the MCP tool count of 446
- [Pricing](https://outflare.ai/pricing/): free self-hosted, Cloud free during early access, bring your own keys
- [Introduction](https://outflare.ai/docs/) and [Open source and Cloud](https://outflare.ai/docs/project/open-source-and-cloud/): what each edition has
- [Open source and licensing](https://outflare.ai/docs/project/license/): AGPL-3.0 and Apache-2.0
- [Self-hosting with Docker Compose](https://outflare.ai/docs/self-hosting/docker-compose/): services and server size
- [Website tracking](https://outflare.ai/docs/guides/website-tracking/) and [Session recordings](https://outflare.ai/docs/guides/session-recordings/): cookie and consent, storage for recordings
- [Paid media](https://outflare.ai/docs/integrations/paid-media/): no IP address or user agent stored with a visit, Apple Ads
- [Revenue from Stripe](https://outflare.ai/docs/guides/revenue-from-stripe/), [Revenue](https://outflare.ai/docs/guides/revenue/) and [Transactions](https://outflare.ai/docs/guides/transactions/): billing connections and the transactions API
- [Channels and attribution](https://outflare.ai/docs/guides/attribution/): models and lookback
- [Send events from your app](https://outflare.ai/docs/sdk/mobile/): mobile SDKs
- [Website analytics](https://outflare.ai/product/analytics/): the 14 tools it reads
- [Reviews](https://outflare.ai/docs/guides/reviews/), [Site audits](https://outflare.ai/docs/guides/site-audits/), [Keywords](https://outflare.ai/docs/guides/keywords/) and [SEO connections](https://outflare.ai/docs/integrations/seo/): reviews, crawler, Search Console, rank checks and their cost
- [AI visibility](https://outflare.ai/docs/guides/ai-visibility/): assistants, cost and crawler counts
- [Agents and MCP](https://outflare.ai/docs/agents/mcp/) and [Connect your AI](https://outflare.ai/docs/agents/connect/): tools, OAuth, approvals
- [Usage and limits](https://outflare.ai/docs/guides/brand-usage/): the Cloud allowance
- [Changelog](https://outflare.ai/changelog/): newest entry 23 December 2026
- [Outflare on GitHub](https://github.com/outflareai/outflare): `LICENSE`, `README.md` and the commit history
- [Outflare Cloud's tracker script](https://app.outflare.ai/site.js): size measured with `curl` and `gzip -9`
