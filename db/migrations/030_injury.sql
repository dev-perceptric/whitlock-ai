-- Personal injury matters: case details, medical facts, demand letters and limitations alerts.

-- A matter with a row here is an injury matter.
CREATE TABLE IF NOT EXISTS injury_cases (
  matter_id     uuid PRIMARY KEY,
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id      uuid, -- the records Vault; cleared if that Vault is deleted
  stage         text NOT NULL DEFAULT 'intake' CHECK (stage IN ('intake', 'records', 'drafting', 'sent', 'settled')),
  incident      text NOT NULL DEFAULT '',
  incident_date date,
  state         text NOT NULL DEFAULT '',
  insurer       text NOT NULL DEFAULT '',
  claim_number  text NOT NULL DEFAULT '',
  policy_limit  numeric(14, 2),
  sol_date      date,
  sol_done_at   timestamptz,
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, matter_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE SET NULL (vault_id)
);
CREATE INDEX IF NOT EXISTS injury_cases_vault_idx ON injury_cases(vault_id);
CREATE INDEX IF NOT EXISTS injury_cases_sol_idx ON injury_cases(org_id, sol_date);

-- Medical facts sit in the facts table. "counted" = false leaves a bill out of the specials total;
-- "duplicate_ok" = true means a person looked at a possible duplicate and kept it.
ALTER TABLE facts ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'event' CHECK (kind IN ('event', 'visit', 'injury', 'bill'));
ALTER TABLE facts ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT '';
ALTER TABLE facts ADD COLUMN IF NOT EXISTS amount numeric(14, 2);
ALTER TABLE facts ADD COLUMN IF NOT EXISTS counted boolean NOT NULL DEFAULT true;
ALTER TABLE facts ADD COLUMN IF NOT EXISTS duplicate_ok boolean NOT NULL DEFAULT false;
ALTER TABLE facts ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;
ALTER TABLE facts ADD COLUMN IF NOT EXISTS review_note text NOT NULL DEFAULT '';
-- "read_as" is what the reader first found, so a later read can match a fact that a person has edited.
-- "read_version" is the version of the file that holds the quote.
ALTER TABLE facts ADD COLUMN IF NOT EXISTS read_as text;
ALTER TABLE facts ADD COLUMN IF NOT EXISTS read_version int;

CREATE TABLE IF NOT EXISTS demands (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id  uuid NOT NULL UNIQUE,
  amount     numeric(14, 2),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, matter_id) REFERENCES injury_cases(org_id, matter_id) ON DELETE CASCADE
);

-- "sources" holds copies of what the text cites, so a citation outlives a new read of the file.
-- "previous" holds { body, sources, status } from before the last change, for Undo.
CREATE TABLE IF NOT EXISTS demand_sections (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  demand_id  uuid NOT NULL,
  key        text NOT NULL,
  title      text NOT NULL,
  position   int NOT NULL,
  body       text NOT NULL DEFAULT '',
  sources    jsonb NOT NULL DEFAULT '[]',
  previous   jsonb,
  status     text NOT NULL DEFAULT 'empty' CHECK (status IN ('empty', 'draft', 'approved')),
  revision   int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (demand_id, key),
  FOREIGN KEY (org_id, demand_id) REFERENCES demands(org_id, id) ON DELETE CASCADE
);

-- One row per limitations alert sent, so each goes out once.
CREATE TABLE IF NOT EXISTS matter_deadline_alerts (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id   uuid NOT NULL,
  days_before int NOT NULL,
  due_on      date NOT NULL,
  sent_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (matter_id, days_before, due_on),
  FOREIGN KEY (org_id, matter_id) REFERENCES injury_cases(org_id, matter_id) ON DELETE CASCADE
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['injury_cases', 'demands', 'demand_sections', 'matter_deadline_alerts'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;

-- Legal hold covers the case and its demand letter too. Same function as 015, with two more tables.
CREATE OR REPLACE FUNCTION refuse_held_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  m uuid;
BEGIN
  IF current_setting('app.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  IF TG_TABLE_NAME IN ('vaults', 'chats', 'spaces', 'workflow_runs', 'injury_cases', 'demands') THEN
    m := OLD.matter_id;
  ELSIF TG_TABLE_NAME IN ('documents', 'review_tables') THEN
    SELECT matter_id INTO m FROM vaults WHERE id = OLD.vault_id;
  ELSIF TG_TABLE_NAME IN ('document_versions', 'playbook_reviews') THEN
    SELECT v.matter_id INTO m FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE d.id = OLD.document_id;
  ELSIF TG_TABLE_NAME = 'space_uploads' THEN
    SELECT matter_id INTO m FROM spaces WHERE id = OLD.space_id;
  END IF;
  IF m IS NOT NULL AND matter_on_hold(m) THEN
    RAISE EXCEPTION 'This matter is on legal hold. Nothing filed under it can be deleted until an admin lifts the hold.'
      USING ERRCODE = 'WL001';
  END IF;
  RETURN OLD;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['injury_cases', 'demands'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS legal_hold ON %I', t);
    EXECUTE format('CREATE TRIGGER legal_hold BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION refuse_held_delete()', t);
  END LOOP;
END $$;
