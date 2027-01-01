-- Put right what older releases left behind: shares that no longer match their Vault or matter,
-- and file fingerprints that were kept from an earlier version.
-- Row-level security is forced on these tables, so this runs once per firm with that firm's id set.
DO $$
DECLARE
  o uuid;
BEGIN
  FOR o IN SELECT id FROM organizations
  LOOP
    PERFORM set_config('app.org_id', o::text, true);
    -- Threads whose Vault was deleted go back to their owner only. They were started on a Vault and have none now.
    UPDATE chats SET shared = false WHERE shared AND vault_id IS NULL AND sources->>'vault' = 'true';
    -- Space items whose Vault or thread has moved to another matter leave the Space.
    DELETE FROM space_items i USING spaces s
     WHERE s.id = i.space_id
       AND s.matter_id IS DISTINCT FROM COALESCE(
         (SELECT v.matter_id FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE d.id = i.document_id),
         (SELECT c.matter_id FROM chats c WHERE c.id = i.chat_id),
         (SELECT c.matter_id FROM messages m JOIN chats c ON c.id = m.chat_id WHERE m.id = i.message_id));
    -- A file's fingerprint was made from its first version. Without one, it is left out of the duplicate check.
    UPDATE documents SET content_hash = NULL, simhash = NULL WHERE version > 1;
  END LOOP;
  PERFORM set_config('app.org_id', '', true);
END $$;
