-- Phase 5 Part 1: playbooks. A playbook is a firm's standard position on each clause of one contract type.

CREATE TABLE IF NOT EXISTS playbooks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name          text NOT NULL,
  contract_type text NOT NULL DEFAULT '',
  description   text NOT NULL DEFAULT '',
  -- People besides admins and the author who may change this playbook.
  editors       uuid[] NOT NULL DEFAULT '{}',
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id)
);
CREATE INDEX IF NOT EXISTS playbooks_org_idx ON playbooks(org_id, lower(name));

CREATE TABLE IF NOT EXISTS playbook_rules (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  playbook_id uuid NOT NULL,
  position    integer NOT NULL DEFAULT 0,
  clause      text NOT NULL,
  preferred   text NOT NULL DEFAULT '',
  fallback    text NOT NULL DEFAULT '',
  never       text NOT NULL DEFAULT '',
  sample      text NOT NULL DEFAULT '',
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, playbook_id) REFERENCES playbooks(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS playbook_rules_playbook_idx ON playbook_rules(playbook_id, position);

-- One check of one document against one playbook. Results hold quotes from the document, so they are client data.
CREATE TABLE IF NOT EXISTS playbook_reviews (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  playbook_id  uuid,
  playbook     text NOT NULL,
  document_id  uuid NOT NULL,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  results      jsonb NOT NULL DEFAULT '[]',
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, playbook_id) REFERENCES playbooks(org_id, id) ON DELETE SET NULL (playbook_id),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS playbook_reviews_doc_idx ON playbook_reviews(document_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['playbooks', 'playbook_rules', 'playbook_reviews']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid) '
      'WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;

-- Review table columns can check a playbook rule.
ALTER TABLE review_columns DROP CONSTRAINT IF EXISTS review_columns_kind_check;
ALTER TABLE review_columns ADD CONSTRAINT review_columns_kind_check
  CHECK (kind IN ('text', 'verbatim', 'date', 'money', 'yes_no', 'number', 'list', 'playbook'));

-- Legal hold covers playbook reviews, found through their document's Vault.
CREATE OR REPLACE FUNCTION refuse_held_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  m uuid;
BEGIN
  IF current_setting('app.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  IF TG_TABLE_NAME IN ('vaults', 'chats', 'spaces', 'workflow_runs') THEN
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

DROP TRIGGER IF EXISTS legal_hold ON playbook_reviews;
CREATE TRIGGER legal_hold BEFORE DELETE ON playbook_reviews FOR EACH ROW EXECUTE FUNCTION refuse_held_delete();
