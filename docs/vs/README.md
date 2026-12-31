# FounderData compared with other tools

One page per tool you might be using now. Each page says what the other tool does well, puts the numbers side by side,
lists what FounderData does not do, and links the import path if you move.

| If you use | Read |
| --- | --- |
| DataFast | [FounderData vs DataFast](datafast.md) |
| VisitTrack | [FounderData vs VisitTrack](visittrack.md) |
| Google Analytics 4 | [FounderData vs Google Analytics](google-analytics.md) |
| Plausible, and a short note on Fathom and Umami | [FounderData vs Plausible](plausible.md) |
| Umami | [FounderData vs Umami](umami.md) |
| Rybbit | [FounderData vs Rybbit](rybbit.md) |
| Fathom | [FounderData vs Fathom](fathom.md) |
| Simple Analytics | [FounderData vs Simple Analytics](simple-analytics.md) |
| Cloudflare Web Analytics | [FounderData vs Cloudflare Web Analytics](cloudflare-web-analytics.md) |
| Counterscale | [FounderData vs Counterscale](counterscale.md) |
| Waggle | [FounderData vs Waggle](waggle.md) |
| Matomo | [FounderData vs Matomo](matomo.md) |
| PostHog for experiments, flags, replay, heatmaps, errors or surveys | [FounderData vs PostHog](posthog.md) |
| Mixpanel for event and user analytics | [FounderData vs Mixpanel](mixpanel.md) |
| OpenSEO | [FounderData vs OpenSEO](openseo.md) |
| Outflare | [FounderData vs Outflare](outflare.md) |
| Astro or Appfigures for App Store keywords | [FounderData vs Astro](astro.md) |
| RevenueCat charts or ChartMogul | [FounderData vs RevenueCat and ChartMogul](revenuecat-chartmogul.md) |
| Peec or Profound for AI visibility | [FounderData vs Peec and Profound](peec-profound.md) |

## What FounderData is

Analytics you host yourself on Cloudflare Workers and D1. It joins web and iOS visits and payments in one database, and
your AI agent reads them over MCP with one key. These pages compare FounderData Pro, €99 or $99 once: subscription
metrics, Search Console, rank checks, App Store ranks, AI answers, experiments, recordings, error tracking and 41 MCP
tools ([PRO.md](../PRO.md)). The free MIT core has the web and iOS analytics and the revenue attribution without them.
See the [README](../../README.md).

Your coding agent sets it up from one prompt. It deploys to your Cloudflare account, adds your sites, installs the
tracker and connects your payment provider. You log in to Cloudflare, sign in to providers and say yes to spend. See
[Set up FounderData with your agent](../AGENT-SETUP.md).

## How to read these pages

- The FounderData Pro columns describe release 1.5.1. The pages are updated with each release.
- Competitor prices, limits and features were checked in November 2026, from each vendor's own pages where we could read
  them. Vendors change plans often, so check the vendor's page before you decide. A line marked unverified came from one
  secondary source or could not be opened.
- FounderData numbers come from this repository's docs and code. Prices of third-party APIs that FounderData calls, such
  as DataForSEO, are estimates until your own invoice says otherwise.
- Every page has a section called "What FounderData does not do". The pages are not neutral marketing, but they try to
  be fair about what you give up.

## Gaps that apply to every page

These are not built, and no comparison here pretends otherwise.

- **No crawler.** The Page audit reads a file your own crawler pushes. See [SEO.md](../SEO.md#page-audit).
- **No RevenueCat key-based check.** The RevenueCat history check compares against a chart CSV you paste. ChartMogul has a
  key-based check.
- **No verified bot IPs and no crawler by citation by revenue table.** AI crawler hits and AI citations are listed
  separately. See [AI-VISIBILITY.md](../AI-VISIBILITY.md#ai-crawler-hits).
- **A large MCP tool set.** A Pro server exposes 41 tools, and a client loads all of their descriptions before it reads
  a number. See [MCP.md](../MCP.md).
- **No hosted version.** FounderData runs on your own Cloudflare account. Your coding agent does the setup, and it stops
  for what only you can do: the Cloudflare login, provider sign-ins and 2FA, pasting each secret into a page on your own
  machine, and saying yes to spend. `npm run doctor` and the [setup checklist](../GUIDE.md#setup-checklist) test each
  step live and name the next one.
