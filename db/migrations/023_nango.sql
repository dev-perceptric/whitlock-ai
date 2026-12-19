-- Apps connected through Nango (Box, Dropbox, OneDrive personal, Notion, Confluence, Slack).
-- Nango keeps the tokens; Whitlock keeps only Nango's connection id.

-- The apps a firm allows. Empty means none.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS nango_apps text[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS nango_connections (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  app           text NOT NULL,
  nango_id      text NOT NULL,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error')),
  last_error    text,
  last_sync_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (org_id, user_id, app)
);
CREATE INDEX IF NOT EXISTS nango_connections_nango_idx ON nango_connections(nango_id);

-- Files imported from a Nango app point at the connection, so sync can check them for new versions.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_nango_id uuid;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'documents_source_nango_fk') THEN
    ALTER TABLE documents ADD CONSTRAINT documents_source_nango_fk FOREIGN KEY (org_id, source_nango_id)
      REFERENCES nango_connections(org_id, id) ON DELETE SET NULL (source_nango_id);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS documents_source_nango_idx ON documents(org_id, source_nango_id) WHERE source_nango_id IS NOT NULL;

ALTER TABLE nango_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE nango_connections FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON nango_connections;
CREATE POLICY tenant_isolation ON nango_connections
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
