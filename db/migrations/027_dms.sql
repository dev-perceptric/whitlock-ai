-- Phase 6 Part 5: iManage and NetDocuments.

-- Two more document systems a person can connect.
ALTER TABLE connections DROP CONSTRAINT IF EXISTS connections_provider_check;
ALTER TABLE connections ADD CONSTRAINT connections_provider_check
  CHECK (provider IN ('google', 'microsoft', 'imanage', 'netdocuments'));
-- Where the account lives: the iManage customer id and libraries, or the NetDocuments repository.
ALTER TABLE connections ADD COLUMN IF NOT EXISTS config jsonb NOT NULL DEFAULT '{}'::jsonb;

-- The document number and version people know a file by, e.g. "iManage 1234.3".
ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_label text;

-- A matter's workspace in iManage or NetDocuments. New files there come into the Vault,
-- which sits under the matter, so the matter's ethical walls apply to them.
CREATE TABLE IF NOT EXISTS dms_links (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id       uuid NOT NULL,
  vault_id        uuid NOT NULL,
  connection_id   uuid,
  provider        text NOT NULL CHECK (provider IN ('imanage', 'netdocuments')),
  workspace_id    text NOT NULL,
  workspace_name  text NOT NULL DEFAULT '',
  save_folder_id  text NOT NULL DEFAULT '',
  url             text NOT NULL DEFAULT '',
  last_checked_at timestamptz,
  last_error      text,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (org_id, matter_id, provider, workspace_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, connection_id) REFERENCES connections(org_id, id) ON DELETE SET NULL (connection_id)
);
CREATE INDEX IF NOT EXISTS dms_links_matter_idx ON dms_links(org_id, matter_id);

ALTER TABLE dms_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE dms_links FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON dms_links;
CREATE POLICY tenant_isolation ON dms_links
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
