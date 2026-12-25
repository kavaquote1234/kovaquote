ALTER TABLE users ADD COLUMN IF NOT EXISTS utm_source TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS utm_medium TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS utm_campaign TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS referrer_host TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_users_signup_source ON users(utm_source, utm_medium, utm_campaign, referrer_host);
