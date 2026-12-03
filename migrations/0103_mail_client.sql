-- Mail client upgrade (FounderData Pro, pro/worker/mail/, pro/docs/mail-admin-api.md): a changes feed, the needs reply
-- view, search, drafts, a send held for undo, signatures and the mail settings. Core holds the tables and columns, as
-- for every Pro feature. Core never writes them.
--
-- Rows each path writes (pro/test/cost.test.ts pins them):
--   every write that changes a thread         +1, for its mail_threads_by_updated entry (D1 counts an index entry an
--                                             insert or update adds as a row, removing one is free)
--   search_text, last_in_auto, signatures,    0: no index, so they ride on the row write they are part of
--   new_recipients, ai settings
--   a draft saved (created or changed)        1 (mail_compose has no index besides its key)
--   a send held for undo                      +3: the outbox row (or the update of a saved draft), its claim by the
--                                             queue consumer, its sent mark. 1 more later, when the hourly job deletes
--                                             the sent mark.
--   undo (cancel a held send)                 1
--   the settings                              1
--   the search backfill                       1 per message that had no search text, once, + 1 per run for its place
--
-- This file writes 2 rows per existing thread once (its updated_at and the index entry) and 1 per thread whose newest
-- received message looks automatic.

-- When anything about a thread last changed: a message in or out, read state, archive, trash, a delete for good, a
-- recount, a failed delivery of a message in it. GET .../changes reads threads by this index.
ALTER TABLE mail_threads ADD COLUMN updated_at INTEGER;
UPDATE mail_threads SET updated_at = last_at;
CREATE INDEX mail_threads_by_updated ON mail_threads (updated_at);

-- 1 when the thread's newest received message looked automatic (Auto-Submitted, Precedence bulk, junk, list or
-- auto_reply, List-Id, List-Unsubscribe, a noreply sender) or like spam (the push rule in docs/MOBILE-API.md section 3).
-- Written in the statement that adds the message to its thread. The needs reply view leaves these threads out.
ALTER TABLE mail_threads ADD COLUMN last_in_auto INTEGER NOT NULL DEFAULT 0;

-- Threads stored before this file, by the headers of their newest received message. The spam score is not read here.
UPDATE mail_threads SET last_in_auto = 1 WHERE last_in_at IS NOT NULL AND EXISTS (
  SELECT 1 FROM mail_messages m
  WHERE m.id = (SELECT n.id FROM mail_messages n WHERE n.thread_id = mail_threads.id AND n.direction = 'in' ORDER BY n.created_at DESC, n.id DESC LIMIT 1)
    AND (
      LOWER(SUBSTR(m.from_addr, 1, INSTR(m.from_addr, '@') - 1)) GLOB 'noreply*'
      OR LOWER(SUBSTR(m.from_addr, 1, INSTR(m.from_addr, '@') - 1)) GLOB 'no-reply*'
      OR LOWER(SUBSTR(m.from_addr, 1, INSTR(m.from_addr, '@') - 1)) GLOB 'donotreply*'
      OR LOWER(SUBSTR(m.from_addr, 1, INSTR(m.from_addr, '@') - 1)) GLOB 'do-not-reply*'
      OR LOWER(SUBSTR(m.from_addr, 1, INSTR(m.from_addr, '@') - 1)) IN ('mailer-daemon', 'postmaster', 'bounce', 'bounces', 'notification', 'notifications')
      OR (json_valid(m.headers_json) AND (
        json_extract(m.headers_json, '$."list-id"') IS NOT NULL
        OR json_extract(m.headers_json, '$."list-unsubscribe"') IS NOT NULL
        OR LOWER(COALESCE(json_extract(m.headers_json, '$.precedence'), '')) GLOB '*bulk*'
        OR LOWER(COALESCE(json_extract(m.headers_json, '$.precedence'), '')) GLOB '*junk*'
        OR LOWER(COALESCE(json_extract(m.headers_json, '$.precedence'), '')) GLOB '*list*'
        OR LOWER(COALESCE(json_extract(m.headers_json, '$.precedence'), '')) GLOB '*auto*'
        OR (json_extract(m.headers_json, '$."auto-submitted"') IS NOT NULL
          AND LOWER(TRIM(json_extract(m.headers_json, '$."auto-submitted"'))) NOT GLOB 'no*')
      ))
    )
);

-- What search reads: the subject, the sender and the To and Cc addresses with their names, and the first 8 KB of the
-- text (or of the HTML's text), lowercased. Written in the statement that stores a message in a thread, so it costs no
-- row. Mail an app sends that stays out of every thread has none. The hourly job `Mail search index` fills the
-- messages stored before this file, newest first, 1 row each.
ALTER TABLE mail_messages ADD COLUMN search_text TEXT;

-- Recipients of a message from the iPhone app that were not in its thread before (all of them for a new message or a
-- forward). The phone's daily recipient cap (PHONE_MAIL_DAILY_RECIPIENTS) adds these up. 0 for every other message.
ALTER TABLE mail_messages ADD COLUMN new_recipients INTEGER NOT NULL DEFAULT 0;

-- A signature per sending address. The client puts it into the text when a draft starts. The server never appends it.
ALTER TABLE mail_addresses ADD COLUMN signature_text TEXT;
ALTER TABLE mail_addresses ADD COLUMN signature_html TEXT;

-- Drafts and the outbox: one row per message being written or waiting out its undo window.
--   kind               new, reply or forward
--   state              draft, scheduled, sending, sent, failed, canceled, deleted. sent, canceled and deleted are
--                      marks the hourly job deletes after 24 hours, so GET .../changes can report them.
--   origin             dashboard, phone or agent
--   device_id          the phone that wrote or sent it (its daily caps count scheduled rows too)
--   key_id             the API key of an agent's send. An agent cancels only its own.
--   thread_id          the thread a reply or forward goes into
--   source_message_id  reply: the received message it answers. forward: the message forwarded
--   reply_all          a reply to everyone in the thread
--   from_field         "Name <address>" or NULL until chosen
--   to_json, cc_json, bcc_json  JSON arrays of addresses
--   text, html         the body as the client wrote it, html at most 512 KB
--   attachments_json   JSON list: [{ n, filename, content_type, size, source, message_id, message_n }], source
--                      upload or message. Uploads live in MAIL_BUCKET at draft/<id>/att/<n>.
--   new_recipients     recipients a phone's send adds that were not in the thread, for its daily cap
--   request_json       what a held POST /send carries beyond these columns: headers, tags, reply_to, the template
--                      version it was made from, the Idempotency-Key. NULL for a draft.
--   version            +1 on every change. A save or a send names the version it saw.
--   send_at            when the held send leaves. NULL for a draft.
--   message_id         the UUID the message gets, picked when the send is scheduled
--   claimed_at         when the queue consumer took it (state sending)
--   error              why a scheduled send failed before it left
CREATE TABLE mail_compose (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  state TEXT NOT NULL,
  origin TEXT NOT NULL,
  device_id TEXT,
  key_id TEXT,
  thread_id TEXT,
  source_message_id TEXT,
  reply_all INTEGER NOT NULL DEFAULT 0,
  from_field TEXT,
  to_json TEXT NOT NULL DEFAULT '[]',
  cc_json TEXT NOT NULL DEFAULT '[]',
  bcc_json TEXT NOT NULL DEFAULT '[]',
  subject TEXT NOT NULL DEFAULT '',
  text TEXT,
  html TEXT,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  new_recipients INTEGER NOT NULL DEFAULT 0,
  request_json TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  send_at INTEGER,
  message_id TEXT,
  claimed_at INTEGER,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) WITHOUT ROWID;

-- The deployment's mail settings, one row (id 1). No row reads as the defaults.
--   undo_seconds  0, 5, 10, 20 or 30: how long a send from the dashboard, the phone or an agent waits
--   ai_enabled    1 once the owner turned AI help on. Until then no thread text goes to a model.
--   ai_engine     auto, anthropic, openai or gemini. auto takes the first key set, in that order.
--   ai_model      NULL for the engine's default model
CREATE TABLE mail_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  undo_seconds INTEGER NOT NULL DEFAULT 10 CHECK (undo_seconds IN (0, 5, 10, 20, 30)),
  ai_enabled INTEGER NOT NULL DEFAULT 0,
  ai_engine TEXT NOT NULL DEFAULT 'auto',
  ai_model TEXT,
  updated_at INTEGER NOT NULL
);
