-- Phase 6 Part 7: litigation facts (people, organizations and dated events from a Vault) and docket sync.

-- 7.1 One read of a Vault's files for facts.
CREATE TABLE IF NOT EXISTS fact_runs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id     uuid NOT NULL,
  status       text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'done', 'failed')),
  files_total  int NOT NULL DEFAULT 0,
  files_done   int NOT NULL DEFAULT 0,
  error        text,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  started_at   timestamptz,
  finished_at  timestamptz,
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS fact_runs_vault_idx ON fact_runs(org_id, vault_id, created_at DESC);
-- Only one read runs per Vault at a time.
CREATE UNIQUE INDEX IF NOT EXISTS fact_runs_one_running ON fact_runs(vault_id) WHERE status = 'running';

-- Which version of each file has been read, so a new read only reads new and changed files.
CREATE TABLE IF NOT EXISTS fact_files (
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id  uuid NOT NULL,
  version      int NOT NULL,
  read_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);

-- People and organizations. The same person under different names is one row with aliases.
CREATE TABLE IF NOT EXISTS fact_entities (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id     uuid NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('person', 'organization')),
  name         text NOT NULL,
  aliases      text[] NOT NULL DEFAULT '{}',
  role         text NOT NULL DEFAULT '',
  document_id  uuid,
  page         int,
  quote        text NOT NULL DEFAULT '',
  edited_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE SET NULL (document_id)
);
CREATE INDEX IF NOT EXISTS fact_entities_vault_idx ON fact_entities(org_id, vault_id);

-- Dated events, each with the quote and file it comes from.
CREATE TABLE IF NOT EXISTS facts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id     uuid NOT NULL,
  happened_on  date,
  date_text    text NOT NULL DEFAULT '',
  description  text NOT NULL,
  entity_ids   uuid[] NOT NULL DEFAULT '{}',
  issue        text NOT NULL DEFAULT '',
  document_id  uuid,
  page         int,
  quote        text NOT NULL DEFAULT '',
  source       text NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'person')),
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  edited_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS facts_vault_idx ON facts(org_id, vault_id, happened_on);
CREATE INDEX IF NOT EXISTS facts_doc_idx ON facts(org_id, document_id);

-- 7.4 A matter linked to a federal case on CourtListener (RECAP).
CREATE TABLE IF NOT EXISTS docket_links (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id        uuid NOT NULL,
  vault_id         uuid NOT NULL,
  cl_docket_id     bigint NOT NULL,
  court            text NOT NULL DEFAULT '',
  docket_number    text NOT NULL DEFAULT '',
  case_name        text NOT NULL DEFAULT '',
  url              text NOT NULL DEFAULT '',
  last_checked_at  timestamptz,
  last_error       text,
  created_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (org_id, matter_id, cl_docket_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS docket_entries (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  link_id       uuid NOT NULL,
  entry_key     text NOT NULL,
  entry_number  int,
  filed_on      date,
  description   text NOT NULL DEFAULT '',
  document_id   uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (link_id, entry_key),
  FOREIGN KEY (org_id, link_id) REFERENCES docket_links(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE SET NULL (document_id)
);
CREATE INDEX IF NOT EXISTS docket_entries_link_idx ON docket_entries(org_id, link_id, filed_on DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fact_runs', 'fact_files', 'fact_entities', 'facts', 'docket_links', 'docket_entries'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;
