-- Phase 3, Part 5: the Word add-in. The task pane runs inside Word, where the
-- app's session cookie is not available, so it signs in through an Office
-- dialog and gets a bearer token. Only a hash of the token is stored.
-- Global table (no RLS): a token is looked up before the firm is known.

CREATE TABLE addin_tokens (
  token_hash   text PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  expires_at   timestamptz NOT NULL,
  last_used_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX addin_tokens_user ON addin_tokens (user_id);
