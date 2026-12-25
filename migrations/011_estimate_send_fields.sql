-- Job site, customer email, and how an estimate was sent.
-- customer_contact already stores the customer phone number.
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS job_site TEXT NOT NULL DEFAULT '';
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS customer_email TEXT NOT NULL DEFAULT '';
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS sent_via TEXT NOT NULL DEFAULT '';

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS job_site TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS customer_email TEXT NOT NULL DEFAULT '';
