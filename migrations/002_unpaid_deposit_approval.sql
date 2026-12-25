ALTER TABLE estimates ADD COLUMN IF NOT EXISTS deposit_cents INTEGER;
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS changed_after_approval BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS deposit_cents INTEGER;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS estimate_approval_records (
  id SERIAL PRIMARY KEY,
  estimate_id INTEGER NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  approver_name TEXT NOT NULL,
  approved_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  snapshot_json TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_records_estimate ON estimate_approval_records(estimate_id, approved_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_records_owner ON estimate_approval_records(owner_id, estimate_id);
CREATE INDEX IF NOT EXISTS idx_invoices_unpaid_owner ON invoices(owner_id, status, sent_at, created_at);
