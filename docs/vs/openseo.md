# FounderData vs OpenSEO

OpenSEO is an open-source (MIT) SEO research tool, also hosted, built around DataForSEO. It is strong at keyword research
that costs cents, rank tracking with schedules, backlinks, its own site crawler and an MCP server with OAuth and agent
skills. It runs on the same stack as FounderData, Cloudflare Workers and D1, or in Docker.

FounderData is analytics and revenue. Its SEO tab, in FounderData Pro, €99 or $99 once, tracks Google ranks and Search Console too, and its edge is that
search ties to visits, customers and revenue. Many people run both.

Checked on 29 December 2026. OpenSEO figures come from its [pricing page](https://openseo.so/pricing), its docs on
[rank tracking](https://openseo.so/docs/rank-tracking), [site audits](https://openseo.so/docs/site-audits),
[Search Console and analytics](https://openseo.so/docs/google-integrations) and
[keyword clustering](https://openseo.so/docs/skills/keyword-clustering), its
[AI visibility](https://openseo.so/features/ai-brand-visibility) and [MCP](https://openseo.so/features/mcp) pages, its
[README](https://github.com/every-app/open-seo) and its [release notes](https://github.com/every-app/open-seo/releases)
up to v0.1.38. They may have changed.

## Side by side

| | OpenSEO | FounderData Pro |
| --- | --- | --- |
| Hosting and license | MIT. Hosted, Docker, or Cloudflare | €99 or $99 once, a lifetime license on top of an MIT core. Cloudflare Workers and D1 only |
| Setup | Sign up for the hosted plan, or deploy it yourself | Your coding agent sets it up from one prompt ([AGENT-SETUP.md](../AGENT-SETUP.md)). It deploys to your Cloudflare account, adds your sites, installs the tracker and connects your payment provider. You log in to Cloudflare once, sign in where a provider asks, and paste each secret into a page on your own machine that the agent never sees |
| Hosted price | $10, $30 and $100 a month, including $10, $36 and $120 of usage. The hosted plan adds 28% to DataForSEO calls. A free plan gives $0.50 of usage once | No hosted plan |
| Data provider | DataForSEO. Hosted OpenSEO bills it as credits. Self-hosted, you use your own key or a treg account and pay the provider directly | Your DataForSEO login, for ranks and research. Your own keys for AI engines |
| Keyword research | About $0.05 a search on the hosted plan. Intent badges, wildcards, city volume | Suggestions with volume and difficulty, and the keywords a domain ranks for. Each costs DataForSEO's price per call and is cached 30 days in the research log |
| Rank tracking | Daily, weekly, monthly or manual, up to 1.5 cents per keyword per check. 1,000 keywords a tracker on the $10 plan, 5,000 self-hosted. Hosted checks need a paid plan | Up to 200 keywords a site, one check a day on DataForSEO. An estimated $3.60 to $7.20 a month at 10 or 20 results, and $15.60 to $19.20 with the AI Overview flag on. DataForSEO prices in our docs are unverified estimates |
| Rank history | Per tracker | 400 days |
| Search Console | Hosted: sign in with Google, no Google Cloud project. Self-hosted: your own OAuth client. Agents read up to 16 months, with Google's AI search data | Your Google OAuth client. 16 months of queries. The top 40 queries and 40 pages by clicks and by impressions are kept per day, not your whole long tail. A dashboard widget puts one site's clicks, impressions, click-through rate and position side by side |
| Cannibalization | No view in the app that we found. Its keyword clustering skill checks for it in your Search Console data | A view of queries that two of your pages share, over 28 days |
| Site audit | Its own crawler, with JavaScript rendering, on demand, weekly or monthly. Up to 10,000 pages paid or self-hosted, 50 on the free plan. Self-hosted on the Cloudflare free plan, audits stop at about 40 pages | No crawler. A Page audit reads a file your crawler pushes, up to about 5,000 URLs |
| Backlinks | Referring domains, new and lost, about $0.08 a domain overview. Data from DataForSEO, or from Moz with an API token | Stores a `backlinks` part you push and collects no link data. Pro tracks link outreach: candidate pages from rank checks and AI answer citations, each pitch from draft to live link |
| AI visibility | ChatGPT, Gemini, AI Overviews, AI Mode, Claude and Perplexity. A scheduled hosted answer costs $0.002 on the first four, $0.052 on Perplexity and $0.231 on Claude | OpenAI, Anthropic, Gemini, Perplexity and Google AI Overviews, with optional sentiment, share of voice and cited pages. A check costs about $0.008 to $0.033 by our estimate |
| Analytics tie-in | Organic traffic and conversions from GA4, PostHog, Plausible or Umami, and ecommerce from GA4 | Its own visits, customers and revenue, for every page and AI referral |
| Agents | More than 80 MCP tools, OAuth or API key, skills for audits, clustering and reports, plugins for Claude, Codex and Cursor | 41 MCP tools behind a pasted `fdk_` key, fourteen workflows served as MCP prompts and a research log. Chart notes that agents review |
| Reports | Saved agent reports, PDF, public share links | A weekly report, a research log, a share link. No PDF |
| Local SEO, IndexNow, Lighthouse | Yes | No. Core Web Vitals come from your real visitors |

## What FounderData does not do

- **No crawler.** Pushing your own crawler's output is the only audit path. OpenSEO crawls for you.
- **No backlink collection** and no competitor domain overview beyond the keywords a domain ranks for.
- **No SERP features, no IndexNow, no local rank grids, no Lighthouse runs.**
- **No keyword history import.** Keywords come in as a CSV list, and ranks start at zero on the day you add them.
- **Search Console keeps the top of the tail.** If your site has thousands of queries a day, the rest are missing from the
  decay and opportunities views.
- **Search setup takes an afternoon.** Your agent walks you through Connect Google, but it needs your own Google Cloud
  project, an exact redirect URI, two secrets and your sign-in. The agent sets the project to In production, because one
  left in Testing logs you out every 7 days. The backfill takes about two days. The setup checklist tests
  the DataForSEO login and shows any country DataForSEO refuses. A new keyword gets its first rank within about 15 minutes,
  because the cron runs every 5 minutes. 200 keywords take about 170 minutes to come back on the free plan.
- **No MCP OAuth.** Your agent holds a key.
- **A large MCP tool set,** and it loads before an agent reads a number.
- **Costs are estimates.** DataForSEO's prices are not verified in our docs. The monthly cap is soft, and the default of
  $10 a site stops about day 15 with 200 keywords and the AI Overview flag on.

## Moving over

1. Paste the prompt from [AGENT-SETUP.md](../AGENT-SETUP.md) into your coding agent. It deploys FounderData and adds the
   site.
2. **Connect Search Console** in the SEO tab. See [Connect Google](../SEO.md#connect-google). Or run `scripts/gsc-sync.mjs`
   from your machine, which needs no OAuth client and pushes 90 days. See [Sync Search Console](../SEO.md#sync-search-console).
3. **Add your keywords** with a CSV import, one `keyword` column, in the Google ranks view. See
   [Keyword research and rank tracking](../SEO.md#keyword-research-and-rank-tracking). Export them from OpenSEO's Saved
   Keywords as CSV first.
4. Add DataForSEO as two Worker secrets. Use the same account OpenSEO used if you like.
5. Keep OpenSEO for its crawler and research, or run both MCP servers, OpenSEO for research and FounderData for traffic,
   revenue and verdicts.
