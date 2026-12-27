-- Roleplay polish: recovery flash, monotonic free-tier usage, 3-decimal tax storage.
-- users.timezone already exists from 003_business_timezone.sql. Do not overwrite chosen zones.

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS recovery_flash TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS monthly_estimate_usage (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,
  used_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, year_month)
);

-- One-time marker so tax values are scaled from basis points (percent * 100)
-- to thousandths of a percent (percent * 1000) exactly once, preserving 8.875%.
CREATE TABLE IF NOT EXISTS schema_flags (
  flag TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM schema_flags WHERE flag = 'tax_scale_milli') THEN
    UPDATE estimates SET tax_rate_bps = tax_rate_bps * 10;
    UPDATE invoices SET tax_rate_bps = tax_rate_bps * 10;
    UPDATE users SET default_tax_bps = default_tax_bps * 10;
    UPDATE estimate_approval_records
    SET snapshot_json = jsonb_set(
      snapshot_json::jsonb,
      '{tax_rate_bps}',
      to_jsonb(COALESCE((snapshot_json::jsonb->>'tax_rate_bps')::int, 0) * 10)
    )::text
    WHERE snapshot_json IS NOT NULL
      AND btrim(snapshot_json) <> ''
      AND left(btrim(snapshot_json), 1) = '{'
      AND snapshot_json::jsonb ? 'tax_rate_bps';
    INSERT INTO schema_flags (flag) VALUES ('tax_scale_milli');
  END IF;
END $$;

-- Business logo stored as a validated data URL (PNG, JPEG, or WebP only).
ALTER TABLE users ADD COLUMN IF NOT EXISTS logo_data_url TEXT NOT NULL DEFAULT '';

-- Allow a deposit invoice and a remaining-balance invoice for the same quote.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_kind TEXT NOT NULL DEFAULT 'full';
DO $$
DECLARE
  conname text;
BEGIN
  FOR conname IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'invoices' AND c.contype = 'u'
      AND pg_get_constraintdef(c.oid) ILIKE '%estimate_id%'
  LOOP
    EXECUTE format('ALTER TABLE invoices DROP CONSTRAINT %I', conname);
  END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS idx_invoices_estimate ON invoices (estimate_id);
