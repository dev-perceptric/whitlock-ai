-- Phase 3, Part 4: connectors. A connection is one person's sign-in to Google
-- Drive or Microsoft 365. Its tokens are encrypted with CONNECTOR_KEY, which is
-- kept outside the database, so a database copy alone cannot read them.

CREATE TABLE connections (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider      text NOT NULL CHECK (provider IN ('google', 'microsoft')),
  account_email text NOT NULL DEFAULT '',
  account_name  text NOT NULL DEFAULT '',
  tokens        text NOT NULL,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error')),
  last_error    text,
  last_sync_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (org_id, user_id, provider)
);

ALTER TABLE connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE connections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON connections
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Where an imported file came from, so sync can check it for changes.
ALTER TABLE documents ADD COLUMN source_provider text;
ALTER TABLE documents ADD COLUMN source_id text;
ALTER TABLE documents ADD COLUMN source_version text;
ALTER TABLE documents ADD COLUMN source_url text;
ALTER TABLE documents ADD COLUMN source_synced_at timestamptz;
ALTER TABLE documents ADD COLUMN source_connection_id uuid;
ALTER TABLE documents ADD CONSTRAINT documents_source_fk FOREIGN KEY (org_id, source_connection_id)
  REFERENCES connections(org_id, id) ON DELETE SET NULL (source_connection_id);
CREATE INDEX documents_source_idx ON documents(org_id, source_connection_id) WHERE source_connection_id IS NOT NULL;
