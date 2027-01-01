-- Who a sign-in belongs to: confirmed emails, each firm's Microsoft tenant, and people between firms.

-- When the person proved they can read this inbox (a reset link, an emailed invite) or a trusted single sign-on did.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_confirmed_at timestamptz;

-- True when the invite link went out by email. A link an admin copied by hand proves nothing about the inbox.
ALTER TABLE member_invites ADD COLUMN IF NOT EXISTS emailed boolean NOT NULL DEFAULT false;

-- The firm's Microsoft Entra tenant id. Microsoft sign-ins are matched by email only from this tenant.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS ms_tenant_id text;

-- Someone who was removed from their only firm can still sign in to accept a new invite.
ALTER TABLE mfa_challenges ALTER COLUMN org_id DROP NOT NULL;
