-- Phase 3, Part 3: Agent Builder. A draft workflow is one the editor saved
-- only to test it. Drafts stay out of the firm's workflow lists.
ALTER TABLE workflows ADD COLUMN draft boolean NOT NULL DEFAULT false;
CREATE INDEX workflows_draft_idx ON workflows(org_id, created_by) WHERE draft;
