-- Idempotent migration: mark early production internal accounts (ids 1..10 created before 2026-12-26 UTC)
-- and add first-touch attribution + internal step columns.

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_internal BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE users
   SET is_internal = TRUE
 WHERE id BETWEEN 1 AND 10
   AND created_at < TIMESTAMPTZ '2026-12-26T00:00:00Z';

ALTER TABLE users ADD COLUMN IF NOT EXISTS landing_path TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS internal_source TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS internal_steps_json TEXT NOT NULL DEFAULT '[]';

ALTER TABLE analytics_sessions ADD COLUMN IF NOT EXISTS internal_source TEXT NOT NULL DEFAULT '';
ALTER TABLE analytics_sessions ADD COLUMN IF NOT EXISTS internal_steps_json TEXT NOT NULL DEFAULT '[]';
