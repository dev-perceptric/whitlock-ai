-- Phase 4, Part 4: admin and data controls.

-- Audit events keep the person's name, so they still read well after the person is removed.
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS actor text NOT NULL DEFAULT '';
UPDATE audit_events e SET actor = coalesce(nullif(u.name, ''), u.email) FROM users u WHERE u.id = e.user_id AND e.actor = '';
CREATE INDEX IF NOT EXISTS audit_events_user_idx ON audit_events(org_id, user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_action_idx ON audit_events(org_id, action, created_at DESC);

-- Legal hold on a matter, and when retention cleared it.
ALTER TABLE matters ADD COLUMN IF NOT EXISTS hold boolean NOT NULL DEFAULT false;
ALTER TABLE matters ADD COLUMN IF NOT EXISTS hold_reason text NOT NULL DEFAULT '';
ALTER TABLE matters ADD COLUMN IF NOT EXISTS hold_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE matters ADD COLUMN IF NOT EXISTS hold_at timestamptz;
ALTER TABLE matters ADD COLUMN IF NOT EXISTS purged_at timestamptz;

-- Retention days after a matter closes (NULL keeps everything), and closing the firm.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS retention_days integer CHECK (retention_days IS NULL OR retention_days >= 1);
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS delete_after timestamptz;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS closed_by uuid REFERENCES users(id) ON DELETE SET NULL;

-- AI use per person per month.
CREATE TABLE IF NOT EXISTS ai_usage_users (
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month         date NOT NULL,
  input_tokens  bigint NOT NULL DEFAULT 0,
  output_tokens bigint NOT NULL DEFAULT 0,
  calls         integer NOT NULL DEFAULT 0,
  PRIMARY KEY (org_id, user_id, month)
);
ALTER TABLE ai_usage_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage_users FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON ai_usage_users;
CREATE POLICY tenant_isolation ON ai_usage_users
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Full exports of a firm's data.
CREATE TABLE IF NOT EXISTS data_exports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'ready', 'failed')),
  storage_key  text NOT NULL DEFAULT '',
  size_bytes   bigint NOT NULL DEFAULT 0,
  file_count   integer NOT NULL DEFAULT 0,
  error        text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz
);
CREATE INDEX IF NOT EXISTS data_exports_org_idx ON data_exports(org_id, created_at DESC);
ALTER TABLE data_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_exports FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON data_exports;
CREATE POLICY tenant_isolation ON data_exports
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);

-- Legal hold: refuse to delete anything filed under a held matter.
-- Closing the whole firm sets app.purge = 'on' to get past this.
CREATE OR REPLACE FUNCTION matter_on_hold(m uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT coalesce((SELECT hold FROM matters WHERE id = m), false) $$;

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
  ELSIF TG_TABLE_NAME = 'document_versions' THEN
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
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['vaults', 'chats', 'spaces', 'workflow_runs', 'documents', 'review_tables', 'document_versions', 'space_uploads']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS legal_hold ON %I', t);
    EXECUTE format('CREATE TRIGGER legal_hold BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION refuse_held_delete()', t);
  END LOOP;
END $$;

-- Moving something out of a held matter would get around the hold, so refuse that too.
CREATE OR REPLACE FUNCTION refuse_held_unfile() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.purge', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF OLD.matter_id IS NOT NULL AND NEW.matter_id IS DISTINCT FROM OLD.matter_id AND matter_on_hold(OLD.matter_id) THEN
    RAISE EXCEPTION 'This matter is on legal hold. Nothing can be moved out of it until an admin lifts the hold.'
      USING ERRCODE = 'WL001';
  END IF;
  RETURN NEW;
END $$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['vaults', 'chats', 'spaces']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS legal_hold_unfile ON %I', t);
    EXECUTE format('CREATE TRIGGER legal_hold_unfile BEFORE UPDATE OF matter_id ON %I FOR EACH ROW EXECUTE FUNCTION refuse_held_unfile()', t);
  END LOOP;
END $$;
