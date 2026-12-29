# FounderData vs Matomo

Matomo, formerly called Piwik, is open-source web analytics under the GPL. You can run it yourself on a PHP server with
MySQL or MariaDB, for free, or use Matomo Cloud from EUR 22 or USD 26 a month. It has Google Analytics-style reports, a
tag manager, ecommerce reports and a plugin marketplace. Funnels, heatmaps, session recordings and A/B tests are paid
plugins when you host it yourself, and part of the Cloud Business plan.

We make FounderData, so read this page with that in mind. FounderData runs on your own Cloudflare account, ties every
visit to the payments that came after it, and lets your AI agent read the numbers over MCP. It is built for people who
sell something. If you want to run analytics on a PHP server you already have, reports like Google Analytics, a tag
manager, or a large catalog of plugins, Matomo fits and FounderData does not.

Checked on 29 December 2026, from Matomo's pricing page, its help center, its plugin marketplace and its GitHub
repositories (see [Sources](#sources)). They may have changed, so check them before you decide.

## Side by side

| | Matomo | FounderData | Keep Matomo for |
| --- | --- | --- | --- |
| Hosting | Two ways. Matomo On-Premise is software you run yourself, and its free Community bundle has unlimited users and hits. The code is under GPL 3. It needs a web server, PHP and MySQL or MariaDB: Matomo 6.0.0 needs PHP 8.1 or newer and MySQL 8.0 or newer or MariaDB 10.6 or newer, and Matomo 4.16 and 5 need PHP 8 and MySQL 5.5 or newer or MariaDB. For up to 100,000 pageviews a month its requirements page suggests 2 CPUs, 2 GB RAM and a 50 GB SSD, and for up to 1 million pageviews 4 CPUs, 8 GB RAM and a 250 GB SSD. Above 1 million it suggests two servers, one for the database. Matomo Cloud is the hosted version | Your own Cloudflare account: a Worker and a D1 database. No hosted version and no PHP or MySQL option. `npm run setup` takes Node.js 20 and a free Cloudflare account | A server you already run, and a hosted version if you want one |
| Price | Cloud has one self-serve plan, Business, and a free trial with no credit card. Per month before tax, by hits: 50,000 hits EUR 22 or USD 26, 100,000 EUR 38 or USD 42, 300,000 EUR 75 or USD 85, 600,000 EUR 118 or USD 139, 1 million EUR 172 or USD 204, 2 million EUR 334 or USD 399, 5 million EUR 822 or USD 975. Above that you contact Matomo. Annual billing gives 2 months free. Business includes 30 websites and 30 team members. Enterprise is custom. On-Premise sells bundles of plugins, before tax, per month: Team 275 € for up to 4 users and 5 million hits, Business 1 450 € for up to 20 users and 30 million hits, Enterprise 3 400 € for up to 50 users and 100 million hits, VIP custom. Annual billing is 17% cheaper, from 230 € a month for Team. Each premium plugin is also sold alone on plugins.matomo.org, with a 30-day trial | Core is free under MIT. FounderData Pro is €99 or $99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) | A free self-hosted version with unlimited hits |
| What counts toward the limit | Hits. A hit is a page view, event, download, outlink, site search, content interaction, crash or another tracking request. On Cloud, each request from an AI assistant counts as a hit. Heartbeat pings do not. Past the plan, the page lists a cost for extra hits. Its script computes one tenth of the plan price for each extra tenth of the plan's hits | Nothing is metered by FounderData. Cloudflare's limits apply | |
| Where the data lives | Cloud data is stored in Frankfurt, Germany, according to the pricing FAQ. On-Premise data sits where your server is | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the Cloudflare data center nearest the visitor, so the data is stored in the EU and not processed only there. See [Privacy](../PRIVACY.md) | |
| Cookies and visitor id | The default tracker sets first-party cookies: `_pk_id` for the visitor id (13 months), `_pk_ses` (30 minutes) and `_pk_ref` for the referrer (6 months). A superuser can turn on Force tracking without cookies under Privacy, which needs Matomo 5 or newer and applies to every site. Without cookies, visits are grouped by `config_id`, a hash of the visitor's operating system, browser, plugins, IP address and language, seeded with the site id and thrown away every 24 hours. The IP is anonymised by default. Matomo says cookieless tracking has some impact on report accuracy | No cookies by default. The visitor id is a hash with a daily-rotating salt, and the IP is never stored. Cookies only when your site turns them on after consent | |
| How long data stays | Cloud Business keeps raw visits for 24 months and report data forever. On-Premise keeps both until you delete them, and you can set a number of days after which raw data goes. That setting also deletes heatmaps and session recordings older than it. Cloud has a separate setting for heatmaps and recordings, from 1 to 12 months | You set it. Visits and events go after 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted | |
| Revenue and attribution | Your site or an integration sends each ecommerce order, and Matomo reports orders, products, revenue, tax, shipping, discounts, average order value and abandoned carts. Its guides name no payment provider. They point to an integrations list, a WooCommerce plugin for On-Premise and a WordPress version that tracks ecommerce plugins. A page on subscriptions says Matomo has no dedicated subscription feature, and tells you to send events yourself and to send renewals from a server-side tracker when your billing software calls a webhook. Multi-Channel Conversion Attribution is a premium plugin that credits goals and orders | Payment webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, credited to the buyer's last visit from a real source. Source panels can credit the first visit instead. Renewals and refunds count. MRR, churn and cohorts are in Pro | Cart and product reports for an online shop |
| Goals and funnels | Goals fire on a URL, a page title, an event, a download, an outlink or time on the site, or from your own JavaScript. Cloud Business allows 150 goals. Funnels are a premium plugin, with funnel steps on URLs, search queries, page titles and events. The plugin page shows USD 239 a year (EUR 193 or 199) for 1 to 4 users. On-Premise includes it from the Team bundle up, and the free Community bundle does not | Goals and funnels in core. Pro adds web retention and lifecycle, and Paths of up to 3 pages | |
| Session replay and heatmaps | A premium plugin, Heatmap & Session Recording. Click, mouse move and scroll heatmaps for desktop, tablet and mobile, and recordings with an option to keep keystrokes out. The plugin page shows USD 269 a year (EUR 219) for 1 to 4 users. On-Premise includes it from the Team bundle up. Cloud Business includes it with a monthly allowance by plan, for example 1,500 heatmap pageviews and 150 recordings on the 50,000-hit plan, 10,000 and 1,000 on the 1 million-hit plan, 50,000 and 5,000 on the 5 million-hit plan | Pro, web only. Recordings go to an R2 bucket in your account, every input is masked, and recording can wait for cookie consent. Click maps and scroll depth are drawn over your real https page | |
| A/B testing | A premium plugin, A/B Testing. Experiments run in the browser, on a server (PHP, C#, Python, Ruby and others), through redirects or in an app, with up to three success metrics and a confidence threshold. The plugin page shows USD 269 a year (EUR 219) for 1 to 4 users. On-Premise includes it only in the Enterprise bundle and above. Cloud Business includes it | Experiments in Pro, on your website and in your iOS app. Each version is judged on revenue per visitor and on a goal. There is no flag call for a backend or an app. See [Experiments](../GUIDE.md#experiments-pro) | Tests that run on your server or in an Android app |
| Tag manager | Matomo Tag Manager with tags, triggers, variables, versions and publish, and consent manager integrations. Cloud Business allows 30 containers. Its source is a public GPL 3 repository, and the pricing page lists no On-Premise price for it | None. You add one script tag, and your site calls `founderdata()` for goals | A tag manager |
| Page speed | A Page Performance report from real visitors' browsers: network, server, transfer, DOM processing, DOM completion, on-load, page load and generation time. The metric page does not name LCP, INP or CLS. A separate premium plugin, SEO Web Vitals, is On-Premise only. It asks Google's PageSpeed API about the URLs you list and shows 28-day field data, so it does not come from your own tracker. The plugin page shows USD 99 a year (EUR 83 or 89) for 1 to 4 users | Core Web Vitals from real visitors: the 75th percentile of LCP, INP, CLS, FCP and TTFB with Google's rating, overall, per device and per page. Core collects them and serves them over the API and MCP, and the Page speed card is in Pro | Timings that split network, server and browser time |
| Tracker size | `js/piwik.min.js` in the Matomo 6.0.1 source was 68,294 bytes and 22,178 bytes gzipped on 29 December 2026. `matomo.js` from Matomo's Cloud CDN was 86,661 bytes and 28,609 gzipped the same day. Its docs state no size | `script.js` is 15,554 bytes, 6,670 gzipped | |
| Search Console | A Search Engine Keywords feature retrieves keyword reports for searches on Google, Bing and Yahoo. Cloud Business includes it, and On-Premise includes it from the Team bundle up | In Pro, with 16 months of queries next to visits and revenue per page | |
| Visits from AI tools | AI Assistants reports separate requests from AI agents such as ChatGPT, Claude and Copilot from human visits. You set them up through Cloudflare, Amazon CloudFront, WordPress or the HTTP tracking API | A Channel AI and AI assistants under Referrer. AI crawler hits are counted when your server forwards them. See [AI visibility](../AI-VISIBILITY.md#ai-crawler-hits) | |
| Agents | An MCP server plugin, published by Matomo and licensed GPL v3 or later, version 6.1.0 for Matomo 6, released 7 December 2026, and 5.1.2 for Matomo 5. It is free to install on On-Premise and included with Cloud. It is off until a superuser turns it on, then connects with OAuth 2 or an API token as a bearer token. From Matomo 6 a token has its own access level, so it can be read only. Its tools read sites, reports, goals, segments and dimensions. An administrator can allow raw API tools, including ones that change data. Matomo's guides cover Claude Code, Claude Desktop, ChatGPT, Codex, Mistral and Copilot Studio. Its pages give no tool count. A reporting and management HTTP API sits next to it | An MCP server at `/mcp` on your own Worker, with scoped keys: 10 tools in core, 41 with Pro. A key without `read:revenue` sees no money. A key with `notes:write` can log a change, and FounderData compares the days after the change with the days before and answers better, worse or inconclusive. See [MCP](../MCP.md) | |
| Teams | Roles are view, write, admin and superuser. Cloud Business allows 30 team members. On-Premise bundles cover up to 4, 20 or 50 users, and Community is unlimited. SAML and LDAP sign-in are in Cloud Enterprise and the On-Premise Enterprise bundle. A Login SAML plugin is also sold alone, from USD 659 a year | One admin password and one shared viewer password in core. Pro adds teammates with their own login, each an owner or a viewer for every site | Roles and single sign-on |
| Apps | The Matomo SDK for iOS, tvOS and macOS is on GitHub under MIT. Its Package.swift targets iOS 15, and the latest release was v7.9.0 on 21 November 2026. It tracks screen views, events, goals, custom dimensions and a user id. An Android SDK and a Cordova guide also exist | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android | An Android SDK and iOS 15 or 16 apps |
| Import | A free Google Analytics Importer plugin, published by Matomo, is on Cloud and a free download for On-Premise. It brings your Google Analytics reports into a new website in Matomo, and an import takes several days. Its guides cover Universal Analytics and Google Analytics 4, and say GA4 goals come in without their name, revenue or conversion rate. On-Premise needs `exec()` or `shell_exec()` and cron archiving for it | No Matomo import. See Moving over | Bringing Google Analytics history into the dashboard |

## What FounderData does not do

- **No hosted version.** There is no signup page. You deploy it to your own Cloudflare account, and that needs a
  terminal.
- **No PHP or MySQL.** FounderData runs on Cloudflare Workers and D1 only.
- **No tag manager.** There is one script tag and no container to publish.
- **No Matomo import.** Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). Your
  Matomo history stays in Matomo.
- **No Google Analytics import.** Matomo's importer reads your Google Analytics reports. FounderData has none for Google
  Analytics.
- **Logins for a team are in Pro.** Core has one admin password and one viewer password. FounderData has no single
  sign-on.
- **No experiments outside the browser and the iOS app.** Your server and Android app cannot ask for a version.
- **No Android SDK.** Apps are iOS only, and recordings and click maps are web only.

## Moving over

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Matomo's script. The two can run side by side while you compare numbers.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
4. Keep Matomo running until FounderData has the weeks of history you need. Export what you want to keep from Matomo,
   because FounderData cannot read it.
5. Remove Matomo's script when you are done, and turn on in Settings what you use from Pro. In Pro, connect
   [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe) and [Page speed](../GUIDE.md#page-speed)
  in the guide
- [Recordings](../GUIDE.md#people-and-recordings-pro) and
  [Click maps and scroll depth](../GUIDE.md#click-maps-heatmaps-and-scroll-depth-pro)
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

Matomo's pages, read on 29 December 2026:

- [Pricing](https://matomo.org/pricing/): Cloud plans, hit tiers, prices in EUR and USD, allowances, retention, SAML and LDAP, heatmap and recording allowances, On-Premise bundles and their plugins
- [What is a hit](https://matomo.org/faq/general/what-is-a-hit/): what counts toward the limit
- [Requirements for On-Premise](https://matomo.org/faq/on-premise/matomo-requirements/): PHP, MySQL and MariaDB versions, server sizes
- [Matomo on GitHub](https://github.com/matomo-org/matomo): GPL 3 license, release 6.0.1, `js/piwik.min.js`
- [Cookies](https://matomo.org/faq/general/faq_146/), [Force tracking without cookies](https://matomo.org/faq/how-to/how-do-i-enforce-tracking-without-cookies/) and [config_id](https://matomo.org/faq/general/how-is-the-visitor-config_id-processed/): cookies and visitor grouping
- [Data retention](https://matomo.org/faq/general/configure-data-retention/): raw and report data, effect on heatmaps and recordings
- [Ecommerce guide](https://matomo.org/guide/reports/ecommerce/), [set up Ecommerce tracking](https://matomo.org/faq/reports/set-up-ecommerce-tracking-in-matomo/) and [data measured by Ecommerce tracking](https://matomo.org/faq/reports/data-measured-and-reported-by-ecommerce-tracking/): orders, metrics, integrations
- [Track your subscription business](https://matomo.org/faq/how-to/how-to-track-your-subscription-business-with-matomo/): no dedicated subscription feature
- [Create a goal](https://matomo.org/faq/reports/create-a-goal-in-matomo/): goal triggers
- [Funnels plugin](https://plugins.matomo.org/Funnels), [Heatmap & Session Recording plugin](https://plugins.matomo.org/HeatmapSessionRecording) and [A/B Testing plugin](https://plugins.matomo.org/AbTesting): features, license, yearly prices by user tier
- [Tag Manager guide](https://matomo.org/guide/tag-manager/getting-started-with-tag-manager/) and [Tag Manager on GitHub](https://github.com/matomo-org/tag-manager): components, GPL 3 license
- [Page Performance metrics](https://matomo.org/faq/page-performance-metrics/): the timings in the report
- [SEO Web Vitals](https://matomo.org/faq/seo-web-vitals/what-does-seo-web-vitals-do/), [requirements](https://matomo.org/faq/reports/requirements-for-seo-web-vitals-feature-to-work/), [data sent to Google](https://matomo.org/faq/reports/does-seo-web-vitals-send-any-data-to-external-servers/) and [plugin page](https://plugins.matomo.org/SeoWebVitals): On-Premise only, Google PageSpeed API, yearly price
- [Search Engine Keywords](https://matomo.org/guide/installation-maintenance/import-search-keywords/): Google, Bing and Yahoo keyword reports
- [AI Assistants reports](https://matomo.org/guide/reports/ai-assistants/): AI agent requests
- [MCP guide](https://matomo.org/guide/apis/mcp-model-context-protocol/), [Configure the MCP Server](https://matomo.org/faq/how-to/how-to-configure-the-matomo-mcp-server/) and [MCP Server plugin](https://plugins.matomo.org/McpServer): publisher, license, version, access, clients, tools
- [MCP Server for Matomo 6](https://plugins.matomo.org/McpServer?matomoversion=6) and [its releases on GitHub](https://github.com/matomo-org/plugin-McpServer/releases): version 6.1.0 and the release dates
- [Analytics API guide](https://matomo.org/guide/apis/analytics-api/): reporting and management API
- [Users guide](https://matomo.org/guide/manage-matomo/users/) and [Single sign-on options](https://matomo.org/faq/new-to-piwik/faq_24768/): roles, SAML and LDAP; [Login SAML plugin](https://plugins.matomo.org/LoginSaml): yearly price
- [Apps and SDKs](https://matomo.org/guide/tracking-data/apps-sdks/), [Matomo SDK for iOS](https://matomo.org/faq/how-to/set-up-tracking-with-the-matomo-sdk-for-ios/) and [matomo-sdk-ios on GitHub](https://github.com/matomo-org/matomo-sdk-ios): MIT license, iOS 15, release v7.9.0
- [Google Analytics import](https://matomo.org/guide/installation-maintenance/import-google-analytics/), [requirements](https://matomo.org/faq/general/requirements-for-the-google-analytics-import/) and [plugin page](https://plugins.matomo.org/GoogleAnalyticsImporter): what it does, where it runs; [running the import](https://matomo.org/faq/general/running-the-google-analytics-import/) and [its limitations](https://matomo.org/faq/general/limitations-when-importing-google-analytics-data/): Universal Analytics and GA4, what GA4 goals lose
- [Matomo's tracker in the 6.0.1 source](https://raw.githubusercontent.com/matomo-org/matomo/6.0.1/js/piwik.min.js) and [from Matomo's Cloud CDN](https://cdn.matomo.cloud/matomo.js): size measured with `curl`, `wc -c` and `gzip -9c`
