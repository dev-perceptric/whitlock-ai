-- One private Vault per person for files they attach to a chat that has no Vault.
ALTER TABLE vaults ADD COLUMN IF NOT EXISTS chat_files boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS vaults_chat_files_idx ON vaults(org_id, created_by) WHERE chat_files;

-- How each person likes their chat answers.
ALTER TABLE memory_settings ADD COLUMN IF NOT EXISTS answer_length text NOT NULL DEFAULT '';
ALTER TABLE memory_settings ADD COLUMN IF NOT EXISTS answer_layout text NOT NULL DEFAULT '';
ALTER TABLE memory_settings ADD COLUMN IF NOT EXISTS answer_note text NOT NULL DEFAULT '';
