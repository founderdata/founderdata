# Changelog

Every release of FounderData, newest first. Core and FounderData Pro share version numbers, and each Pro release
contains the core release of the same version. The Swift package lists its own changes in
[ios/CHANGELOG.md](ios/CHANGELOG.md).

This file is made from `release.json` by `npm run release` (docs/RELEASING.md). Edit `release.json`, not this file.

## 1.6.0 (2026-12-03)

- Home adds up the money of all your sites in one currency, instead of listing each currency apart. Pick it under Settings, General. Sites in another currency count at the newest ECB rate, and a currency the ECB does not publish, such as KZT, takes the rate from a free daily feed. Each site's own pages keep its currency.
- The dashboard has a new design: one header on every page, one type scale, tables that fit a phone, and an error card with Try again wherever a part fails to load, instead of a skeleton that never ends.
- Menus, dialogs and the command palette work from the keyboard. Arrow keys move through a menu, Escape closes it, and focus goes back to what opened it.
- A chart over many sites names the 5 largest and folds the rest into a grey Other.
- A range of days compares with the same days before it, up to the same time of day, so a morning is never measured against a whole day.
- Settings says "Quiet since Nov 17" for a site that stopped sending visits, instead of Needs setup.
- When one visitor arrives through two channels, a line under the Channel, Referrer and Campaign tables says why their rows add up to more than the visitors.
- The read API answers 400 with the field's name for a bad date, filter or limit, and a key for one site gets 403 when it names another site.

FounderData Pro:

- Mail is a full mail client on the web. A rail holds Inbox, Needs reply, Waiting on them, Drafts, Sent, Archive and Trash, and Templates, Domains, API and Delivery move under Sending.
- Every send from the dashboard, the iPhone app, an agent or a Today card waits 10 seconds, so Undo brings it back to edit. Mail settings sets it to off, 5, 10, 20 or 30 seconds. Mail your apps send through the API never waits.
- Drafts save on the server as you type, so a reply you start on the web is there on the phone.
- New message, reply and forward open beside the thread with To, Cc and Bcc chips, people you mailed as suggestions, bold, italic, links and lists, and a signature for each sending address. Forward keeps the files.
- Search reads the subject, the people and the text of every message, and takes from:, to:, has:attachment and is:unread.
- Beside each thread, the customer panel shows the sender's plan, MRR, what they paid, refunds, visits, app sessions and top pages. Press i to hide it.
- AI help in Mail summarizes a thread and drafts a reply with your own Anthropic, OpenAI or Gemini key. It stays off until you turn it on, and it never sends.
- Threads say Replied, Answered or Not delivered, quoted text folds behind a button, and new mail shows up every minute. The Mail button and the browser tab show the unread count.
- Bring your old mail over from another provider with POST /api/mail-admin/import, and its threads continue where they stopped.
- In the iPhone app, Mail writes new messages and forwards, edits recipients, shares drafts with the web, and has Undo, search, the customer card and AI help. It keeps a copy of your inbox for when you're offline.
- Reply to a mail, archive it or mark it read from the iPhone lock screen. A full swipe in the iPhone inbox now archives instead of deleting.
- Agents search mail, read Needs reply and Waiting on them, and stop a send that waits for undo with cancel_send.
- AI visibility lists the searches each AI engine ran before it answered. Those are the questions your pages have to answer.
- Every AI visibility rate comes with its range, and prompts that name your brand are counted apart, so the headline says how often buyers find you without asking for you.
- AI visibility reads your robots.txt and says which AI bots may read your site.
- A prompt settles to a weekly check after 8 answers that agree, up from 4, so a lucky streak no longer cuts its checks. Prompts that settled on 4 check more often for a few weeks after the update.
- A verdict on an AI note says better or worse only when the change is bigger than chance, and inconclusive when every prompt moved the same way.
- Link building: your agent finds pages worth a link from your tracked keywords and the pages AI answers cite, drafts each pitch and tracks it to a live link. You send every email yourself. It adds the link_building tool and skill, for 41 MCP tools.
- The founderdata-ai-answers skill walks your agent through getting named in AI answers.
- The Plan tab opens with how your site grew since the plan started: revenue, visitors and revenue per visitor against where they began, a mark on each change your agent shipped, and the last 7 days on autopilot.
- Needs you has Undo on Mute 24 h, and muted cards stay listed with Unmute.
- In Pro, ⌘K also finds pages inside a section, and the entry pages and campaigns of the site you're on.

## 1.5.1 (2026-11-26)

- Your coding agent can set FounderData up from one prompt. It deploys, adds your sites, installs the tracker, connects your payment provider and connects itself over MCP. docs/AGENT-SETUP.md has the prompt.
- Home shows a setup card while a required step is open, with the next step and a prompt for your agent. A new install opens Get started on its first visit.
- A payment provider whose secret you saved reads Waiting until its first payment arrives, instead of Connected.
- npm run doctor checks your install without changing anything and names the next step. npm run connect opens a page on your own machine where you paste a provider's secret, so your agent never sees it.
- Agents read the setup steps with the get_setup MCP tool or GET /api/v1/setup.

FounderData Pro:

- Custom dashboards have a goal widget. It adds up this month across your sites in one currency against a monthly target, as revenue or as profit after Apple's share and each provider's fee.
- Custom dashboards have a search widget with one site's Search Console clicks, impressions, click-through rate and average position side by side.
- The Mail page has Inbox, Archive and Trash folders and an Unread filter. You can undo Archive and Trash for a few seconds, and restore a thread, delete it for good or empty the trash.
- In the iPhone app, Mail changes many threads in one go with one Undo, and Delete for good and Empty Trash finish at once.
- A thread you delete for good takes no more replies and puts no card in Today.

## 1.5.0 (2026-11-22)

- A bar on Home's revenue chart opens that day's revenue by site and by source, with the payments behind it.
- Live keeps every visit of its window in a scrolling list, instead of the newest 12.
- Send a "How did you hear about us?" answer from your own signup form with founderdata('answer', ...), and the Channel card on Overview has a Heard about tab.
- Settings > Updates lists every release between your version and the newest one, with what changed in core and in Pro.

FounderData Pro:

- Experiments and feature flags on your website, judged on revenue per visitor and a goal you pick. Experiments from your iOS app sit in the same list, and a chart note marks when each one starts and stops.
- Needs you on the web and Today in the iPhone app: mail that waits on your answer with your agent's draft, questions from your plan's agent, and what is broken now.
- Errors: uncaught JavaScript errors grouped into issues and sorted by the paying customers they hit, with an alert for new errors and for resolved ones that come back.
- Click maps drawn over your live page, scroll depth for every page, and Paths that follow visits up to 3 pages.
- A survey card asks "How did you hear about us?" and "Why are you canceling?", and cancel reasons also arrive from Stripe, Polar, the App Store and Google Play.
- People has a Retention view: weekly lifecycle bars and retention by the week people were first seen.
- Recordings skip idle stretches over 10 seconds, get a short summary, and filter by error, experiment version, channel, paying customer and funnel step.
- The iPhone app has a Mail tab with Sent, Archive and Trash, filters, search, and replies with files.
- The Mail inbox lists threads with a received message. A thread you started stays in Sent until someone answers.
- New websites start with Record visits and Remember visitors on. Sites you added before keep their settings.
- A key without read:revenue sees no money and does not learn who paid, in experiments, errors, recordings, people and paths.

## 1.4.0 (2026-11-20)

- The dashboard refuses cookie writes from other origins and sends frame and referrer headers.
- Erasing a user by id also erases their RevenueCat ids.
- The guide has a setup table for every integration: what it turns on and which secrets it needs.

FounderData Pro:

- Custom dashboards that your AI agent builds over MCP.
- AI visibility asks a prompt weekly instead of daily once its answers stop changing.

## 1.3.0 (2026-11-20)

No changes to core.

FounderData Pro:

- Mail problems alerts: a domain that fails its daily check, sends that fail, and received mail that FounderData could not store. Every alert channel gets them, and you can switch them off per channel on the Notifications page.

## 1.2.1 (2026-11-20)

No changes to core.

FounderData Pro:

- Pages such as /dashboard or /account can stay out of recordings, and the tracker sends no clicks or errors from those pages.

## 1.2.0 (2026-11-20)

- identify() takes traits, and a visitor profile shows every device with the same user id or email.
- Mail hooks and mail scopes for API keys, used by FounderData Pro's mail.

FounderData Pro:

- People: each person's visits, payments and a one-line story.
- Recordings of website visits, with typing hidden. They stay off until you switch them on in Settings, and can wait for consent.

## 1.1.0 (2026-11-19)

- Polar webhooks accept the signatures of endpoints made since September 2026, as well as the old key.
- Pro sections show what each report does and the current Pro price.

FounderData Pro:

- The license summary says a Pro license is personal to the buyer.

## 1.0.0 (2026-11-18)

- First public release: website and iOS app analytics with revenue attribution, on Cloudflare Workers and D1.

FounderData Pro:

- First release of FounderData Pro.
