-- Phase 5 Part 6: onboarding for self-serve firms.

-- The sample Vault and sample thread every new firm starts with. One click removes them.
ALTER TABLE vaults ADD COLUMN IF NOT EXISTS sample boolean NOT NULL DEFAULT false;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS sample boolean NOT NULL DEFAULT false;

-- A person can hide the getting-started checklist.
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS checklist_hidden boolean NOT NULL DEFAULT false;

-- Trial emails already sent, so each goes out once. Ids and dates only, no client text.
CREATE TABLE IF NOT EXISTS trial_emails (
  org_id  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind    text NOT NULL CHECK (kind IN ('day1', 'day7', 'ending')),
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, kind)
);
