-- Phase 6 Part 1: firm profile, the side per matter, personal memory, learning from review choices and standard forms.

-- How the firm works, added to every AI prompt in a short block.
CREATE TABLE IF NOT EXISTS firm_profiles (
  org_id         uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  practice_areas text NOT NULL DEFAULT '',
  jurisdictions  text NOT NULL DEFAULT '',
  usual_side     text NOT NULL DEFAULT '',
  industries     text NOT NULL DEFAULT '',
  house_style    text NOT NULL DEFAULT '',
  -- Firm switch for personal memory.
  memory_on      boolean NOT NULL DEFAULT true,
  updated_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- The party the firm acts for in this matter. Overrides the firm's usual side.
ALTER TABLE matters ADD COLUMN IF NOT EXISTS client_side text NOT NULL DEFAULT '';

-- Short notes about one lawyer's preferences. Only that person sees or uses them.
CREATE TABLE IF NOT EXISTS memories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       text NOT NULL,
  source     text NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'ai')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id)
);
CREATE INDEX IF NOT EXISTS memories_user_idx ON memories(org_id, user_id, created_at);

-- Personal switch for memory, per person per firm.
CREATE TABLE IF NOT EXISTS memory_settings (
  org_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  on_     boolean NOT NULL DEFAULT true,
  PRIMARY KEY (org_id, user_id)
);

-- Each time a lawyer accepts or skips a suggested playbook edit.
CREATE TABLE IF NOT EXISTS playbook_choices (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  playbook_id uuid NOT NULL,
  rule_id     uuid NOT NULL,
  document_id uuid,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  accepted    boolean NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, playbook_id) REFERENCES playbooks(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, rule_id) REFERENCES playbook_rules(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE SET NULL (document_id)
);
CREATE INDEX IF NOT EXISTS playbook_choices_rule_idx ON playbook_choices(org_id, rule_id);

-- The firm's own forms (its NDA, MSA, engagement letter), one per contract type.
CREATE TABLE IF NOT EXISTS standard_forms (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id   uuid NOT NULL,
  contract_type text NOT NULL,
  notes         text NOT NULL DEFAULT '',
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS standard_forms_type_idx ON standard_forms(org_id, lower(contract_type));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['firm_profiles', 'memories', 'memory_settings', 'playbook_choices', 'standard_forms']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid) '
      'WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;
