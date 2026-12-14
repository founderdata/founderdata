# FounderData vs Cloudflare Web Analytics

Cloudflare Web Analytics is a free analytics and real user monitoring tool inside the Cloudflare dashboard. It counts
visits and page views, and it reports page load time and Core Web Vitals. It sets no cookies. It works on sites proxied
through Cloudflare, where Cloudflare adds the script for you, and on any other site once you paste a JavaScript snippet.
It has no custom events and keeps six months of data.

We make FounderData, so read this page with that in mind. FounderData runs on your own Cloudflare account, ties every
visit to the payments that came after it, and lets your AI agent read the numbers over MCP. It is built for people who
sell something. If you want free traffic and page speed numbers, with nothing to deploy and no cost, Cloudflare Web
Analytics fits and FounderData does not.

Checked on 15 December 2026, from Cloudflare's Web Analytics documentation and product page, its GraphQL Analytics API
and MCP server documentation, and the beacon script itself (see [Sources](#sources)). They may have changed, so check
them before you decide. For a shorter note on other web analytics tools, see
[FounderData vs Plausible](plausible.md#a-note-on-fathom-umami-and-posthog).

## Side by side

| | Cloudflare Web Analytics | FounderData | Keep Cloudflare Web Analytics for |
| --- | --- | --- | --- |
| Hosting and setup | A Cloudflare product with nothing to deploy. Its About page says "All you need to enable Cloudflare Web Analytics is a Cloudflare account and a JavaScript snippet". On a site proxied through Cloudflare, automatic setup is on by default and injects the snippet. On a DNS-only domain, "you will have to do a manual setup instead". Its pages describe no self-hosting | Your own Cloudflare account: a Worker and a D1 database. No hosted version. `npm run setup` takes Node.js 20 and a free Cloudflare account | A service you switch on in a dashboard, with nothing to deploy |
| Price | Free. The About page says it "provides free, privacy-first analytics for your website", and the docs overview says "Available on all plans" | Core is free under MIT. FounderData Pro is €99.99 or $99.99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) | Zero cost |
| Limits and sampling | Sites: 10 when not proxied through Cloudflare, no limit when proxied. The FAQ also says "a soft limit of ten sites per account", which support can adjust. Rules that include or exclude paths, on proxied sites only, are 0 on Free, 5 on Pro, 20 on Business and 100 on Enterprise. Data: "We retain unsampled beacon data for the past 7 days, after this point data is aggregated down to around 10%." The dashboard and the GraphQL API pick a sampling level between 0.0001% and 100% for each query. A Free plan zone has RUM switched on automatically "with EEA/GB/CH traffic excluded" | Nothing is metered by FounderData. Cloudflare's limits apply. It stores each visit it receives. Only the Paths view reads a sample, when a range has more than 75,000 events, and the answer says so | |
| Where the data lives | RUM data "is generally processed at the nearest Cloudflare data center", so it "may be processed in a different country or region from where it originated". Its Web Analytics pages name no storage region | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the Cloudflare data center nearest the visitor, so the data is stored in the EU and not processed only there. See [Privacy](../PRIVACY.md) | |
| Cookies and visitor id | Its product page says it "does not use any client-side state, such as cookies or localStorage". The beacon page says the IP address is discarded at the nearest data center and not stored in core databases or logs. Its metrics page lists visits, page views, page load time and Core Web Vitals, and no unique visitor count. A visit is "A page view that originated from a different website or direct link", found by checking where the HTTP referer does not match the hostname. The beacon's field table lists `pageloadId`, "The unique ID for the page", and no visitor id field | No cookies by default. The visitor id is a hash with a daily-rotating salt, and the IP is never stored. Cookies only when your site turns them on after consent. Without cookies a person is a new visitor after 00:00 UTC unless the site calls `identify()` | Counting with no visitor id of any kind |
| How long data stays | "Currently, you can access data for the previous six months." The unsampled rows last 7 days, then about 10% of the volume is kept | You set it. Visits and events go after 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted | |
| Revenue and attribution | Its Web Analytics pages list no revenue, payment or conversion report. It does not read campaign tags: the FAQ says it does "not log query strings to avoid collecting potentially sensitive data", and answers "Not yet" to UTM support | Payment webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, credited to the buyer's last visit from a real source. Source panels can credit the first visit instead. Renewals and refunds count. UTM campaign and keyword and `?ref=` tags are read. Without cookies, linking a signup to its earlier visits needs `identify()`. MRR, churn and cohorts are in Pro | |
| Goals, events and funnels | The FAQ answers "Not yet, but we may add support for this in the future" to custom events. Its pages list no goals or funnels. You filter by country, host, path, referer, device type, browser, operating system and navigation type, and you can exclude bots | Goals and funnels in core. Pro adds web retention and lifecycle, and Paths of up to 3 pages | |
| Session replay and heatmaps | Its pages list neither | Pro, web only. Recordings go to an R2 bucket in your account, every input is masked, and recording can wait for cookie consent. Click maps and scroll depth are drawn over your real https page | |
| Page speed | Three Core Web Vitals are measured, LCP, INP and CLS, each rated Good, Needs Improvement or Poor "based on the thresholds defined by Google". You can filter by URL, browser, operating system, country and element. LCP splits into four phases and INP into three. A debug view lists the top five elements that hurt each metric, with P75, P50, P90 and P99 for an element. CLS works in Chromium browsers only. A separate page load time view breaks a load into DNS, TCP, request, response, processing and load event, and it shows first paint and First Contentful Paint | Core Web Vitals from real visitors: the 75th percentile of LCP, INP, CLS, FCP and TTFB with Google's rating, overall, per device and per page. Core collects them and serves them over the API and MCP, and the Page speed card is in Pro. It has no element view and no sub-part split | Free Core Web Vitals with the element that causes each problem, LCP and INP sub-parts, and a load time breakdown |
| Tracker size | `beacon.min.js` was 31,853 bytes and 10,260 bytes gzipped on 15 December 2026. Its docs give no size | `script.js` is 15,554 bytes, 6,670 gzipped | |
| Ad blockers and edge counts | The FAQ says ad blockers block the beacon. It adds that Cloudflare's edge analytics "cannot be blocked because we can measure every request that is received", for sites proxied through Cloudflare, and that "users on Pro, Business, and Enterprise plans get advanced web analytics powered by our edge logs". Web Analytics itself "only displays client-side analytics" | An ad blocker blocks some tracker domains too. The guide suggests proxying the script through your own domain. Payments are always recorded by the webhook, even when the browser blocked tracking | Request counts taken at the Cloudflare edge, on a proxied site |
| Search Console | Its Web Analytics pages do not mention Search Console | In Pro, with 16 months of queries next to visits and revenue per page | |
| Visits from AI tools | An AI chat site such as `chatgpt.com` shows up as a referer host, and the dashboard lets you filter on it. Its pages describe no separate AI report | A Channel AI and AI assistants under Referrer. Pro's Content tab lists ChatGPT, Claude, Perplexity, Gemini and Copilot with visitors, customers and revenue | |
| Agents and API | The GraphQL Analytics API has one endpoint, `https://api.cloudflare.com/client/v4/graphql`, and a default quota of "300 GraphQL queries over 5-minute window". Cloudflare's list of GraphQL datasets that follow its Customer Metadata Boundary names four for Web Analytics (`rumWebVitalsEventsAdaptive`, `rumWebVitalsEventsAdaptiveGroups`, `rumPerformanceEventsAdaptiveGroups` and `rumPageloadEventsAdaptiveGroups`). The recommended MCP server, `https://mcp.cloudflare.com/mcp`, covers the whole Cloudflare API through `search` and `execute`, and its repository says GraphQL Analytics queries go through `execute`. No MCP page names a Web Analytics tool, so an agent has to write the GraphQL itself. We did not run that query. The dedicated GraphQL MCP server is deprecated | An MCP server at `/mcp` on your own Worker, with scoped keys: 10 tools in core, 41 with Pro, and fourteen workflows. A key without `read:revenue` sees no money. A key with `notes:write` can log a change, and FounderData compares the days after it with the days before. See [MCP](../MCP.md) | One MCP server and one API token for DNS, Workers, R2 and the rest of your Cloudflare account |
| Teams | Cloudflare account members get roles, and one role is "Analytics", described as "Can read Analytics". Its pages do not say whether that role covers Web Analytics. A weekly summary notification with visits, page views and median page load time is on every plan | One admin password and one shared viewer password in core. Pro adds teammates with their own login, each an owner or a viewer for every site | Roles per person on a Cloudflare account you already share |
| Apps | Its docs describe a browser beacon only and list no app SDK | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android | |
| Import and export | Its pages list no import and no export. The limits page points to the GraphQL API to "extract data" | Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). CSV export of every panel, visit, event, payment and subscription | |

## What FounderData does not do

- **No setup in a dashboard.** You deploy FounderData to your own Cloudflare account, and that needs a terminal. Cloudflare
  Web Analytics needs an account and, for a proxied site, a few clicks in its dashboard.
- **No automatic injection.** You add the FounderData script tag to your pages. There is no setting that adds it for you.
- **Not free to the end.** Core is free. Pro is €99.99 or $99.99 once. Cloudflare Web Analytics costs nothing.
- **A visitor id exists.** FounderData hashes the IP address and user agent with a salt that rotates daily. Cloudflare
  says it uses no client-side state and does not fingerprint individuals.
- **No element-level page speed.** FounderData rates LCP, INP, CLS, FCP and TTFB per page and device. It does not name the
  element behind a slow LCP, and it has no load time breakdown. Cloudflare has both.
- **The Page speed card is in Pro.** Core collects the vitals and serves them over the API and MCP.
- **No edge counts.** FounderData counts what the tracker sends and what webhooks report. It does not count requests at
  the Cloudflare edge.
- **No EU-only processing.** The database can be pinned to the EU. The Worker still runs near each visitor.
- **No Cloudflare import.** Cloudflare's pages list no export. Your Cloudflare Web Analytics history stays there, for the
  six months it keeps it.
- **Logins for a team are in Pro.** Core has one admin password and one viewer password.
- **Search Console is in Pro.**
- **No Android SDK.** Apps are iOS only, and recordings and click maps are web only.

## Moving over

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Cloudflare's beacon. The two can run side by side while you compare numbers. Expect different
   counts. Cloudflare counts a visit as a page view that came from another site or a direct link, FounderData counts daily
   visitor ids, and with automatic setup on a Free plan zone Cloudflare leaves out visitors from the EEA, Great Britain and Switzerland unless
   you changed that setting.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
4. Keep Cloudflare Web Analytics on until FounderData has the weeks of history you need. FounderData cannot read it, so
   write down any numbers you want to keep, or pull them from the GraphQL Analytics API.
5. Switch Cloudflare off when you are done. With automatic setup, open Manage site in Web Analytics and choose
   Disable. With a manual snippet, remove it from your pages. Then turn on in Settings what you use from Pro. In Pro,
   connect [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe) and [Page speed](../GUIDE.md#page-speed)
  in the guide
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

Cloudflare's pages, read on 15 December 2026:

- [Web Analytics overview](https://developers.cloudflare.com/web-analytics/): "Available on all plans", and the pointer to the page index
- [About](https://developers.cloudflare.com/web-analytics/about/): free, what you need, the Performance API beacon, no personal data
- [Get started](https://developers.cloudflare.com/web-analytics/get-started/): manual setup, automatic setup, the EU exclusion setting, disabling
- [FAQs](https://developers.cloudflare.com/web-analytics/faq/): sampling, six months of data, the ten site soft limit, custom events, UTM, ad blockers, edge analytics, DNS-only domains
- [Limits](https://developers.cloudflare.com/web-analytics/limits/): sites by proxy status, rules by plan
- [High-level metrics](https://developers.cloudflare.com/web-analytics/data-metrics/high-level-metrics/): how a visit and a page view are defined
- [Dimensions](https://developers.cloudflare.com/web-analytics/data-metrics/dimensions/): filters, referer host, bot exclusion
- [Core Web Vitals](https://developers.cloudflare.com/web-analytics/data-metrics/core-web-vitals/): the three metrics, ratings, sub-parts, debug view, no cookies
- [Page load time](https://developers.cloudflare.com/web-analytics/data-metrics/page-load-time-summary/): the timing breakdown, first paint and First Contentful Paint
- [Data origin and collection](https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/): the beacon URL and where it reports
- [Notifications](https://developers.cloudflare.com/web-analytics/get-started/notifications/): the weekly summary
- [Rules](https://developers.cloudflare.com/web-analytics/configuration-options/rules/) and [Filters](https://developers.cloudflare.com/web-analytics/configuration-options/filters/)
- [Changelog](https://developers.cloudflare.com/web-analytics/changelog/): beacon changes, the web-vitals library version
- [RUM beacon](https://developers.cloudflare.com/speed/observatory/rum-beacon/): fields collected, where data is processed, the IP address, the EEA, GB and CH exclusion on Free plans
- [Cloudflare Web Analytics product page](https://www.cloudflare.com/web-analytics/): free, no cookies or localStorage, no fingerprinting, the two setup routes
- [GraphQL Analytics API](https://developers.cloudflare.com/analytics/graphql-api/) and its [limits](https://developers.cloudflare.com/analytics/graphql-api/limits/): the endpoint, the query quota
- [GraphQL datasets](https://developers.cloudflare.com/data-localization/metadata-boundary/graphql-datasets/): the four Web Analytics dataset names
- [Cloudflare's own MCP servers](https://developers.cloudflare.com/agents/model-context-protocol/mcp-servers-for-cloudflare/) and [Model Context Protocol](https://developers.cloudflare.com/agents/model-context-protocol/)
- [cloudflare/mcp-server-cloudflare](https://github.com/cloudflare/mcp-server-cloudflare), its [GraphQL server notice](https://github.com/cloudflare/mcp-server-cloudflare/blob/main/apps/graphql/README.md) and [cloudflare/mcp](https://github.com/cloudflare/mcp): the server list, the deprecation, GraphQL through `execute`
- [Members and permissions](https://developers.cloudflare.com/fundamentals/manage-members/) and [Roles](https://developers.cloudflare.com/fundamentals/manage-members/roles/): the Analytics role
- [Cloudflare's beacon script](https://static.cloudflareinsights.com/beacon.min.js): size measured with `curl`
