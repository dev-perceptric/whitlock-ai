-- When a Stripe message was handled. Empty while it is being handled, so one cut off half way is taken up again.
ALTER TABLE stripe_events ADD COLUMN IF NOT EXISTS done_at timestamptz;
UPDATE stripe_events SET done_at = created_at WHERE done_at IS NULL;

-- Tokens used on the firm's own AI key. They are part of the totals, and do not count against Whitlock's allowance.
ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS own_key_tokens bigint NOT NULL DEFAULT 0;

-- The firm was closed (or a close was undone) and Stripe has not been told yet.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS renewal_pending boolean NOT NULL DEFAULT false;
