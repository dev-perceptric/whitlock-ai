-- Phase 6 Part 6: the Outlook add-in and inbox triage.

-- A short-lived link Outlook uses to attach an issues list to a reply.
-- Global table: looked up by the hash of the token before the firm is known.
CREATE TABLE IF NOT EXISTS outlook_links (
  token_hash  text PRIMARY KEY,
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  review_id   uuid NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS outlook_links_expires_idx ON outlook_links(expires_at);

-- Emails that need action, found each day in a person's Microsoft 365 inbox.
CREATE TABLE IF NOT EXISTS inbox_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message_id   text NOT NULL,
  subject      text NOT NULL DEFAULT '',
  sender       text NOT NULL DEFAULT '',
  received_at  timestamptz NOT NULL,
  web_link     text NOT NULL DEFAULT '',
  matter_id    uuid,
  action       text NOT NULL,
  due_on       date,
  done_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  UNIQUE (org_id, user_id, message_id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE SET NULL (matter_id)
);
CREATE INDEX IF NOT EXISTS inbox_items_user_idx ON inbox_items(org_id, user_id, received_at DESC);

-- When triage last read each person's inbox.
ALTER TABLE connections ADD COLUMN IF NOT EXISTS mail_read_at timestamptz;

ALTER TABLE inbox_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inbox_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON inbox_items;
CREATE POLICY tenant_isolation ON inbox_items
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
