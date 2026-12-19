-- Contract tracking after signing: key dates and obligations, alerts, calendar links and regulation watch.
ALTER TABLE vaults ADD COLUMN IF NOT EXISTS tracks_contracts boolean NOT NULL DEFAULT false;

-- One value pulled from a signed contract: a date, a period or an obligation, with its quote.
-- A value a person fixed (edited_by set) is kept when the contract is read again.
CREATE TABLE IF NOT EXISTS contract_terms (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id  uuid NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('start', 'end', 'renewal', 'notice', 'payment', 'obligation')),
  label        text NOT NULL,
  value        text NOT NULL DEFAULT '',
  due_on       date,
  party        text NOT NULL DEFAULT '',
  quote        text NOT NULL DEFAULT '',
  edited_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS contract_terms_doc_idx ON contract_terms(org_id, document_id);
CREATE INDEX IF NOT EXISTS contract_terms_due_idx ON contract_terms(due_on) WHERE due_on IS NOT NULL;

-- Alerts sent before each date (for example 90, 30 and 7 days). One row per date and lead time, so each is sent once.
CREATE TABLE IF NOT EXISTS date_alerts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  term_id       uuid NOT NULL,
  days_before   int NOT NULL,
  due_on        date NOT NULL,
  sent_at       timestamptz NOT NULL DEFAULT now(),
  done_at       timestamptz,
  done_by       uuid REFERENCES users(id) ON DELETE SET NULL,
  snoozed_until date,
  UNIQUE (term_id, days_before, due_on),
  FOREIGN KEY (org_id, term_id) REFERENCES contract_terms(org_id, id) ON DELETE CASCADE
);

-- A private calendar (iCal) link per person. Only the hash of the token is kept.
-- Global table (no RLS): a link is looked up before the firm is known, like addin_tokens.
CREATE TABLE IF NOT EXISTS calendar_links (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);

-- Topics a firm watches in the Federal Register and EUR-Lex.
CREATE TABLE IF NOT EXISTS reg_watches (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source          text NOT NULL CHECK (source IN ('federal_register', 'eurlex')),
  topic           text NOT NULL,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  checked_at      timestamptz,
  UNIQUE (org_id, id)
);

-- A new rule that matched a watch, and the signed contracts it may affect.
CREATE TABLE IF NOT EXISTS reg_hits (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  watch_id      uuid NOT NULL,
  ref           text NOT NULL,
  title         text NOT NULL,
  url           text NOT NULL,
  published_on  date,
  affected      jsonb NOT NULL DEFAULT '[]',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (watch_id, ref),
  FOREIGN KEY (org_id, watch_id) REFERENCES reg_watches(org_id, id) ON DELETE CASCADE
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['contract_terms', 'date_alerts', 'reg_watches', 'reg_hits']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid) '
      'WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;
