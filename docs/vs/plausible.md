# FounderData vs Plausible

Plausible is a privacy-friendly web analytics tool, open source under AGPL, with a hosted Cloud and a one-page dashboard.
Its users like how little there is to learn, the email reports that need no login, the free Search Console link and the
GA4 import. It is a traffic tool first. Revenue is an add-on.

FounderData Pro is for founders who want the same light dashboard plus payments, subscriptions, iOS apps and an agent
interface in one place. It costs €99 or $99 once and runs on your own Cloudflare account.

Checked on 28 December 2026, from Plausible's pricing page and its page code, its docs, its self-hosting page and its
GitHub repository. They may have changed.

## Side by side

| | Plausible | FounderData Pro |
| --- | --- | --- |
| Hosting and license | Hosted Cloud, or self-hosted Community Edition under AGPL | Your own Cloudflare account. A lifetime license on top of an MIT core |
| Price, hosted | Starter, 1 site, $9 a month for 10,000 pageviews and events, $19 for 100,000, $29 for 200,000, $49 for 500,000, $69 for 1 million. Growth, 3 sites and 3 members, $14, $29, $44, $74 and $104 at the same volumes. Business, 10 sites and 10 members, $19, $39, $59, $99 and $139. Yearly is 10 times monthly. 30-day trial | No hosted plan. €99 or $99 once, and Cloudflare's free plan covers about 3,100 web visits a day |
| Self-hosting | Community Edition needs ClickHouse. It lacks funnels, user journeys, revenue goals, SSO and the Sites API, and ships twice a year | One Worker and one D1 database. No Docker image. Your coding agent sets it up from one prompt ([AGENT-SETUP.md](../AGENT-SETUP.md)). It deploys to your Cloudflare account, adds your sites, installs the tracker and connects your payment provider. You log in to Cloudflare once, sign in where a provider asks, and paste each secret into a page on your own machine that the agent never sees |
| Revenue | Revenue goals on Business only. Sent from your site during the buyer's visit and credited to that visit. Its docs advise against sending renewals or refunds from webhooks | Server-side webhooks from Stripe, Dodo, Lemon Squeezy, Polar, Paddle, Gumroad, App Store and RevenueCat. Credited to the buyer's last visit from a real source, with renewals and refunds, and MRR |
| Funnels | Business only | Included |
| Email reports | Weekly and monthly, unlimited recipients, Slack reports, traffic spike emails | A Monday report and quiet-site alerts, plus a daily numbers message (MRR and change, new and churned subscriptions, revenue, visitors, Stripe check) and threshold alerts, to Slack, Discord, Telegram, a webhook or email |
| Search Console | Free integration | Connect Google with your own Google Cloud client, or a sync script. 16 months of queries |
| Import in | Google Analytics 4 through its API, and CSV. GA4 revenue is not imported | A Plausible export ZIP. Other tools' files may work, and only Plausible's is tested |
| Export out | A ZIP of CSVs capped at the top 300 rows, 100 for pages and exit pages, or a full-site export of daily CSVs | CSV export of every panel, visit, event, payment and subscription |
| API | Stats API v2, 600 requests an hour on Business | A read API with scoped keys, 120 new answers a minute per key |
| Agents | Plausible's own hosted MCP server at `plausible.io/mcp`, on all plans at no extra charge. It is read-only, has 2 tools (`list_sites` and `query_stats`) and signs in with OAuth 2.1. See [Plausible's MCP docs](https://plausible.io/docs/mcp) | MCP with scoped keys, 41 tools and fourteen workflows |
| iOS apps | Your own code can send screens and custom events to its [Events API](https://plausible.io/docs/events-api) | Swift SDK, StoreKit 2 and RevenueCat, onboarding and paywall funnels, retention, Apple Search Ads and ASO |
| AI referrals | Shows traffic from ChatGPT, Perplexity and Claude | The same, with the customers and revenue that followed, plus an AI visibility runner |

## What FounderData does not do

- **No hosted version.** There is no signup page. Your coding agent deploys it to your Cloudflare account, and you log in
  to Cloudflare yourself.
- **No Docker or Postgres option.** It runs on Cloudflare Workers and D1 only.
- **No GA4 import.** Only a Plausible-format export or a DataFast read comes in.
- **No single sign-on and no per-site permissions.** A teammate is an owner or a viewer for every site.
- **No ready-made Looker Studio connector, embeds or white label.** There is a read API and a share link.
- **No OAuth sign-in for MCP.** Your agent holds a key. Plausible's server signs in with OAuth.

## Moving over

1. In Plausible, open the site's settings, then Imports and exports, then Export data, and click Prepare download. An
   email tells you when the ZIP is ready.
2. In FounderData, open Settings, Import history, and choose the ZIP. The page reads it in your browser and sends daily
   totals. See [Import web history](../IMPORT.md). A year of history is about 4,400 database rows.
3. Imported days show only before FounderData's first own visit, so nothing is counted twice. Imported days have no
   revenue, because there were no visits to link a payment to.
4. Connect your payment provider for new revenue, and use [Import Stripe history](../GUIDE.md#import-stripe-history) for
   past payments.
5. Connect [Search Console](../SEO.md#connect-google).

## A note on Fathom, Umami and PostHog

Fathom has its own page: [FounderData vs Fathom](fathom.md). What we found, from the docs and changelogs of Fathom and
Umami in November 2026:

- **Fathom** keeps EU visitors on EU servers by default, added an AI assistant and an AI tab in October 2026, and
  imports GA4. It has no payment provider connection, only event values.
- **Umami** is MIT and has added session replay, heatmaps, Web Vitals, annotations, revenue reports and a read-only MCP
  server during 2026. FounderData Pro records visits, on by default for a new site, and draws click maps over your
  real page once you turn them on. Read [FounderData vs Umami](umami.md).
- **PostHog** has its own page: [FounderData vs PostHog](posthog.md). It says row by row what to keep PostHog for.

Only a Plausible-format export imports into FounderData today.
