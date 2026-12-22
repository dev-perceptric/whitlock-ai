-- One row per AI call, so a firm can see which matters, people and kinds of work use the AI.
-- ai_usage and ai_usage_users keep the monthly totals used for limits.
CREATE TABLE IF NOT EXISTS ai_calls (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id            uuid REFERENCES users(id) ON DELETE SET NULL,
  matter_id          uuid REFERENCES matters(id) ON DELETE SET NULL,
  task               text NOT NULL DEFAULT 'Other',
  input_tokens       bigint NOT NULL DEFAULT 0,
  output_tokens      bigint NOT NULL DEFAULT 0,
  cache_read_tokens  bigint NOT NULL DEFAULT 0,
  cache_write_tokens bigint NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_calls_org_idx ON ai_calls(org_id, created_at);
CREATE INDEX IF NOT EXISTS ai_calls_matter_idx ON ai_calls(matter_id);
CREATE INDEX IF NOT EXISTS ai_calls_user_idx ON ai_calls(user_id);
ALTER TABLE ai_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_calls FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON ai_calls;
CREATE POLICY tenant_isolation ON ai_calls
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
