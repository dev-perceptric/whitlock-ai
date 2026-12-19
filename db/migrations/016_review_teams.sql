-- Phase 5 Part 2: review tables for teams.
-- Rows can be assigned to a person, cells can be edited by hand (the AI answer is kept),
-- people can comment on a cell and @mention each other, and mentions and assignments
-- show up as notifications.

CREATE TABLE IF NOT EXISTS review_assignments (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  table_id    uuid NOT NULL,
  document_id uuid NOT NULL,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (table_id, document_id),
  FOREIGN KEY (org_id, table_id) REFERENCES review_tables(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS review_assignments_org_idx ON review_assignments(org_id);
CREATE INDEX IF NOT EXISTS review_assignments_user_idx ON review_assignments(user_id);

CREATE TABLE IF NOT EXISTS review_comments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  table_id    uuid NOT NULL,
  column_id   uuid,
  document_id uuid NOT NULL,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  body        text NOT NULL,
  mentions    uuid[] NOT NULL DEFAULT '{}',
  resolved_at timestamptz,
  resolved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, table_id) REFERENCES review_tables(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, column_id) REFERENCES review_columns(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS review_comments_org_idx ON review_comments(org_id);
CREATE INDEX IF NOT EXISTS review_comments_table_idx ON review_comments(table_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL DEFAULT '',
  link       text NOT NULL DEFAULT '',
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_org_idx ON notifications(org_id);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, created_at DESC);

ALTER TABLE review_cells ADD COLUMN IF NOT EXISTS manual boolean NOT NULL DEFAULT false;
ALTER TABLE review_cells ADD COLUMN IF NOT EXISTS ai_answer text NOT NULL DEFAULT '';
ALTER TABLE review_cells ADD COLUMN IF NOT EXISTS ai_found boolean NOT NULL DEFAULT false;
ALTER TABLE review_cells ADD COLUMN IF NOT EXISTS edited_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE review_cells ADD COLUMN IF NOT EXISTS edited_at timestamptz;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['review_assignments', 'review_comments', 'notifications']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)
         WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)',
      t
    );
  END LOOP;
END $$;
