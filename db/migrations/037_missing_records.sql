-- Missing records: clues read from an injury case's files, and what people decided about each gap.

-- What one page points to: whose record it is, a date billed, a referral, a test, a page number.
-- The gaps themselves are worked out each time, so a new file closes the ones it fills.
CREATE TABLE IF NOT EXISTS record_clues (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id     uuid NOT NULL,
  document_id  uuid NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('chart', 'service', 'care', 'referral', 'test', 'result', 'prescription', 'fill', 'page')),
  provider     text NOT NULL DEFAULT '',
  people       text NOT NULL DEFAULT '',
  specialty    text NOT NULL DEFAULT '',
  what         text NOT NULL DEFAULT '',
  happened_on  date,
  ended_on     date,
  page         int NOT NULL,
  quote        text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS record_clues_vault_idx ON record_clues(org_id, vault_id);
CREATE INDEX IF NOT EXISTS record_clues_document_idx ON record_clues(document_id);

-- A person's answer to a gap: a file covers it, or it is not needed. "label" keeps the words they saw.
-- If the file is deleted, the answer goes with it and the gap shows again.
CREATE TABLE IF NOT EXISTS record_answers (
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id    uuid NOT NULL,
  key          text NOT NULL,
  label        text NOT NULL,
  status       text NOT NULL CHECK (status IN ('not_needed', 'covered')),
  reason       text NOT NULL DEFAULT '',
  document_id  uuid,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (matter_id, key),
  CHECK ((status = 'covered') = (document_id IS NOT NULL)),
  FOREIGN KEY (org_id, matter_id) REFERENCES injury_cases(org_id, matter_id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS record_answers_document_idx ON record_answers(document_id);

-- Which reader read the file. Medical files read before the reader looked for clues are read again.
ALTER TABLE fact_files ADD COLUMN IF NOT EXISTS reader int NOT NULL DEFAULT 1;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['record_clues', 'record_answers'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;
