-- Structured customizable payment methods (links, QR codes, text instructions) per business.
ALTER TABLE users ADD COLUMN IF NOT EXISTS payment_methods TEXT NOT NULL DEFAULT '[]';
