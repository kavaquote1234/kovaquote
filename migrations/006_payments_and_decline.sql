ALTER TABLE users ADD COLUMN IF NOT EXISTS pay_venmo TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pay_cashapp TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pay_paypal TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pay_zelle TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pay_links TEXT NOT NULL DEFAULT '[]';

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_methods_json TEXT NOT NULL DEFAULT '{}';

ALTER TABLE estimates ADD COLUMN IF NOT EXISTS decline_note TEXT NOT NULL DEFAULT '';
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS declined_at TIMESTAMPTZ;

DO $$
DECLARE
  constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'estimates'::regclass
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE estimates DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;

ALTER TABLE estimates ADD CONSTRAINT estimates_status_check
  CHECK (status IN ('draft', 'sent', 'changes_requested', 'accepted', 'declined', 'invoiced'));
