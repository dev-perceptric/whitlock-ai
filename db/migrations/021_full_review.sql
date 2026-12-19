-- One-click full review: playbook check, risk review and proofread in one list.
CREATE TABLE IF NOT EXISTS full_reviews (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id  uuid,
  filename     text NOT NULL,
  playbook_id  uuid,
  playbook     text NOT NULL DEFAULT '',
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  issues       jsonb NOT NULL DEFAULT '[]',
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, playbook_id) REFERENCES playbooks(org_id, id) ON DELETE SET NULL (playbook_id)
);
CREATE INDEX IF NOT EXISTS full_reviews_doc_idx ON full_reviews(org_id, document_id, created_at DESC);

ALTER TABLE full_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE full_reviews FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON full_reviews;
CREATE POLICY tenant_isolation ON full_reviews
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
