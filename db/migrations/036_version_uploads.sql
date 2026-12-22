-- An upload can be a new version of a file that is already in the Vault.
ALTER TABLE upload_items ADD COLUMN version_of uuid;
CREATE INDEX upload_items_version_idx ON upload_items(version_of) WHERE version_of IS NOT NULL;
