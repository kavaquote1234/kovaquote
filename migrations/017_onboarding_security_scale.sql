-- Post-signup guided setup wizard defaults + high-traffic/scale indexes (idempotent).

ALTER TABLE users ADD COLUMN IF NOT EXISTS business_email TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS service_trade TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_tax_bps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_expiry_days INTEGER NOT NULL DEFAULT 14;
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_terms TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_step INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;

-- Hot lookup & scale indexes
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS idx_estimates_owner_status ON estimates (owner_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_owner_status ON invoices (owner_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_clients_owner_updated ON clients (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_items_owner_id ON saved_items (owner_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_users_stripe_customer ON users (stripe_customer_id) WHERE stripe_customer_id <> '';
CREATE INDEX IF NOT EXISTS idx_users_stripe_sub ON users (stripe_subscription_id) WHERE stripe_subscription_id <> '';
