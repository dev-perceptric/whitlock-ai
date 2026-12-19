-- Who uploaded the current version of each file, and when.
ALTER TABLE documents ADD COLUMN version_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE documents ADD COLUMN version_at timestamptz NOT NULL DEFAULT now();

-- Fill them in from the first upload. Row-level security is forced on documents,
-- so this runs once per firm with that firm's id set.
DO $$
DECLARE
  o uuid;
BEGIN
  FOR o IN SELECT id FROM organizations
  LOOP
    PERFORM set_config('app.org_id', o::text, true);
    UPDATE documents SET version_by = created_by, version_at = created_at;
  END LOOP;
  PERFORM set_config('app.org_id', '', true);
END $$;
