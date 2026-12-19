-- Phase 3, Part 2: Spaces. A Space is a shared area for one matter where
-- people outside the firm (guests) see chosen files, threads and drafts,
-- upload files and ask questions over what was shared.

CREATE TABLE spaces (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  matter_id   uuid NOT NULL,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, matter_id) REFERENCES matters(org_id, id) ON DELETE CASCADE
);
CREATE INDEX spaces_matter_idx ON spaces(org_id, matter_id);

-- Guests are not firm members. They sign in only through a one-time invite link.
CREATE TABLE space_guests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id          uuid NOT NULL,
  email             text NOT NULL,
  name              text NOT NULL DEFAULT '',
  status            text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'revoked')),
  invited_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz,
  UNIQUE (org_id, id),
  UNIQUE (space_id, email),
  FOREIGN KEY (org_id, space_id) REFERENCES spaces(org_id, id) ON DELETE CASCADE
);

-- What the firm shared into the Space. Exactly one target per row.
CREATE TABLE space_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id    uuid NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('document', 'chat', 'draft')),
  document_id uuid,
  chat_id     uuid,
  message_id  uuid REFERENCES messages(id) ON DELETE CASCADE,
  added_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, space_id) REFERENCES spaces(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, chat_id) REFERENCES chats(org_id, id) ON DELETE CASCADE,
  CHECK (
    (kind = 'document' AND document_id IS NOT NULL AND chat_id IS NULL AND message_id IS NULL) OR
    (kind = 'chat' AND chat_id IS NOT NULL AND document_id IS NULL AND message_id IS NULL) OR
    (kind = 'draft' AND message_id IS NOT NULL AND document_id IS NULL AND chat_id IS NULL)
  )
);
CREATE UNIQUE INDEX space_items_doc_idx ON space_items(space_id, document_id) WHERE document_id IS NOT NULL;
CREATE UNIQUE INDEX space_items_chat_idx ON space_items(space_id, chat_id) WHERE chat_id IS NOT NULL;
CREATE UNIQUE INDEX space_items_msg_idx ON space_items(space_id, message_id) WHERE message_id IS NOT NULL;

-- Files guests upload. They wait in the Space inbox until a firm member files them into a Vault.
CREATE TABLE space_uploads (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id          uuid NOT NULL,
  guest_id          uuid,
  filename          text NOT NULL,
  size_bytes        bigint NOT NULL,
  storage_key       text NOT NULL,
  status            text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'filed')),
  filed_document_id uuid REFERENCES documents(id) ON DELETE SET NULL,
  filed_by          uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, space_id) REFERENCES spaces(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, guest_id) REFERENCES space_guests(org_id, id) ON DELETE SET NULL (guest_id)
);

-- Guest questions and the answers they got.
CREATE TABLE space_questions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id   uuid NOT NULL,
  guest_id   uuid,
  question   text NOT NULL,
  answer     text NOT NULL,
  sources    jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, space_id) REFERENCES spaces(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, guest_id) REFERENCES space_guests(org_id, id) ON DELETE SET NULL (guest_id)
);

-- Everything guests do, and the firm's changes to the Space.
CREATE TABLE space_activity (
  id         bigserial PRIMARY KEY,
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id   uuid NOT NULL,
  guest_id   uuid,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  target     text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, space_id) REFERENCES spaces(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, guest_id) REFERENCES space_guests(org_id, id) ON DELETE SET NULL (guest_id)
);
CREATE INDEX space_activity_idx ON space_activity(space_id, created_at DESC);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['spaces', 'space_guests', 'space_items', 'space_uploads', 'space_questions', 'space_activity']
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

-- Guest sign-ins. Global (no RLS): looked up by cookie before the firm is known.
CREATE TABLE guest_sessions (
  token_hash text PRIMARY KEY,
  guest_id   uuid NOT NULL REFERENCES space_guests(id) ON DELETE CASCADE,
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id   uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX guest_sessions_guest_idx ON guest_sessions(guest_id);

-- One-time invite links. Global (no RLS): looked up by token before the firm is known.
-- A guest has at most one live link; using it deletes the row.
CREATE TABLE guest_invites (
  token_hash text PRIMARY KEY,
  guest_id   uuid NOT NULL UNIQUE REFERENCES space_guests(id) ON DELETE CASCADE,
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id   uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
