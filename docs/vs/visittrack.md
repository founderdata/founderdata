# FounderData vs VisitTrack

VisitTrack is hosted, privacy-first web analytics with revenue attribution, at [visitrack.app](https://visitrack.app/).
You add one script tag, connect Stripe, Polar, Lemon Squeezy, Paddle or Razorpay, and
see which referrer, campaign and landing page each payment came from. It also has funnels, goals, journeys, session
replays, click heatmaps, Search Console keywords, AI crawler tracking, a REST API, a command-line client and an MCP
server.

We make FounderData, so read this page with that in mind. FounderData runs on your own Cloudflare account. It takes
payments from Stripe, the App Store, RevenueCat and five other providers, and keeps iOS apps in the same database.
VisitTrack is simpler to start: you deploy nothing, and by default a cookie carries attribution across days. It can also
cost less than FounderData Pro, with a pay-once deal from $59 when we checked. If you want a hosted dashboard, or you
take Razorpay, VisitTrack fits better.

Checked on 1 January 2027, from VisitTrack's website, documentation and live script (see [Sources](#sources)). Prices
and features change, so check those pages before you decide. FounderData figures come from this repository on the same
day.

## What VisitTrack does well

- **Nothing to run.** VisitTrack hosts the dashboard and database. You paste one script tag, and it has guides for 29
  site frameworks and builders.
- **Every feature at every monthly price.** Unlimited sites and team members, replays and heatmaps included.
- **Attribution across days out of the box.** The default mode keeps a first-party visitor id. A payment takes the
  buyer's first referrer, UTM values and landing page.
- **Three tracking modes.** Standard, cookieless, or cookieless only for visitors in the EU/EEA, the UK and Switzerland.
- **Events with no code.** File downloads, `mailto:` and `tel:` clicks, form submits, rage clicks, JavaScript errors and
  404 pages.
- **Bot verdicts you can read.** Each visit is scored, and the dashboard shows why a visit was flagged.
- **Sign-in for AI assistants.** Its MCP server takes OAuth, so Claude and ChatGPT custom connectors need only the URL.

## Side by side

| | VisitTrack | FounderData |
| --- | --- | --- |
| Hosting and setup | Hosted. Add one script tag. Its FAQ says the hosted version is what they support, and to get in touch if self-hosting matters to you | Your own Cloudflare account: a Worker and a D1 database. No hosted version. `npm run setup` takes Node.js 20 and a free Cloudflare account, or your coding agent does it from one prompt ([AGENT-SETUP.md](../AGENT-SETUP.md)) |
| License | A hosted service. Its pages name no source repository or open-source license for it. The `visitrack` command-line client on npm is MIT | Core is MIT. Pro is a one-time license for the private `pro/` folder ([PRO.md](../PRO.md)) |
| Price per month | $5 for 10,000 events, $9 for 25,000, $19 for 100,000, $59 for 1 million, up to $179 for 10 million. Yearly costs ten months. 14-day trial without a card. Its pages list no free plan | Core is free. FounderData Pro is €99 or $99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) |
| Pay once | A lifetime deal at $59, $118 or $177: 50,000, 250,000 or 1 million events a month, 5, 15 or unlimited sites, 2 years of data, 60-day refund. The page says the price of each step rises to $99 and then $149 as the deal sells | Pro is the only paid edition and is paid once |
| Over the limit | An event is a pageview, a custom event or a payment. Nothing is dropped. A monthly plan pays the higher step on the next invoice. A lifetime plan that stays over for 30 days must upgrade to keep using the dashboard | FounderData meters nothing. Cloudflare's limits apply. Past the daily write cap you set, website events are dropped until 00:00 UTC |
| History kept | 3 years or more on monthly plans, 2 years on the lifetime deal | Visits and events for 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted |
| Where the data lives | VisitTrack's PostgreSQL databases on EU infrastructure. The IP address is not stored. Addresses its local location database cannot resolve, mostly IPv6, are sent to ip-api.com | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the nearest Cloudflare data center. See [Privacy](../PRIVACY.md) |
| Cookies | The default mode sets a first-party cookie, and its docs say to plan on a consent banner in the EU. Cookieless and EU-only cookieless modes are settings. Its GDPR page says the script sets no cookies, which differs from its docs and privacy policy | Core sets none by default. The visitor id is a daily-rotating hash, and no IP address is stored. **With Pro, a website you add starts with [Remember visitors](../PRIVACY.md#recordings-pro) on, which sets cookies without consent.** In the EU that usually needs consent, so switch it off or ask first |
| Payments | Stripe, Polar, Lemon Squeezy, Paddle and Razorpay webhooks. Checkout passes the visitor id, and a payment without it is not counted | Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, App Store and RevenueCat webhooks, plus [an API](../API.md#post-apiv1payments) for the rest. Checkout passes the visitor id. A Stripe payment without it is still recorded |
| Renewals | Its Stripe guide handles completed checkouts and refunds and lists no renewal event. It says a PaymentIntent you confirm yourself, or an invoice paid outside Checkout, is not attributed. Its Lemon Squeezy guide says only the first payment of a subscription is attributed | Stripe invoices, renewals included, and PaymentIntents made outside Checkout are recorded. A renewal stays with the source that won the customer |
| Attribution | First touch. Its home page FAQ also mentions last touch. In cookieless mode it covers 24 hours unless your app sends the first visit back | The buyer's last visit from a real source, with first touch as an option on source panels. Without cookies it reaches across days only if your signup calls `identify()` |
| Subscription reports | Revenue by referrer, campaign and landing page, with refunds, average order value and days to convert. Its pages list no MRR, churn or LTV report. Its blog shows how to work out MRR by channel with your own script | MRR, churn, LTV and retention cohorts in Pro, with ChartMogul and RevenueCat history imports |
| Tracker size | `tracker.js` was 9,767 bytes, 4,844 gzipped, on 1 January 2027. Sampled replay visits also load `replay.js`, 24,312 bytes gzipped | `script.js` is 15,554 bytes, 6,670 gzipped |
| Replay and heatmaps | Replays are off until you turn them on, record 20% of sessions by default, mask form fields and last 30 days. Click heatmaps | Pro. Recordings go to an R2 bucket in your account, with inputs masked, kept 7, 30 or 90 days. A new website starts with recording on once the bucket exists. Click maps and scroll depth are off until you turn them on |
| Page speed | LCP, INP, CLS, FCP and TTFB from real visitors | The same five, as the 75th percentile per page and device with Google's rating. Core collects them and serves them over the API and MCP, and the dashboard card is in Pro |
| Search and AI | Search Console keywords, clicks and impressions, AI assistant referrals, and AI crawler hits from a server snippet, verified by IP. Its pages list no Google rank tracking and no check of what AI engines answer | Pro: Search Console with your own Google Cloud client, Google rank tracking on your DataForSEO account, [AI visibility](../AI-VISIBILITY.md) on your own API keys, and AI crawler hit counts without IP verification |
| Ads and experiments | Its pages list no ad spend import and no A/B testing | Pro: Meta ads, Apple Search Ads, other spend by script, CSV or API, and experiments |
| Alerts | A weekly email digest. Its pages list no payment alert | Payments, refunds, quiet sites and a Monday report to Slack, Discord, Telegram, a webhook or email |
| Agents and API | REST API, CSV, a command-line client and an MCP server with OAuth or an API key. It reads stats and can set up goals, funnels and event imports with extra permission. Its API reference says revenue, goals and funnels always cover the last 30 days, and pages and referrers return the top 8 and top 10 | An MCP server on your own Worker with scoped keys: 10 tools in core, 41 with Pro, and fourteen workflows. A key without `read:revenue` sees no money. No OAuth sign-in. See [MCP](../MCP.md) |
| Teams and sharing | Unlimited members, with access per site. Public dashboards and embeddable widgets | One admin and one viewer password in core. Pro adds teammates, each an owner or a viewer for every site. Read-only share link and badge |
| Apps | Websites only. Its pages list no iOS or Android SDK | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android |
| Import and export | An import API for pageviews and events from any tool. It skips days its own script already covers. CSV export of reports | Traffic history comes in from a Plausible-format export or DataFast only ([IMPORT.md](../IMPORT.md)), and past payments from Stripe. CSV export of every panel, visit, event, payment and subscription |

## What FounderData does not do

- **No hosted version.** You deploy it to your own Cloudflare account and run your own updates.
- **No attribution across days without cookies**, unless your signup calls `identify()`.
- **No Razorpay webhook.** Your server can send those payments to the payments API.
- **No automatic events for downloads, form submits or 404 pages.** You add a goal yourself.
- **No tracking across separate domains.** Subdomains count as one visitor, two domains do not.
- **No OAuth sign-in for MCP and no command-line client** for reading your numbers.
- **No bot score.** It filters by user agent, browser automation and cloud network, with no verdict per visit.
- **No VisitTrack import.** Your traffic history stays in VisitTrack.
- **A bigger tracker.** 6,670 bytes gzipped against 4,844.
- **No question box in the dashboard and no Hacker News mentions.** VisitTrack has both.
- **Much of this page needs Pro.** Replays, search, subscription reports and experiments are paid, and VisitTrack's
  lifetime deal starts below Pro's price.

## Where FounderData differs

- **The data is in your own account**, in a database you can query and delete from.
- **Eight payment providers by webhook**, with App Store and RevenueCat purchases next to web payments.
- **iOS apps and websites in one database.**
- **MRR, churn and cohorts per source** in Pro.
- **A free MIT core** that keeps revenue attribution.

## Moving over

The two can run side by side while you compare.

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to VisitTrack's script. Expect different counts, because the two tell visitors and bots apart in
   different ways.
3. Add FounderData's webhook in your payment provider, next to VisitTrack's. Pass both visitor ids at checkout:
   - **Stripe Checkout.** Keep VisitTrack's id in `client_reference_id` and put FounderData's ids in `metadata`
     ([guide](../GUIDE.md#revenue-attribution-with-stripe)).
   - **Stripe Payment Links.** A link holds one `client_reference_id`, and FounderData does not replace one that is
     already there. To credit links in FounderData, remove VisitTrack's link snippet.
   - **Paddle, Polar and Lemon Squeezy.** Their custom data or metadata holds both tools' keys at once.
4. Use [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
5. Export the VisitTrack numbers you want to keep before you cancel or delete the site.
6. Remove VisitTrack's script when you are done. In Pro, connect [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe),
  [Cookies and consent](../GUIDE.md#cookies-and-consent) and [Page speed](../GUIDE.md#page-speed) in the guide
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

VisitTrack's pages, read on 1 January 2027:

- [Home](https://visitrack.app/): features, providers, the FAQ on hosting, data location, history and attribution
- [Pricing](https://visitrack.app/pricing): monthly and yearly prices, trial, what an event is
- [Lifetime deal](https://visitrack.app/lifetime): the three steps, their limits and refunds
- [Docs as one file](https://visitrack.app/llms-full.txt): install, cookies, bots, replays, events, API, MCP, imports
- [Revenue attribution](https://visitrack.app/docs/revenue), [Stripe](https://visitrack.app/docs/revenue-stripe) and
  [Lemon Squeezy](https://visitrack.app/docs/revenue-lemonsqueezy): what each webhook records
- [API reference](https://visitrack.app/docs/api-reference): resources, date ranges and row limits
- [Privacy policy](https://visitrack.app/privacy) and [GDPR page](https://visitrack.app/gdpr): cookies, IP lookup,
  replays
- [VisitTrack vs DataFast](https://visitrack.app/vs/datafast) and [vs Plausible](https://visitrack.app/vs/plausible):
  heatmaps, access per site, public dashboards
- [MRR by marketing channel](https://visitrack.app/blog/mrr-by-marketing-channel-stripe): the do-it-yourself method
- [Integrations](https://visitrack.app/integrations): the framework and site builder guides
- [npm package](https://registry.npmjs.org/visitrack): the command-line client and its license
- [Tracker](https://visitrack.app/tracker.js) and [replay script](https://visitrack.app/replay.js): size measured with
  `wc -c` and `gzip -c | wc -c`
