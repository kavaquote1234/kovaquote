-- Mid-job quote revisions, change diffs, e-signature settings, and immutable approval proof copies.
ALTER TABLE users ADD COLUMN IF NOT EXISTS esignature_default BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE estimates ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS esignature_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS pending_diff_json TEXT NOT NULL DEFAULT '';

ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS approval_type TEXT NOT NULL DEFAULT 'initial';
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS signature_typed TEXT NOT NULL DEFAULT '';
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS signature_drawn TEXT;
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS esignature_used BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS acknowledgment_text TEXT NOT NULL DEFAULT '';
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS signer_ip TEXT NOT NULL DEFAULT '';
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS signer_user_agent TEXT NOT NULL DEFAULT '';
ALTER TABLE estimate_approval_records ADD COLUMN IF NOT EXISTS diff_json TEXT NOT NULL DEFAULT '';
