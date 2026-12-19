-- Phase 6 Part 8: clause library, closing checklists and drafted document sets.

-- 8.1 Clauses the firm saves to reuse.
CREATE TABLE IF NOT EXISTS clauses (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name                text NOT NULL,
  kind                text NOT NULL DEFAULT '',
  notes               text NOT NULL DEFAULT '',
  body                text NOT NULL,
  source_document_id  uuid,
  created_by          uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  search              tsvector GENERATED ALWAYS AS (to_tsvector('english', name || ' ' || kind || ' ' || notes || ' ' || body)) STORED,
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, source_document_id) REFERENCES documents(org_id, id) ON DELETE SET NULL (source_document_id)
);
CREATE INDEX IF NOT EXISTS clauses_search_idx ON clauses USING gin(search);

-- 8.2 Closing checklists built from a purchase agreement.
CREATE TABLE IF NOT EXISTS checklists (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id  uuid NOT NULL,
  title        text NOT NULL,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS checklists_doc_idx ON checklists(org_id, document_id);

CREATE TABLE IF NOT EXISTS checklist_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  checklist_id  uuid NOT NULL,
  seq           int NOT NULL DEFAULT 0,
  item          text NOT NULL,
  kind          text NOT NULL DEFAULT 'condition' CHECK (kind IN ('document', 'signature', 'consent', 'filing', 'condition', 'payment')),
  party         text NOT NULL DEFAULT '',
  section       text NOT NULL DEFAULT '',
  quote         text NOT NULL DEFAULT '',
  page          int,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'requested', 'received', 'done', 'waived')),
  notes         text NOT NULL DEFAULT '',
  edited_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, checklist_id) REFERENCES checklists(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS checklist_items_list_idx ON checklist_items(org_id, checklist_id, seq);

-- 8.3 A set of drafts made together from a term sheet.
CREATE TABLE IF NOT EXISTS document_sets (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id          uuid NOT NULL,
  term_sheet_id     uuid,
  status            text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'done', 'failed')),
  deal              jsonb NOT NULL DEFAULT '{}',
  drafts            jsonb NOT NULL DEFAULT '[]',
  problems          jsonb NOT NULL DEFAULT '[]',
  error             text,
  created_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  started_at        timestamptz,
  finished_at       timestamptz,
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, term_sheet_id) REFERENCES documents(org_id, id) ON DELETE SET NULL (term_sheet_id)
);
CREATE INDEX IF NOT EXISTS document_sets_vault_idx ON document_sets(org_id, vault_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['clauses', 'checklists', 'checklist_items', 'document_sets'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;
