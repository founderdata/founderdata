# FounderData vs Waggle

Waggle is open-source, cookieless analytics that runs in your own Cloudflare account, under the MIT license, by Max
Marele. It is made for sites on Cloudflare Workers and also counts sites hosted anywhere else. You install it by giving a
coding agent one sentence or by running `npm run setup`. One console shows people, visits and page views for all your
sites, with live visits, countries, referrers, pages, `utm_source` tags and devices. It also takes named events, draws
funnels and has a read-only MCP endpoint.

We make FounderData, so read this page with that in mind. FounderData also runs on your own Cloudflare account, and your
coding agent can set it up too. FounderData ties payments from Stripe, the App Store and six other providers to the
visit that brought the buyer, and shows revenue per source. Waggle can use a payment as a funnel step, but its pages
list no revenue report. If you want a free console for visitor numbers across your sites, locked behind Cloudflare
Access, with a smaller tracker and nothing to buy, Waggle fits and FounderData does not.

Checked on 30 December 2026, from Waggle's website and its GitHub repository (see [Sources](#sources)). Waggle's first
public version is dated 4 December 2026, so check those pages before you decide. For a shorter note on other web
analytics tools, see [FounderData vs Plausible](plausible.md#a-note-on-fathom-umami-and-posthog).

## Side by side

| | Waggle | FounderData | Keep Waggle for |
| --- | --- | --- | --- |
| Hosting and setup | Your own Cloudflare account: two Workers (a collector and a console), a Workers Analytics Engine dataset and two KV namespaces. No hosted version, and its roadmap lists one under "Not planned". It needs Node 22.12 or newer, npm, Git and a Cloudflare account, and the free plan works. A coding agent installs it from one sentence, or you run `git clone`, `npm ci` and `npm run setup`. You approve the Cloudflare sign-in and protect the console with Access. If your account never used Zero Trust, Cloudflare asks once for card details, which the README says are not charged | Your own Cloudflare account: a Worker and a D1 database. No hosted version. `npm run setup` takes Node.js 20 and a free Cloudflare account, or your coding agent does it from one prompt ([AGENT-SETUP.md](../AGENT-SETUP.md)) | |
| Price | Free, MIT. Its pages list no paid edition. The README says Workers Paid "doesn't unlock anything in Waggle" | Core is free under MIT. FounderData Pro is €99 or $99 once. The free Cloudflare plan covers about 3,100 web visits a day. See [What it costs](../../README.md#what-it-costs) | Every Waggle feature for free |
| Limits and sampling | Each page view is one Worker request, and Cloudflare's free plan allows 100,000 a day across your account. The console gets 10,000 Analytics Engine reads a day. Workers Paid, from $5 a month, includes 10 million page views a month. At high traffic Analytics Engine samples: the README says visits and page views stay accurate, people become estimates and the console says "about" | Nothing is metered by FounderData. Cloudflare's limits apply. It stores each visit it receives. Only the Paths view reads a sample, when a range has more than 75,000 events, and the answer says so | A much higher free-plan ceiling for page views |
| Where the data lives | Page views in Analytics Engine, settings and salts in KV, all in your account. Its pages name no storage region and no EU option | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the Cloudflare data center nearest the visitor, so the data is stored in the EU and not processed only there. See [Privacy](../PRIVACY.md) | |
| Cookies and visitor id | No cookies. The snippet saves nothing in the visitor's browser unless someone opts out. A person is a hash of a random daily salt, the IP address, the user agent and the site. The salt is deleted after about two days, and the IP address is not stored | No cookies by default. The visitor id is a hash with a daily-rotating salt, and the IP is never stored. Cookies only when your site turns them on after consent. Without cookies the visitor id changes every day at 00:00 UTC, unless the site calls `identify()` | |
| How long data stays | About 90 days, then Cloudflare drops it. You cannot delete counted page views before that | You set it. Visits and events go after 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted | |
| Bots and your own visits | Bots, crawlers, link previews and headless browsers are dropped before anything is stored. Opening the console marks your network as yours for 7 days, on every site, and you can switch that off. `?waggle-ignore=1` opts out one browser | Bots are filtered by user agent and the `navigator.webdriver` flag. Visits from cloud networks are left out of visitor counts until you turn them on. `?rt_ignore=true` stops counting one browser | Leaving your own network out without opting out each browser |
| Dashboard | People, visits and page views for each site, for today, yesterday, 7, 30 or 90 days, a month or custom dates, compared with the period before. Live visits, a country map, referrers, pages, `utm_source`, devices, filters and chart notes. With an optional read-only Cloudflare token it marks releases on the charts. Its pages list no bounce rate or session time | Visitors, revenue, conversion rate, revenue per visitor, bounce rate and session time, each against the previous period, plus who is online now. Channel, referrer, UTM campaign and keyword, pages, entry pages, outbound links, button clicks, custom goals and funnels. See the [README](../../README.md#what-you-get) | Release marks read from your Cloudflare account |
| Single-page apps | The README says it counts full page loads only. Page changes made by client-side routing are not counted yet | Handled automatically | |
| Revenue and attribution | After you add a write key, your server can send a `paid` event with an amount and currency, and use it as a funnel step. Its pages list no revenue report and no payment provider connection, and the console's queries do not read the amount back. The roadmap says "A dedicated Sales view may return", under "Maybe later" | Payment webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, credited to the buyer's last visit from a real source. Source panels can credit the first visit instead. Renewals and refunds count. MRR, churn and cohorts are in Pro | |
| Goals, events and funnels | `window.waggle.track("signup")` on the page, or a POST from your server. Funnels for each site, with steps that are events, pages or path patterns such as `/blog/*`, followed by visitor on the same day. When your server sends the customer's start date, it estimates completion by cohort within the same day, 7 days or 30 days | Goals and funnels in core. Pro adds web retention and lifecycle, and Paths of up to 3 pages | |
| Session replay and heatmaps | Its pages list neither | Pro, web only. Recordings go to an R2 bucket in your account, every input is masked, and recording can wait for cookie consent. Click maps and scroll depth are drawn over your real https page | |
| Page speed | Its pages list no Core Web Vitals | Core Web Vitals from real visitors: the 75th percentile of LCP, INP, CLS, FCP and TTFB with Google's rating, overall, per device and per page. Core collects them and serves them over the API and MCP, and the Page speed card is in Pro | |
| Tracker size | `w.js` from the repository was 7,851 bytes and 3,231 bytes gzipped on 30 December 2026. Your collector serves that file. The home page says 2.4 KB gzipped | `script.js` is 15,554 bytes, 6,670 gzipped | A tracker about half the size |
| Search Console and AI visits | Search Console is off by default. It shows up to 10 queries for each site, by clicks, with impressions and average position over 28 days. You set up a Google OAuth client and store three secrets with Wrangler. Referrers such as ChatGPT are shown by name | In Pro, Search Console with 16 months of queries next to visits and revenue per page. A Channel AI and AI assistants under Referrer. Pro's Content tab lists ChatGPT, Claude, Perplexity, Gemini and Copilot with visitors, customers and revenue | Search queries without buying anything |
| Agents and API | An MCP endpoint at `/mcp` on your console, off by default, with four read-only tools: `overview`, `top`, `live` and `sites`. The agent signs in with a Cloudflare Access service token that you create. Ask AI, also off by default, answers questions inside the console through Workers AI in your account, capped at about 100 a day | An MCP server at `/mcp` on your own Worker, with scoped keys: 10 tools in core, 41 with Pro, and fourteen workflows. A key without `read:revenue` sees no money. A key with `notes:write` can log a change, and FounderData compares the days after it with the days before. See [MCP](../MCP.md) | Questions in plain words inside the dashboard, and a four-tool list for your agent |
| Teams | The console is locked behind Cloudflare Access, with no passwords of its own. You allow people by email address or by Cloudflare account membership, and Zero Trust's free plan covers up to 50. Anyone who can sign in can change settings. Its pages list no roles | One admin password and one shared viewer password in core. Pro adds teammates with their own login, each an owner or a viewer for every site | Sign-in by email address for a team, free |
| Apps | A script tag for web pages and a keyed endpoint for server events. Its pages list no iOS or Android SDK | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android | |
| Import and export | Its pages list no import and no export | Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). CSV export of every panel, visit, event, payment and subscription | |
| License and releases | MIT, "Copyright (c) 2026 Max Marele". The Updates page lists 1.0 on 4 December 2026 and 1.2.3, the newest, on 5 December 2026. The repository has no GitHub releases or tags, and its last commit on main is dated 24 December 2026. `npm run update` pulls and redeploys, and `npm run uninstall` removes both Workers and both KV stores | MIT for core. Pro is a one-time license for the private `pro/` folder ([PRO.md](../PRO.md)) | |

## What FounderData does not do

- **No hosted version.** You deploy it to your own Cloudflare account. Waggle has no hosted version either.
- **A lower free-plan ceiling.** FounderData's free plan covers about 3,100 web visits a day. Waggle's counts up to
  100,000 page views a day, less whatever else your account's Workers use. The units differ and we ran neither at that
  load.
- **A bigger tracker.** FounderData's script is 15,554 bytes, 6,670 gzipped. Waggle's `w.js` was 7,851 bytes, 3,231
  gzipped.
- **No Cloudflare Access sign-in built in.** Core has one admin password and one viewer password. Logins per person are
  in Pro.
- **No automatic exclusion of your own network.** You open `?rt_ignore=true` once in each browser.
- **No question box in the dashboard.** You ask through your own agent over MCP.
- **No release marks from Cloudflare.** You or your agent add a note to the chart.
- **Search Console is in Pro.** Waggle's query list is free.
- **Not free to the end.** Core is free. Pro is €99 or $99 once. Waggle's pages list no paid edition.
- **No Waggle import.** Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). Your
  Waggle history stays where it is.
- **No Android SDK.** Apps are iOS only, and recordings and click maps are web only.

## Moving over

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Waggle's script. The two can run side by side while you compare numbers. Expect different
   counts. Waggle leaves out your own network and does not count client-side page changes.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments. If your server sends events to Waggle,
   point those calls at [`POST /api/event`](../API.md#events) and change the fields to match.
4. Keep Waggle running until FounderData has the weeks of history you need. FounderData cannot read Waggle, and Waggle's
   pages list no export. Its data lasts about 90 days, so write down any numbers you want to keep.
5. Remove Waggle's script when you are done. `npm run uninstall` removes its Workers and KV stores, and you delete the
   console's Access app in Zero Trust yourself. Then turn on in Settings what you use from Pro. In Pro, connect
   [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe) and [Page speed](../GUIDE.md#page-speed)
  in the guide
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

Waggle's pages, read on 30 December 2026:

- [Website](https://projectwaggle.com/): MIT license, the two Workers, dataset and KV namespaces, the dashboard highlights, the 2.4 KB figure, install steps
- [llms.txt](https://projectwaggle.com/llms.txt): price, free-plan requests, cookies, storage, sampling
- [Updates](https://projectwaggle.com/updates/): release notes and dates, custom ranges, chart notes, referrer names
- [README](https://github.com/marele/waggle/blob/main/README.md): requirements, Access and the card step, counting rules, single-page apps, Ask, Search Console, MCP, release marks, events and funnels, update, uninstall, limits
- [INSTALL.md](https://github.com/marele/waggle/blob/main/INSTALL.md): the agent install and what you do yourself
- [PRIVACY.md](https://github.com/marele/waggle/blob/main/PRIVACY.md): stored fields, the daily hash, own visits, Access, no early delete
- [ROADMAP.md](https://github.com/marele/waggle/blob/main/ROADMAP.md): what is in, "Maybe later" and "Not planned"
- [LICENSE](https://github.com/marele/waggle/blob/main/LICENSE): MIT, copyright 2026 Max Marele
- [Console queries](https://github.com/marele/waggle/blob/main/console/src/query.js): what the console reads from a payment event
- [Tracker source](https://github.com/marele/waggle/blob/main/collector/public/w.js): size measured with `wc -c` and `gzip -c | wc -c` on the raw file
- [Repository](https://github.com/marele/waggle), [releases](https://github.com/marele/waggle/releases) and [commits](https://github.com/marele/waggle/commits/main): no releases, last commit on main 24 December 2026
