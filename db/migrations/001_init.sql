-- Whitlock AI: initial schema.
--
-- Two kinds of tables:
--   1. Global tables (users, organizations, memberships, sessions). No org_id
--      filter in the database; the app checks access in code.
--   2. Tenant tables. Every row has org_id, and Postgres Row-Level Security
--      (forced, so the table owner is checked too) only shows rows whose
--      org_id matches the `app.org_id` setting of the current transaction.
--      If the setting is missing, no rows are visible and no rows can be written.
--   Foreign keys between tenant tables include org_id, so a row can never point
--   at another firm's row (foreign key checks skip Row-Level Security).

-- ---------------------------------------------------------------------------
-- Global tables
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organizations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);
CREATE INDEX memberships_user_idx ON memberships(user_id);

CREATE TABLE sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_org  uuid REFERENCES organizations(id) ON DELETE SET NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

-- ---------------------------------------------------------------------------
-- Tenant tables
-- ---------------------------------------------------------------------------

CREATE TABLE vaults (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id)
);
CREATE INDEX vaults_org_idx ON vaults(org_id);

CREATE TABLE documents (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id     uuid NOT NULL,
  filename     text NOT NULL,
  mime_type    text NOT NULL,
  size_bytes   integer NOT NULL,
  storage_key  text NOT NULL,
  status       text NOT NULL CHECK (status IN ('processing', 'ready', 'failed')),
  error        text,
  page_count   integer NOT NULL DEFAULT 0,
  char_count   integer NOT NULL DEFAULT 0,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
CREATE INDEX documents_vault_idx ON documents(org_id, vault_id);

CREATE TABLE document_pages (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id uuid NOT NULL,
  page_no     integer NOT NULL,
  text        text NOT NULL,
  PRIMARY KEY (document_id, page_no),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX document_pages_org_idx ON document_pages(org_id);

CREATE TABLE chunks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id    uuid NOT NULL,
  document_id uuid NOT NULL,
  page_no     integer NOT NULL,
  seq         integer NOT NULL,
  text        text NOT NULL,
  tsv         tsvector GENERATED ALWAYS AS (to_tsvector('english', text)) STORED,
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX chunks_vault_idx ON chunks(org_id, vault_id);
CREATE INDEX chunks_doc_idx ON chunks(document_id);
CREATE INDEX chunks_tsv_idx ON chunks USING gin(tsv);

CREATE TABLE review_tables (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id   uuid NOT NULL,
  name       text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
CREATE INDEX review_tables_vault_idx ON review_tables(org_id, vault_id);

CREATE TABLE review_columns (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  table_id   uuid NOT NULL,
  label      text NOT NULL,
  question   text NOT NULL,
  position   integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, table_id) REFERENCES review_tables(org_id, id) ON DELETE CASCADE
);
CREATE INDEX review_columns_table_idx ON review_columns(table_id);

CREATE TABLE review_cells (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  column_id   uuid NOT NULL,
  document_id uuid NOT NULL,
  status      text NOT NULL CHECK (status IN ('done', 'error')),
  answer      text NOT NULL DEFAULT '',
  quote       text NOT NULL DEFAULT '',
  page_no     integer,
  found       boolean NOT NULL DEFAULT false,
  note        text NOT NULL DEFAULT '',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (column_id, document_id),
  FOREIGN KEY (org_id, column_id) REFERENCES review_columns(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX review_cells_org_idx ON review_cells(org_id);

CREATE TABLE chats (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vault_id   uuid,
  title      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE SET NULL (vault_id)
);
CREATE INDEX chats_user_idx ON chats(org_id, user_id, updated_at DESC);

CREATE TABLE messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  chat_id    uuid NOT NULL,
  role       text NOT NULL CHECK (role IN ('user', 'assistant')),
  content    text NOT NULL,
  sources    jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, chat_id) REFERENCES chats(org_id, id) ON DELETE CASCADE
);
CREATE INDEX messages_chat_idx ON messages(chat_id, created_at);

CREATE TABLE workflows (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  steps       jsonb NOT NULL,
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id)
);
CREATE INDEX workflows_org_idx ON workflows(org_id);

CREATE TABLE workflow_runs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workflow_id  uuid NOT NULL,
  status       text NOT NULL CHECK (status IN ('running', 'done', 'failed')),
  input_label  text NOT NULL,
  outputs      jsonb NOT NULL DEFAULT '[]'::jsonb,
  error        text,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  FOREIGN KEY (org_id, workflow_id) REFERENCES workflows(org_id, id) ON DELETE CASCADE
);
CREATE INDEX workflow_runs_wf_idx ON workflow_runs(org_id, workflow_id, created_at DESC);

CREATE TABLE audit_events (
  id         bigserial PRIMARY KEY,
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  target     text NOT NULL DEFAULT '',
  detail     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_org_idx ON audit_events(org_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Row-Level Security for every tenant table
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'vaults', 'documents', 'document_pages', 'chunks',
    'review_tables', 'review_columns', 'review_cells',
    'chats', 'messages', 'workflows', 'workflow_runs', 'audit_events'
  ]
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
