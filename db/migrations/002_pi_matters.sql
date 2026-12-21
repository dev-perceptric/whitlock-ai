-- Personal injury matters: case details, a medical chronology built from the
-- matter's records, and a demand letter drafted section by section.
-- Every table belongs to one firm and uses the same Row-Level Security as 001.

CREATE TABLE matters (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vault_id      uuid NOT NULL,
  title         text NOT NULL,
  client_name   text NOT NULL,
  incident      text NOT NULL DEFAULT '',
  incident_date date,
  state         text NOT NULL DEFAULT '',
  insurer       text NOT NULL DEFAULT '',
  claim_number  text NOT NULL DEFAULT '',
  policy_limit  numeric(14, 2),
  sol_date      date,
  status        text NOT NULL DEFAULT 'records'
                CHECK (status IN ('intake', 'records', 'drafting', 'sent', 'settled', 'closed')),
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, vault_id) REFERENCES vaults(org_id, id) ON DELETE CASCADE
);
CREATE INDEX matters_org_idx ON matters(org_id, created_at DESC);

-- Which documents have been read for the chronology, so a run can resume.
CREATE TABLE matter_scans (
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id   uuid NOT NULL,
  document_id uuid NOT NULL,
  status      text NOT NULL CHECK (status IN ('done', 'error')),
  note        text NOT NULL DEFAULT '',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (matter_id, document_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX matter_scans_org_idx ON matter_scans(org_id);

-- One fact from the records: a visit, a bill, an injury, or another event.
-- Each fact keeps the quote and page it came from.
CREATE TABLE matter_facts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id   uuid NOT NULL,
  document_id uuid NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('visit', 'bill', 'injury', 'event')),
  event_date  date,
  provider    text NOT NULL DEFAULT '',
  summary     text NOT NULL,
  amount      numeric(14, 2),
  quote       text NOT NULL DEFAULT '',
  page_no     integer,
  needs_review boolean NOT NULL DEFAULT false,
  note        text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, document_id) REFERENCES documents(org_id, id) ON DELETE CASCADE
);
CREATE INDEX matter_facts_matter_idx ON matter_facts(org_id, matter_id, event_date);

CREATE TABLE demands (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id  uuid NOT NULL,
  amount     numeric(14, 2),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (matter_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE
);

-- Section text uses [n] markers. sources maps each n to a fact id, so citations
-- keep pointing at the right page even if the chronology changes later.
CREATE TABLE demand_sections (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  demand_id  uuid NOT NULL,
  key        text NOT NULL,
  title      text NOT NULL,
  position   integer NOT NULL,
  body       text NOT NULL DEFAULT '',
  sources    jsonb NOT NULL DEFAULT '[]',
  status     text NOT NULL DEFAULT 'empty' CHECK (status IN ('empty', 'draft', 'approved')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (demand_id, key),
  FOREIGN KEY (org_id, demand_id) REFERENCES demands(org_id, id) ON DELETE CASCADE
);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['matters', 'matter_scans', 'matter_facts', 'demands', 'demand_sections']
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
