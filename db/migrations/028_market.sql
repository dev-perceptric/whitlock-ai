-- Phase 6 Part 9: compare clauses to the market and to the firm's own deals.

-- Public contracts from SEC EDGAR (exhibit 10). Public data, shared by every firm.
CREATE TABLE IF NOT EXISTS market_contracts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_id     text NOT NULL UNIQUE,
  url           text NOT NULL,
  company       text NOT NULL DEFAULT '',
  form          text NOT NULL DEFAULT '',
  filed_on      date,
  title         text NOT NULL DEFAULT '',
  contract_type text NOT NULL,
  indexed_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS market_clauses (
  contract_id   uuid NOT NULL REFERENCES market_contracts(id) ON DELETE CASCADE,
  contract_type text NOT NULL,
  clause        text NOT NULL,
  num           numeric,
  text          text NOT NULL,
  quote         text NOT NULL,
  PRIMARY KEY (contract_id, clause)
);
CREATE INDEX IF NOT EXISTS market_clauses_type_idx ON market_clauses(contract_type, clause);

-- The firm's own contracts, read for the same clauses. Only the firm sees these.
CREATE TABLE IF NOT EXISTS clause_docs (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id uuid PRIMARY KEY,
  version     int NOT NULL,
  read_at     timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clause_values (
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id   uuid NOT NULL,
  contract_type text NOT NULL,
  clause        text NOT NULL,
  num           numeric,
  text          text NOT NULL,
  quote         text NOT NULL,
  PRIMARY KEY (document_id, clause),
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS clause_values_type_idx ON clause_values(org_id, contract_type, clause);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['clause_docs', 'clause_values'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;
