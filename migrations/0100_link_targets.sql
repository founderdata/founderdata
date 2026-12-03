-- link_targets: FounderData Pro's link building (pro/worker/links.ts, docs/API.md "Link building"). One row per page an
-- agent wants a link from: a best-of list, a resource page, a directory, a page that names the product without a link.
-- Agents find the page, draft the pitch, the owner sends it from their own inbox, and the agent records each step and
-- checks that a won link stays on the page. FounderData never fetches these pages and never sends the mail.
-- The primary key is the page, so a new target or a change costs 1 row written. 500 targets a site at most.
--   url              the page, normalized: lowercase host, no fragment, no utm_* parameters, no trailing slash
--   domain           its host without www.
--   kind             list, resource, directory, mention, guest_post, partner or other
--   status           found, drafted, sent, replied, live, declined, lost or skipped; status_at is when it last changed
--   found_via        serp, ai_answer, competitor_links, mention, manual or other; found_for the keyword or prompt
--   competitors      JSON array of the rivals the page names
--   contact          how to reach the author: a contact page, profile or published address (300 characters at most)
--   angle            why the page should name the product; draft the pitch the owner sends (4,000 characters at most)
--   link_url         the page on the site the link points to, or should
--   rel              follow, nofollow, sponsored or ugc, once live
--   authority        0 to 100 from authority_source (a domain rating from any tool); NULL when not measured
--   price_minor      what the publisher asked, in minor units of price_currency; NULL when nothing was asked
--   follow_up_on     YYYY-MM-DD the next follow-up is due; follow_ups how many were sent (2 at most)
--   checked_at       ms when someone last saw the link on the page
--   history          JSON array of [ms, status, actor, note], oldest first, the newest 30
CREATE TABLE link_targets (
  site_id TEXT NOT NULL,
  url TEXT NOT NULL,
  domain TEXT NOT NULL,
  title TEXT,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  status_at INTEGER NOT NULL,
  found_via TEXT,
  found_for TEXT,
  competitors TEXT NOT NULL DEFAULT '[]',
  contact TEXT,
  angle TEXT,
  draft TEXT,
  link_url TEXT,
  rel TEXT,
  authority INTEGER,
  authority_source TEXT,
  price_minor INTEGER,
  price_currency TEXT,
  follow_up_on TEXT,
  follow_ups INTEGER NOT NULL DEFAULT 0,
  checked_at INTEGER,
  history TEXT NOT NULL DEFAULT '[]',
  actor TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (site_id, url)
) WITHOUT ROWID;
