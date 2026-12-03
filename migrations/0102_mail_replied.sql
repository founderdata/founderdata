-- Conversations in FounderData Pro mail (pro/worker/mail/store.ts, docs/MAIL.md): when the newest received and the
-- newest sent message of a thread happened, each on its own. The inbox sorts by the received one, so an answer moves
-- its conversation to the top and your own reply does not. The Sent folder sorts by the sent one. A thread whose sent
-- time is the later of the two reads as replied. Core holds the columns, as for every Pro feature. Core never writes
-- them.
--
--   last_in_at   the newest received message's time, ms. NULL for a thread nobody has answered yet: it is not in the
--                inbox
--   last_out_at  the newest sent message's time, ms, whatever its status. NULL for a thread without one
--
-- Rows each path writes (pro/test/cost.test.ts pins them): 1 more for each message that joins or starts a thread, for
-- the index entry of its direction, and 1 more per index when a thread's messages are counted again.
ALTER TABLE mail_threads ADD COLUMN last_in_at INTEGER;
ALTER TABLE mail_threads ADD COLUMN last_out_at INTEGER;

UPDATE mail_threads SET
  last_in_at = (SELECT MAX(m.created_at) FROM mail_messages m WHERE m.thread_id = mail_threads.id AND m.direction = 'in'),
  last_out_at = (SELECT MAX(m.created_at) FROM mail_messages m WHERE m.thread_id = mail_threads.id AND m.direction = 'out');

-- A thread that a sent message started never learned which address its answers arrive at, so the Address filter left
-- it out. Threads that start this way take the address from their first answer now; this fills the ones stored before.
UPDATE mail_threads SET address_id = (
  SELECT a.id FROM mail_messages m
    JOIN json_each(m.to_json) r
    JOIN mail_domains d ON d.id = m.domain_id
    JOIN mail_addresses a ON a.domain_id = d.id AND LOWER(r.value) = a.local || '@' || d.name
  WHERE m.thread_id = mail_threads.id AND m.direction = 'in'
  ORDER BY m.created_at LIMIT 1)
WHERE address_id IS NULL AND last_in_at IS NOT NULL;

CREATE INDEX mail_threads_by_last_in ON mail_threads (last_in_at) WHERE last_in_at IS NOT NULL;
CREATE INDEX mail_threads_by_last_out ON mail_threads (last_out_at) WHERE last_out_at IS NOT NULL;
