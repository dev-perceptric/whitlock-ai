-- A workflow run keeps what it ran on: its steps, its inputs, and the matters its files belong to.
-- A workflow other people have run is hidden when it is deleted, so their runs stay.

ALTER TABLE workflows ADD COLUMN archived_at timestamptz;
ALTER TABLE workflow_runs ADD COLUMN steps jsonb;
ALTER TABLE workflow_runs ADD COLUMN input_specs jsonb;
ALTER TABLE workflow_runs ADD COLUMN file_matters uuid[] NOT NULL DEFAULT '{}';

-- The matters a run's files and Vaults are filed under now.
CREATE OR REPLACE FUNCTION workflow_run_matters(inputs jsonb) RETURNS uuid[]
  LANGUAGE sql STABLE AS $$
  WITH picked AS MATERIALIZED (
    SELECT x #>> '{}' AS id FROM jsonb_path_query(inputs, '$.*.documentId') AS x
    UNION SELECT x #>> '{}' FROM jsonb_path_query(inputs, '$.*.documentIds[*]') AS x
    UNION SELECT x #>> '{}' FROM jsonb_path_query(inputs, '$.*.vaultId') AS x
  ), ids AS MATERIALIZED (
    SELECT CASE WHEN id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN id::uuid END AS id FROM picked
  )
  SELECT COALESCE(array_agg(DISTINCT v.matter_id), '{}') FROM vaults v
   WHERE v.matter_id IS NOT NULL
     AND (v.id IN (SELECT id FROM ids) OR v.id IN (SELECT d.vault_id FROM documents d WHERE d.id IN (SELECT id FROM ids)));
$$;

-- Legal hold covers a run through its files' matters too, as well as the matter it is filed under.
CREATE OR REPLACE FUNCTION refuse_held_run_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(OLD.file_matters) AS m WHERE matter_on_hold(m)) THEN
    RAISE EXCEPTION 'This matter is on legal hold. Nothing filed under it can be deleted until an admin lifts the hold.'
      USING ERRCODE = 'WL001';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS legal_hold_files ON workflow_runs;
CREATE TRIGGER legal_hold_files BEFORE DELETE ON workflow_runs FOR EACH ROW EXECUTE FUNCTION refuse_held_run_delete();

-- Fill in the runs made so far. Row-level security is forced, so this runs once per firm.
DO $$
DECLARE
  o uuid;
BEGIN
  FOR o IN SELECT id FROM organizations
  LOOP
    PERFORM set_config('app.org_id', o::text, true);
    UPDATE workflow_runs SET file_matters = workflow_run_matters(inputs) WHERE inputs <> '{}'::jsonb;
    UPDATE workflow_runs SET matter_id = file_matters[1] WHERE matter_id IS NULL AND file_matters <> '{}';
    -- A finished run has one output per step it ran, whatever the workflow looks like today.
    UPDATE workflow_runs r
       SET steps = (SELECT jsonb_agg(jsonb_build_object('title', x ->> 'title', 'prompt', '') ORDER BY n) FROM jsonb_array_elements(r.outputs) WITH ORDINALITY AS t(x, n))
     WHERE r.status = 'done' AND jsonb_array_length(r.outputs) > 0;
  END LOOP;
  PERFORM set_config('app.org_id', '', true);
END $$;
