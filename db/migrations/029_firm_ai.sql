-- A firm's own Anthropic API key (sealed with CONNECTOR_KEY) and whether its Anthropic
-- organization has zero data retention. One row per firm, only when the firm set a key.
CREATE TABLE IF NOT EXISTS firm_ai_keys (
  org_id     uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  sealed     text NOT NULL,
  hint       text NOT NULL,
  zdr        boolean NOT NULL DEFAULT false,
  set_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  set_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE firm_ai_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE firm_ai_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON firm_ai_keys;
CREATE POLICY tenant_isolation ON firm_ai_keys
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
