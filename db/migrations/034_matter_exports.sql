-- An export can hold one matter, and each export keeps the fingerprint of its zip so it can be checked later.
ALTER TABLE data_exports ADD COLUMN IF NOT EXISTS matter_id uuid REFERENCES matters(id) ON DELETE CASCADE;
ALTER TABLE data_exports ADD COLUMN IF NOT EXISTS sha256 text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS data_exports_matter_idx ON data_exports(matter_id);
CREATE INDEX IF NOT EXISTS data_exports_sha_idx ON data_exports(org_id, sha256) WHERE sha256 <> '';
