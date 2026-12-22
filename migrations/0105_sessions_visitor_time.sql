-- The visitor index gets started_at, so "the visitor's latest session" (site_id = ? AND visitor_id = ? ORDER BY
-- started_at DESC LIMIT 1) is one index seek. That lookup runs on every cookieless hit (src/worker/identity.ts) and
-- every app launch (src/worker/app.ts).
--
-- With only (site_id, visitor_id), SQLite has no statistics on D1 and avoided the sort by walking sessions_site_time
-- instead: newest first, until it found the visitor. A new visitor has no session, so the walk read every session of the
-- site. Rows read grew with the square of traffic: 4,800 hits on a site with 4,300 sessions read 10 million rows, twice
-- the free plan's daily limit.
--
-- The name stays, so queries that say INDEXED BY sessions_visitor keep working. Rows written per write path do not
-- change: it is still one index entry per session, and no write path changes a session's started_at.
DROP INDEX sessions_visitor;
CREATE INDEX sessions_visitor ON sessions (site_id, visitor_id, started_at);
