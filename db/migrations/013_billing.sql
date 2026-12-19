-- Phase 4 Part 3: plans, trials and Stripe billing.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'team';
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS billing_status text NOT NULL DEFAULT 'trialing'
  CHECK (billing_status IN ('trialing', 'active', 'past_due', 'canceled'));
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz NOT NULL DEFAULT (now() + interval '14 days');
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS past_due_since timestamptz;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS stripe_customer_id text UNIQUE;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS stripe_subscription_id text UNIQUE;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS stripe_item_id text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS seats int NOT NULL DEFAULT 0;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS period_end timestamptz;

-- Stripe events already handled, so a retried webhook does nothing twice.
CREATE TABLE IF NOT EXISTS stripe_events (
  id text PRIMARY KEY,
  type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
