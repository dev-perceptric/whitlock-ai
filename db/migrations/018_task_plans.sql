-- Phase 5 Part 4: plan mode. A big task gets a numbered plan that the person
-- edits and approves. The plan then runs as a background job, one step at a
-- time, keeping notes (files read, facts found, open questions) and its cost.

CREATE TABLE IF NOT EXISTS task_plans (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  chat_id      uuid NOT NULL,
  user_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  message_id   uuid,
  kind         text NOT NULL DEFAULT 'custom' CHECK (kind IN ('custom', 'dd_memo')),
  question     text NOT NULL,
  steps        jsonb NOT NULL DEFAULT '[]'::jsonb,
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'queued', 'running', 'stopping', 'stopped', 'done', 'failed')),
  current      int NOT NULL DEFAULT 0,
  notes        jsonb NOT NULL DEFAULT '{"files": [], "facts": [], "questions": []}'::jsonb,
  sources      jsonb NOT NULL DEFAULT '[]'::jsonb,
  agent_steps  jsonb NOT NULL DEFAULT '[]'::jsonb,
  outside      jsonb NOT NULL DEFAULT '{}'::jsonb,
  speed        text NOT NULL DEFAULT 'standard' CHECK (speed IN ('fast', 'standard')),
  tokens       bigint NOT NULL DEFAULT 0,
  table_id     uuid,
  memo_id      uuid,
  answer_id    uuid,
  error        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  started_at   timestamptz,
  finished_at  timestamptz,
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, chat_id) REFERENCES chats(org_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS task_plans_org_idx ON task_plans(org_id);
CREATE INDEX IF NOT EXISTS task_plans_chat_idx ON task_plans(chat_id, created_at);

ALTER TABLE task_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_plans FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON task_plans;
CREATE POLICY tenant_isolation ON task_plans
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
