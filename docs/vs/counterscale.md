# FounderData vs Counterscale

Counterscale is open-source web analytics that you deploy to your own Cloudflare account, under the MIT license. It
runs on Cloudflare Workers and Workers Analytics Engine, and one command, `npx @counterscale/cli@latest install`, deploys
it. The site said it sets no cookies. The dashboard shows visitors, views, bounce rate, referrers, paths, browsers, countries, devices
and UTM tags for the last 90 days. Its tracker is under 5 KB, and it also ships a server-side module for pageviews.

We make FounderData, so read this page with that in mind. FounderData also runs on your own Cloudflare account, but it
ties every visit to the payments that came after it and lets your AI agent read the numbers over MCP. It is built for
people who sell something. If you want a small pageview counter with a short install, no database to think about and
nothing to buy, Counterscale fits and FounderData does not.

Checked on 17 December 2026, from Counterscale's website, its GitHub repository (README, release notes, source files and
open issues) and its npm package (see [Sources](#sources)). On 2 January 2027 its website, counterscale.dev, showed an
expired-domain page, so what this page quotes from the website is what it said on 17 December. They may have changed, so
check them before you decide. For a shorter note on other web analytics tools, see
[FounderData vs Plausible](plausible.md#a-note-on-fathom-umami-and-posthog).

## Side by side

| | Counterscale | FounderData | Keep Counterscale for |
| --- | --- | --- | --- |
| Hosting and setup | Self-hosted on your Cloudflare account. The README says Counterscale "is powered primarily by Cloudflare Workers and Workers Analytics Engine". It asks for macOS or Linux, Node v20 or above and a free or paid Cloudflare account. Before the installer you set up a workers.dev subdomain, enable Analytics Engine in the dashboard and create an API token with `Account.Account Analytics` permission. Then `npx wrangler login` and the installer. The site said "up and running in just 5 minutes". The only database is the Analytics Engine dataset, which the dashboard reads over Cloudflare's API. Its pages describe no hosted version | Your own Cloudflare account: a Worker and a D1 database. No hosted version. `git clone`, `npm install` and `npm run setup` take Node.js 20 and a free Cloudflare account, or your coding agent does them from one prompt ([AGENT-SETUP.md](../AGENT-SETUP.md)) | An install that is one `npx` command and needs no repository clone |
| Price | The code is free under MIT and you bring your own Cloudflare account. The site said: "Records up to 50k pageviews/day on Cloudflare's free Workers plan. Need more? Scales up to millions for pennies." The README says the free tier "could hypothetically support up to 100k hits/day". We did not test either figure. Its pages list no paid edition | Core is free under MIT. FounderData Pro is €99 or $99 once. The free Cloudflare plan covers about 3,100 web visits a day: the limit you hit first is 100,000 D1 rows written a day. Past that, Workers Paid is $5 a month. See [What it costs](../../README.md#what-it-costs). The units differ: Counterscale counts pageviews and FounderData counts visits with goals and speed data | A higher free-plan ceiling for plain pageviews, if its figure holds |
| Limits and sampling | The README says "Cloudflare Analytics Engine uses sampling to make high volume data ingestion/querying affordable at scale" and links Cloudflare's page on how that works. The site set no cap of its own | Nothing is metered by FounderData. Cloudflare's limits apply. It stores each visit it receives. Only the Paths view reads a sample, when a range has more than 75,000 events, and the answer says so | |
| Where the data lives | The Analytics Engine dataset in your Cloudflare account. Its pages name no storage region and no EU option | A D1 database in your own account. Created with `--region eu`, it is stored in the EU. The Worker handles each request in the Cloudflare data center nearest the visitor, so the data is stored in the EU and not processed only there. See [Privacy](../PRIVACY.md) | |
| Cookies and visitor id | The site said "No cookies, no browser fingerprinting". The server code (`collect.ts`) carries the comment "Cookieless visitor/session tracking" and decides whether a request is a new visitor from the `If-Modified-Since` header, so a visitor is new when that date is not today. It stores no visitor id of its own in the pages we read | No cookies by default. The visitor id is a hash with a daily-rotating salt, and the IP is never stored. Cookies only when your site turns them on after consent. Without cookies the visitor id changes every day at 00:00 UTC, unless the site calls `identify()` | |
| How long data stays | The site said "Data is retained for only 90 days". The README says Analytics Engine has "maximum 90 days retention", so Counterscale "can only show the last 90 days of recorded data". It adds that Counterscale keeps long-term storage "in an R2 bucket using Apache Arrow files", on by default and switched off with `storage disable`. Its pages do not say whether the dashboard reads those files | You set it. Visits and events go after 24 months by default (`RETENTION_MONTHS`). A payment keeps its source after old visits are deleted | A copy of your history in files in your own R2 bucket |
| Dashboard | Totals for visitors, views and bounce rate, a time series, and cards for referrer, paths, browser, browser version, country, device and the five UTM fields. Intervals are today, yesterday, 24 hours, 7, 30 and 90 days, with filters. This comes from the dashboard source in the repository, not from a feature page | Visitors, revenue, conversion rate, revenue per visitor, bounce rate and session time, each against the previous period, plus who is online now. Channel, referrer, UTM campaign and keyword, pages, entry pages, outbound links, button clicks, custom goals and funnels. See the [README](../../README.md#what-you-get) | |
| Revenue and attribution | Its site and README list no revenue report, no payment provider connection and no conversion report | Payment webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, the App Store and RevenueCat, credited to the buyer's last visit from a real source. Source panels can credit the first visit instead. Renewals and refunds count. Without cookies, linking a signup to its earlier visits needs `identify()`. MRR, churn and cohorts are in Pro | |
| Goals, events and funnels | The README's tracker methods are `init`, `isInitialized`, `getInitializedClient`, `trackPageview` and `cleanup`. Its pages list no goals, custom events or funnels. An issue titled "Support for custom event tracking" has been open since 11 July 2025, and a pull request titled "Adds custom event tracking to Counterscale (click, focus, blur, submit, reset)" opened on 15 December 2026 and is open | Goals and funnels in core. Pro adds web retention and lifecycle, and Paths of up to 3 pages | |
| Session replay and heatmaps | Its pages list neither | Pro, web only. Recordings go to an R2 bucket in your account, every input is masked, and recording can wait for cookie consent. Click maps and scroll depth are drawn over your real https page | |
| Page speed | Its pages list no Core Web Vitals | Core Web Vitals from real visitors: the 75th percentile of LCP, INP, CLS, FCP and TTFB with Google's rating, overall, per device and per page. Core collects them and serves them over the API and MCP, and the Page speed card is in Pro | |
| Tracker size | `tracker.js` from its npm package `@counterscale/tracker` 3.4.1 was 4,898 bytes and 1,894 bytes gzipped on 17 December 2026. The copy its demo deployment served that day was 4,975 bytes and 1,919 gzipped. Its docs state no size | `script.js` is 15,554 bytes, 6,670 gzipped | A tracker about a third of the size |
| Server-side tracking | A `@counterscale/tracker/server` module with `init` and `trackPageview(opts)`. Tracking errors do not throw. Its SERVER.md says it always reports the hit as a new visit, "since there's no browser session tracking" | No npm package for it. `POST /api/event` takes the same events from a server, a browser extension or curl, needs no key, and answers with cookieless ids when you send none ([API.md](../API.md#events)) | A ready npm module for server-side pageviews |
| Search Console and AI visits | Its pages mention neither | In Pro, Search Console with 16 months of queries next to visits and revenue per page. A Channel AI and AI assistants under Referrer. Pro's Content tab lists ChatGPT, Claude, Perplexity, Gemini and Copilot with visitors, customers and revenue | |
| Agents and API | Its pages describe no public API and no MCP server. The README says the dataset "is communicated entirely over HTTP using Cloudflare's API". We did not try to query it | An MCP server at `/mcp` on your own Worker, with scoped keys: 10 tools in core, 41 with Pro, and fourteen workflows. A key without `read:revenue` sees no money. A key with `notes:write` can log a change, and FounderData compares the days after it with the days before. See [MCP](../MCP.md) | |
| Teams | An optional password for the dashboard, set in the installer. The README says that if you choose No, "your dashboard will be publicly accessible without authentication". The `auth` command can enable, disable or roll the password. The release notes for 3.2.0 call it "Single User Auth". Its pages mention no teams or roles | One admin password and one shared viewer password in core. Pro adds teammates with their own login, each an owner or a viewer for every site | |
| Apps | Its pages describe a browser script, a client npm module and a server module. They list no iOS or Android SDK | A Swift SDK for iOS 17 and later, with StoreKit 2 and RevenueCat purchases. No Android | |
| Import and export | Its pages list no import and no export tool. The R2 files are its only long-term copy | Only a Plausible-format export or a DataFast read comes in ([IMPORT.md](../IMPORT.md)). CSV export of every panel, visit, event, payment and subscription | |
| License and releases | MIT, "Copyright 2025 Ben Vinegar". The latest release on GitHub, 3.4.1, is dated 15 December 2025. The last commit on the main branch is dated 4 October 2026. The README says Modem sponsors it | MIT for core. Pro is a one-time license for the private `pro/` folder ([PRO.md](../PRO.md)) | |

## What FounderData does not do

- **No hosted version.** There is no signup page. You deploy it to your own Cloudflare account, and that needs a
  terminal. Counterscale has no hosted version either.
- **More setup steps.** FounderData starts from `git clone`, `npm install` and `npm run setup`, and a free Cloudflare plan
  is enough. Counterscale's site said 5 minutes with one `npx` command. We did not time either.
- **A lower free-plan ceiling.** FounderData's free plan covers about 3,100 web visits a day. Counterscale's site claimed
  up to 50k pageviews a day. The units differ and we ran neither at that load.
- **A bigger tracker.** FounderData's script is 15,554 bytes, 6,670 gzipped. Counterscale's `tracker.js` was 4,898 bytes,
  1,894 gzipped.
- **No npm tracker package and no server module.** You add a script tag. A server sends events with `POST /api/event`.
- **No Counterscale import.** Only a Plausible-format export or a DataFast read comes in
  ([IMPORT.md](../IMPORT.md)). Your Counterscale history stays where it is.
- **Not free to the end.** Core is free. Pro is €99 or $99 once. Counterscale's pages list no paid edition.
- **Logins for a team are in Pro.** Core has one admin password and one viewer password.
- **The Page speed card, Search Console, replay and click maps are in Pro.**
- **No Android SDK.** Apps are iOS only, and recordings and click maps are web only.

## Moving over

1. Deploy FounderData and add your site. See [Deploy a fresh copy](../../AGENTS.md#deploy-a-fresh-copy).
2. Add the tracker next to Counterscale's script. The two can run side by side while you compare numbers. Expect
   different counts. Counterscale reads Analytics Engine, which samples, and counts a visitor by the `If-Modified-Since`
   date. FounderData stores each visit and counts daily visitor ids.
3. Connect your payment provider, so revenue starts to arrive by webhook. Use
   [Import Stripe history](../GUIDE.md#import-stripe-history) for past payments.
4. Keep Counterscale running until FounderData has the weeks of history you need. FounderData cannot read Counterscale.
   The dashboard shows 90 days. If long-term storage was on, the older rows are Apache Arrow files in your R2 bucket, which FounderData does not read. Write down any numbers you want to keep.
5. Remove Counterscale's script when you are done. Its README lists the `install`, `auth` and `storage` commands and
   no uninstall, so delete its Worker from your Cloudflare dashboard yourself if you want it gone. Then turn on in
   Settings what you use from Pro. In Pro, connect [Search Console](../SEO.md#connect-google).

## Links

- [Revenue attribution with Stripe](../GUIDE.md#revenue-attribution-with-stripe) and [Page speed](../GUIDE.md#page-speed)
  in the guide
- [MCP](../MCP.md) and [Privacy](../PRIVACY.md)

## Sources

Counterscale's pages, read on 17 December 2026. The GitHub and npm pages were read again on 2 January 2027:

- The website, counterscale.dev: MIT license, "Data is retained for only 90 days", the 50k pageviews a day claim, "No cookies, no browser fingerprinting", the 5-minute setup, the install command, sponsor. Not linked, because it showed an expired-domain page on 2 January 2027
- [README](https://github.com/benvinegar/counterscale/blob/main/README.md): Workers and Analytics Engine, the 90 day limit, R2 long-term storage, requirements, Cloudflare preparation, installer, tracker methods, server module, optional password, CLI commands, sampling, the 100k hits a day note
- [LICENSE](https://github.com/benvinegar/counterscale/blob/main/LICENSE): MIT, copyright 2025 Ben Vinegar
- [Repository](https://github.com/benvinegar/counterscale) and [releases](https://github.com/benvinegar/counterscale/releases): last commit on main 4 October 2026, 3.4.1 on 15 December 2025, 3.4.0 notes on long-term storage, 3.2.0 notes on single user auth
- [Dashboard source](https://github.com/benvinegar/counterscale/blob/main/packages/server/app/routes/dashboard.tsx) and its [stats card](https://github.com/benvinegar/counterscale/blob/main/packages/server/app/routes/resources.stats.tsx): the cards, the intervals, visitors, views and bounce
- [Collect handler](https://github.com/benvinegar/counterscale/blob/main/packages/server/app/analytics/collect.ts): the cookieless visitor check
- [Server module notes](https://github.com/benvinegar/counterscale/blob/main/packages/tracker/SERVER.md): the hit type for server-side pageviews
- [Issue 200](https://github.com/benvinegar/counterscale/issues/200) and [pull request 274](https://github.com/benvinegar/counterscale/pull/274): custom event tracking
- [@counterscale/tracker on npm](https://www.npmjs.com/package/@counterscale/tracker), version 3.4.1 tarball: `dist/loader/tracker.js`, size measured with `wc -c` and `gzip -c | wc -c`
- The Counterscale demo's tracker script, demo.counterscale.dev/tracker.js: size measured with `curl` on 17 December 2026. Not linked, because it did not load on 2 January 2027
