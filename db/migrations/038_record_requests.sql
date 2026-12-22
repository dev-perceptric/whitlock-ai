-- Records requests: one letter to one provider for records that look missing from an injury case.
-- People send the letters. Whitlock writes them, tracks the answer and reminds the team.

CREATE TABLE IF NOT EXISTS record_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id       uuid NOT NULL,
  -- Who asks: the firm, with a signed authorization, or the patient for their own records.
  kind            text NOT NULL CHECK (kind IN ('firm', 'patient')),
  provider        text NOT NULL,
  address         text NOT NULL DEFAULT '',
  patient         text NOT NULL,
  born_on         date,
  care_from       date,
  care_to         date,
  reply_to        text NOT NULL DEFAULT '',
  signer          text NOT NULL DEFAULT '',
  -- What it asks for, and how each part stands. See lib/request-items.ts.
  items           jsonb NOT NULL,
  -- Empty while the letter still follows the details above. Kept as sent once it goes out.
  letter          text,
  second_letter   text,
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'part', 'received', 'refused')),
  sent_on         date,
  due_on          date,
  second_sent_on  date,
  note            text NOT NULL DEFAULT '',
  revision        int NOT NULL DEFAULT 1,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  CHECK ((status = 'draft') = (sent_on IS NULL)),
  CHECK ((sent_on IS NULL) = (due_on IS NULL)),
  FOREIGN KEY (org_id, matter_id) REFERENCES injury_cases(org_id, matter_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS record_requests_matter_idx ON record_requests(matter_id);
CREATE INDEX IF NOT EXISTS record_requests_due_idx ON record_requests(org_id, due_on) WHERE status IN ('sent', 'part');

-- Reminders already sent, so each due date is announced once ahead of time and once when it is late.
CREATE TABLE IF NOT EXISTS record_request_alerts (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  request_id  uuid NOT NULL,
  late        boolean NOT NULL,
  due_on      date NOT NULL,
  sent_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, late, due_on),
  FOREIGN KEY (org_id, request_id) REFERENCES record_requests(org_id, id) ON DELETE CASCADE
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['record_requests', 'record_request_alerts'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;

-- The same function as in 030, with record_requests added to the first list.
CREATE OR REPLACE FUNCTION refuse_held_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  m uuid;
BEGIN
  IF current_setting('app.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  IF TG_TABLE_NAME IN ('vaults', 'chats', 'spaces', 'workflow_runs', 'injury_cases', 'demands', 'record_requests') THEN
    m := OLD.matter_id;
  ELSIF TG_TABLE_NAME IN ('documents', 'review_tables') THEN
    SELECT matter_id INTO m FROM vaults WHERE id = OLD.vault_id;
  ELSIF TG_TABLE_NAME IN ('document_versions', 'playbook_reviews') THEN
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

DROP TRIGGER IF EXISTS legal_hold ON record_requests;
CREATE TRIGGER legal_hold BEFORE DELETE ON record_requests FOR EACH ROW EXECUTE FUNCTION refuse_held_delete();
