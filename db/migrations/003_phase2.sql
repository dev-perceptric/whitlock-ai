-- Phase 2: agent steps, sharing, Library, workflow gallery, outside sources, file versions.
-- Every new tenant table gets the same Row-Level Security policy as 001.

-- Agent chat: the steps an answer took, and which sources a thread may use.
ALTER TABLE messages ADD COLUMN steps jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE messages ADD COLUMN mode text NOT NULL DEFAULT 'ask' CHECK (mode IN ('ask', 'draft'));
ALTER TABLE chats ADD COLUMN sources jsonb NOT NULL DEFAULT '{"vault": true, "web": false, "edgar": false}'::jsonb;
ALTER TABLE chats ADD COLUMN shared boolean NOT NULL DEFAULT false;
-- Firm settings: an admin can turn off outside sources for the whole firm.
ALTER TABLE organizations ADD COLUMN settings jsonb NOT NULL DEFAULT '{"web": true, "edgar": true}'::jsonb;

-- Sharing: existing Vaults stay visible to the whole firm; new ones start private.
ALTER TABLE vaults ADD COLUMN visibility text NOT NULL DEFAULT 'firm' CHECK (visibility IN ('firm', 'private'));
ALTER TABLE vaults ALTER COLUMN visibility SET DEFAULT 'private';

CREATE TABLE vault_members (
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id   uuid NOT NULL,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('view', 'edit')),
  added_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (vault_id, user_id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
CREATE INDEX vault_members_user_idx ON vault_members(org_id, user_id);

-- Library.
CREATE TABLE saved_prompts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title      text NOT NULL,
  prompt     text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id)
);
CREATE INDEX saved_prompts_org_idx ON saved_prompts(org_id);

CREATE TABLE column_sets (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  columns     jsonb NOT NULL,
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id)
);
CREATE INDEX column_sets_org_idx ON column_sets(org_id);

-- Workflow gallery.
ALTER TABLE workflows ADD COLUMN practice_area text NOT NULL DEFAULT 'General';
ALTER TABLE workflows ADD COLUMN inputs jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE workflow_runs ADD COLUMN inputs jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE workflow_runs ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

-- File versions.
ALTER TABLE documents ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE review_cells ADD COLUMN stale boolean NOT NULL DEFAULT false;

CREATE TABLE document_versions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id uuid NOT NULL,
  version     integer NOT NULL,
  filename    text NOT NULL,
  mime_type   text NOT NULL,
  size_bytes  integer NOT NULL,
  storage_key text NOT NULL,
  page_count  integer NOT NULL DEFAULT 0,
  pages       jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL,
  UNIQUE (document_id, version),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX document_versions_org_idx ON document_versions(org_id);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['vault_members', 'saved_prompts', 'column_sets', 'document_versions']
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
