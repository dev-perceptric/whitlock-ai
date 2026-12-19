-- Vault folders, document types, typed review columns, and row marks (verified / flagged).
-- Every new tenant table gets the same Row-Level Security policy as 001.

CREATE TABLE folders (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id   uuid NOT NULL,
  name       text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
CREATE INDEX folders_vault_idx ON folders(org_id, vault_id);

ALTER TABLE documents ADD COLUMN folder_id uuid;
ALTER TABLE documents ADD COLUMN doc_type text NOT NULL DEFAULT '';
ALTER TABLE documents
  ADD CONSTRAINT documents_folder_fk FOREIGN KEY (org_id, folder_id)
  REFERENCES folders(org_id, id) ON DELETE SET NULL (folder_id);
CREATE INDEX documents_folder_idx ON documents(org_id, folder_id);

ALTER TABLE review_columns ADD COLUMN kind text NOT NULL DEFAULT 'text'
  CHECK (kind IN ('text', 'verbatim', 'date', 'money', 'yes_no', 'number', 'list'));

CREATE TABLE review_rows (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  table_id    uuid NOT NULL,
  document_id uuid NOT NULL,
  status      text NOT NULL CHECK (status IN ('verified', 'flagged')),
  updated_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (table_id, document_id),
  FOREIGN KEY (org_id, table_id) REFERENCES review_tables(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX review_rows_org_idx ON review_rows(org_id);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['folders', 'review_rows']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)
         WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)',
      t
    );
  END LOOP;
END $$;
