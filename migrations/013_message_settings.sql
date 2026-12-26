-- Per-user customer message customization settings, business phone, and invoice send channel tracking.
ALTER TABLE users ADD COLUMN IF NOT EXISTS business_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS message_settings TEXT NOT NULL DEFAULT '{}';

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sent_via TEXT NOT NULL DEFAULT '';
