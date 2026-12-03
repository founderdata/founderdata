-- ai_answers.queries: the web searches an AI engine ran for one answer (FounderData Pro, pro/worker/ai-engines.ts,
-- docs/AI-VISIBILITY.md "Searches the engines ran"). A JSON array of strings: whitespace collapsed, deduplicated without
-- regard to case, at most 8 queries of at most 200 characters each. NULL when the engine reported none (Google AI
-- Overviews never do) and on rows an agent pushed. The queries are untrusted text a model wrote: they are counted and
-- shown as text, never followed. The column rides on the answer's own row, so a check still writes the same 1 row.
ALTER TABLE ai_answers ADD COLUMN queries TEXT;
