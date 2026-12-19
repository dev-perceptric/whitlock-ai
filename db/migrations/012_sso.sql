-- Phase 4 Part 2: single sign-on, domain claims, SAML, SCIM.

-- A sign-in account at Google, Microsoft or a firm's SAML provider, linked to a Whitlock user.
CREATE TABLE IF NOT EXISTS user_identities (
  provider text NOT NULL,
  subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, subject)
);
CREATE INDEX IF NOT EXISTS user_identities_user ON user_identities (user_id);

-- Email domains a firm has proved it owns with a DNS TXT record.
CREATE TABLE IF NOT EXISTS org_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  domain text NOT NULL,
  token text NOT NULL,
  verified_at timestamptz,
  auto_join boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, domain)
);
-- Only one firm can hold a verified domain.
CREATE UNIQUE INDEX IF NOT EXISTS org_domains_verified ON org_domains (domain) WHERE verified_at IS NOT NULL;

-- One SAML identity provider per firm.
CREATE TABLE IF NOT EXISTS saml_configs (
  org_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  idp_entity_id text NOT NULL DEFAULT '',
  sso_url text NOT NULL,
  certificate text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- SAML assertion ids already used, so a captured response cannot be sent again.
CREATE TABLE IF NOT EXISTS saml_replays (
  id text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS require_sso boolean NOT NULL DEFAULT false;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS break_glass_user uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS scim_token_hash text UNIQUE;

-- How a session started, so password sessions can be refused once a firm requires SSO.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS sso boolean NOT NULL DEFAULT false;
ALTER TABLE addin_tokens ADD COLUMN IF NOT EXISTS sso boolean NOT NULL DEFAULT false;
