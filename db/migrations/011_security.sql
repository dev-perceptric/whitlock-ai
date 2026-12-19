-- Phase 4, Part 1: account security.
-- Global tables (no RLS) are looked up before the firm is known:
-- login_attempts, password_resets, member_invites, mfa_challenges.

-- Failed sign-ins, counted per email and per IP address.
CREATE TABLE login_attempts (
  key        text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_key ON login_attempts (key, created_at);

-- "Forgot password" links. One use, short life. Only the hash is stored.
CREATE TABLE password_resets (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Email invites to join a firm. The person sets their own password.
CREATE TABLE member_invites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash  text NOT NULL UNIQUE,
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email       text NOT NULL,
  name        text NOT NULL DEFAULT '',
  role        text NOT NULL CHECK (role IN ('admin', 'member')),
  invited_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, email)
);

-- Two-step sign-in. The secret is sealed with CONNECTOR_KEY; backup codes are hashed.
ALTER TABLE users
  ADD COLUMN totp_secret     text,
  ADD COLUMN totp_enabled_at timestamptz,
  ADD COLUMN totp_last_step  bigint,
  ADD COLUMN backup_codes    text[] NOT NULL DEFAULT '{}';

-- A password that was right, waiting for the 6-digit code.
CREATE TABLE mfa_challenges (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attempts   integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);

-- Firm rules for sign-in.
ALTER TABLE organizations
  ADD COLUMN require_mfa   boolean NOT NULL DEFAULT false,
  ADD COLUMN session_hours integer NOT NULL DEFAULT 720 CHECK (session_hours BETWEEN 8 AND 720),
  ADD COLUMN idle_minutes  integer CHECK (idle_minutes IS NULL OR idle_minutes BETWEEN 15 AND 10080);

-- Where each sign-in is, for the sessions page.
ALTER TABLE sessions
  ADD COLUMN user_agent   text NOT NULL DEFAULT '',
  ADD COLUMN ip           text NOT NULL DEFAULT '',
  ADD COLUMN last_seen_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN mfa_ok       boolean NOT NULL DEFAULT false;

ALTER TABLE addin_tokens
  ADD COLUMN user_agent text NOT NULL DEFAULT '',
  ADD COLUMN mfa_ok     boolean NOT NULL DEFAULT false;
