-- What a shared thread said when it was shared, so later messages stay private until it is shared again.
ALTER TABLE space_items ADD COLUMN IF NOT EXISTS thread jsonb;
-- Why the last check of a regulation watch failed, or null.
ALTER TABLE reg_watches ADD COLUMN IF NOT EXISTS last_error text;
-- Why the last read of this person's inbox failed, or null. last_error is about file sync.
ALTER TABLE connections ADD COLUMN IF NOT EXISTS mail_error text;
-- The account a file was imported with, so connecting that account again picks up syncing.
-- An email address for Google, Microsoft, iManage and NetDocuments; the Whitlock user's id for apps.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_account text;

-- Files a workspace link has already brought into its Vault. One that is deleted there stays deleted.
CREATE TABLE IF NOT EXISTS dms_seen (
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  link_id    uuid NOT NULL,
  vault_id   uuid NOT NULL,
  source_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (link_id, vault_id, source_key),
  FOREIGN KEY (org_id, link_id) REFERENCES dms_links(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
ALTER TABLE dms_seen ENABLE ROW LEVEL SECURITY;
ALTER TABLE dms_seen FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON dms_seen;
CREATE POLICY tenant_isolation ON dms_seen
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Row-Level Security applies to this user too, so fill the new columns one firm at a time.
DO $$
DECLARE o record;
BEGIN
  FOR o IN SELECT id FROM organizations
  LOOP
    PERFORM set_config('app.org_id', o.id::text, true);
    -- Threads already shared keep the messages they have now.
    UPDATE space_items i SET thread = COALESCE(
        (SELECT jsonb_agg(jsonb_build_object('role', m.role, 'content', COALESCE(m.edited, m.content)) ORDER BY m.created_at)
           FROM messages m WHERE m.chat_id = i.chat_id), '[]'::jsonb)
     WHERE i.kind = 'chat' AND i.thread IS NULL;
    UPDATE documents d SET source_account = c.account_email
      FROM connections c WHERE c.id = d.source_connection_id AND d.source_account IS NULL;
    UPDATE documents d SET source_account = c.user_id::text
      FROM nango_connections c WHERE c.id = d.source_nango_id AND d.source_account IS NULL;
    -- iManage ids end in the version ("ACTIVE!1001.3"); the key leaves it out.
    INSERT INTO dms_seen (org_id, link_id, vault_id, source_key)
      SELECT l.org_id, l.id, l.vault_id,
             CASE WHEN l.provider = 'imanage' THEN regexp_replace(d.source_id, '\.[^.!]*$', '') ELSE d.source_id END
        FROM dms_links l JOIN documents d ON d.vault_id = l.vault_id AND d.source_provider = l.provider
       WHERE d.source_id IS NOT NULL
      ON CONFLICT DO NOTHING;
  END LOOP;
  PERFORM set_config('app.org_id', '', true);
END $$;
