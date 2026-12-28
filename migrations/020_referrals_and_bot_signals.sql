-- KB-8: referral codes and bot-signal columns. Idempotent; no rows deleted.

ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_prompt_dismissed BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill existing accounts with a random 8-character code (ambiguous characters removed).
DO $$
DECLARE
  r RECORD;
  candidate TEXT;
  alphabet TEXT := 'abcdefghjkmnpqrstuvwxyz23456789';
  i INTEGER;
BEGIN
  FOR r IN SELECT id FROM users WHERE referral_code IS NULL OR referral_code = '' LOOP
    LOOP
      candidate := '';
      FOR i IN 1..8 LOOP
        candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM users WHERE referral_code = candidate);
    END LOOP;
    UPDATE users SET referral_code = candidate WHERE id = r.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code) WHERE referral_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users(referred_by);

ALTER TABLE analytics_sessions ADD COLUMN IF NOT EXISTS webdriver BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE analytics_sessions ADD COLUMN IF NOT EXISTS interacted BOOLEAN NOT NULL DEFAULT FALSE;
