-- Phase 5 Part 5: Vaults at deal size.
-- Big uploads go straight to storage, one row per file, and are processed by background jobs.

CREATE TABLE upload_batches (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id    uuid NOT NULL,
  folder_id   uuid,
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
CREATE INDEX upload_batches_vault_idx ON upload_batches(org_id, vault_id, created_at DESC);

-- waiting: the browser has not finished sending it. uploaded: in storage, queued.
-- processing: being read. ready / failed / duplicate: finished. expanded: a zip whose files were added.
CREATE TABLE upload_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  batch_id     uuid NOT NULL,
  vault_id     uuid NOT NULL,
  folder_path  text NOT NULL DEFAULT '',
  filename     text NOT NULL,
  size_bytes   bigint NOT NULL,
  kind         text NOT NULL DEFAULT 'file' CHECK (kind IN ('file', 'zip', 'attachment')),
  status       text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'uploaded', 'processing', 'ready', 'failed', 'duplicate', 'expanded')),
  storage_key  text NOT NULL,
  parent_id    uuid,
  parent_document_id uuid,
  document_id  uuid,
  duplicate_of uuid,
  error        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, batch_id) REFERENCES upload_batches(org_id, id) ON DELETE CASCADE
);
CREATE INDEX upload_items_batch_idx ON upload_items(batch_id, status);

-- Duplicates and email attachments.
ALTER TABLE documents ADD COLUMN content_hash text;
ALTER TABLE documents ADD COLUMN simhash bigint;
ALTER TABLE documents ADD COLUMN duplicate_of uuid;
ALTER TABLE documents ADD COLUMN parent_id uuid;
ALTER TABLE documents ADD COLUMN embedded_at timestamptz;
CREATE INDEX documents_hash_idx ON documents(vault_id, content_hash);
CREATE INDEX documents_parent_idx ON documents(parent_id) WHERE parent_id IS NOT NULL;

-- Fair queue: find each firm's running jobs quickly.
CREATE INDEX jobs_running_org_idx ON jobs(org_id) WHERE status = 'running';

-- Search filters by date and file type.
CREATE INDEX documents_vault_created_idx ON documents(vault_id, created_at);

ALTER TABLE upload_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE upload_batches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON upload_batches
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
ALTER TABLE upload_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE upload_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON upload_items
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
