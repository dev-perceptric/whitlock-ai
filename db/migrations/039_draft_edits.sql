-- A person's own version of an answer, written in the document panel. The answer itself is kept as it was.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited text;
-- What a shared draft said when it was shared, so later edits stay private until it is shared again.
ALTER TABLE space_items ADD COLUMN IF NOT EXISTS content text;
