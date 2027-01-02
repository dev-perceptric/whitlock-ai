-- Which reader wrote a file's saved text. 1 left out the numbers Word writes by itself (3.2) and the shape of tables.
-- Files from before get 1 and are read again in the background (lib/reread.ts). New files get 2, and 0 is one that could not be read again.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS read_with int NOT NULL DEFAULT 1;
ALTER TABLE documents ALTER COLUMN read_with SET DEFAULT 2;
CREATE INDEX IF NOT EXISTS documents_read_with_idx ON documents (org_id, created_at) WHERE read_with < 2;
