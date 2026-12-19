-- Phase 3, Part 1: matters and ethical walls.

CREATE TABLE matters (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  number     text NOT NULL DEFAULT '',
  name       text NOT NULL,
  client     text NOT NULL DEFAULT '',
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  opened_at  timestamptz NOT NULL DEFAULT now(),
  closed_at  timestamptz,
  UNIQUE (org_id, id)
);
CREATE INDEX matters_org_idx ON matters(org_id, status);

-- The matter team. Leads can add and remove people and close the matter.
CREATE TABLE matter_members (
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id  uuid NOT NULL,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'member' CHECK (role IN ('lead', 'member')),
  added_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (matter_id, user_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE
);
CREATE INDEX matter_members_user_idx ON matter_members(org_id, user_id);

-- Ethical walls: these people may not see anything filed under the matter,
-- whatever their role in the firm (admins included).
CREATE TABLE walls (
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id  uuid NOT NULL,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason     text NOT NULL DEFAULT '',
  added_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (matter_id, user_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE
);
CREATE INDEX walls_user_idx ON walls(org_id, user_id);

-- Work filed under a matter. Review tables follow their Vault.
ALTER TABLE vaults ADD COLUMN matter_id uuid;
ALTER TABLE vaults ADD CONSTRAINT vaults_matter_fk FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE SET NULL (matter_id);
CREATE INDEX vaults_matter_idx ON vaults(org_id, matter_id);
ALTER TABLE chats ADD COLUMN matter_id uuid;
ALTER TABLE chats ADD CONSTRAINT chats_matter_fk FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE SET NULL (matter_id);
ALTER TABLE workflow_runs ADD COLUMN matter_id uuid;
ALTER TABLE workflow_runs ADD CONSTRAINT runs_matter_fk FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE SET NULL (matter_id);

-- A Vault can be shared with its matter's team.
ALTER TABLE vaults DROP CONSTRAINT IF EXISTS vaults_visibility_check;
ALTER TABLE vaults ADD CONSTRAINT vaults_visibility_check CHECK (visibility IN ('firm', 'private', 'matter'));

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['matters', 'matter_members', 'walls']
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
