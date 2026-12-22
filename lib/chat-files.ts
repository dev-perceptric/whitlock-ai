import "server-only";
import { withOrg, type Db } from "./db";
import { canEditVault, documentAccess, requireDoc, requireVault } from "./access";
import type { ChatFile } from "./chat-answer";
import { BAD_REQUEST, HttpError } from "./errors";
import { deleteFile } from "./storage";
import { ingestBuffer, UNSUPPORTED } from "./vaults";
import { detectType, MAX_UPLOAD_BYTES } from "./parse";

// Files attached to a chat message. Each one is a normal document in a Vault: the thread's own
// Vault when it has one, or else a private Vault that holds everything the person attached.

export const MAX_CHAT_FILES = 10;
const CONFLICT = 409;
const ID_CHARS = 36;

export type ChatFileState = ChatFile & { status: string };

/** The person's own private Vault for attached files, made the first time it is needed. */
async function chatVault(db: Db, orgId: string, userId: string): Promise<string> {
  const find = async () => (await db.query<{ id: string }>("SELECT id FROM vaults WHERE created_by = $1 AND chat_files", [userId])).rows[0]?.id;
  const have = await find();
  if (have) return have;
  await db.query(
    `INSERT INTO vaults (org_id, name, description, created_by, visibility, chat_files)
     SELECT $1, 'Chat files (' || u.name || ')', 'Files attached to chats that have no Vault.', u.id, 'private', true FROM users u WHERE u.id = $2
     ON CONFLICT DO NOTHING`,
    [orgId, userId],
  );
  return (await find())!;
}

/** Save one attached file and read its text. The same file attached again is kept once. */
export async function addChatFile(orgId: string, userId: string, vaultId: string | null, file: File): Promise<ChatFileState> {
  if (!detectType(file.name)) throw new HttpError(BAD_REQUEST, UNSUPPORTED);
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(BAD_REQUEST, `${file.name} is larger than 25 MB. Please upload it to a Vault first, then ask about that Vault.`);
  const target = await withOrg(orgId, async (db) => {
    if (vaultId) await requireVault(db, userId, vaultId, "see");
    return vaultId && (await canEditVault(db, userId, vaultId)) ? vaultId : chatVault(db, orgId, userId);
  });
  const r = await ingestBuffer({ orgId, userId, vaultId: target, folderId: null, filename: file.name, data: Buffer.from(await file.arrayBuffer()), skipExact: true });
  const id = r.duplicateOf?.exact ? r.duplicateOf.id : r.documentId;
  if (!id || (!r.ok && !r.duplicateOf)) {
    // A file nobody can use is not worth keeping.
    if (r.documentId) await dropFile(orgId, r.documentId);
    throw new HttpError(BAD_REQUEST, r.error ?? "This file could not be read.");
  }
  return (await fileStates(orgId, userId, [id]))[0];
}

async function dropFile(orgId: string, id: string): Promise<void> {
  const gone = await withOrg(orgId, (db) => db.query<{ storage_key: string }>("DELETE FROM documents WHERE id = $1 AND status = 'failed' RETURNING storage_key", [id]));
  await Promise.all(gone.rows.map((d) => deleteFile(d.storage_key).catch(() => undefined)));
}

const idsOf = (v: unknown): string[] => (Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === "string" && x.length === ID_CHARS))) : []);

/** Read file ids from a request body. */
export function fileIds(v: unknown): string[] {
  const ids = idsOf(v);
  if (ids.length > MAX_CHAT_FILES) throw new HttpError(BAD_REQUEST, `You can attach up to ${MAX_CHAT_FILES} files to one message.`);
  return ids;
}

/** Where each file stands: still being read, ready or failed. */
export async function fileStates(orgId: string, userId: string, ids: string[]): Promise<ChatFileState[]> {
  return withOrg(orgId, async (db) => {
    const out: ChatFileState[] = [];
    for (const id of ids) {
      const d = await requireDoc(db, userId, id, "see");
      out.push({ id: d.id, name: d.filename, vaultId: d.vault_id, status: d.status });
    }
    return out;
  });
}

/** Files sent with a message, checked: the person can open each one and its text is ready. */
export async function readyFiles(orgId: string, userId: string, ids: string[]): Promise<ChatFile[]> {
  const files = await fileStates(orgId, userId, ids);
  const waiting = files.find((f) => f.status !== "ready");
  if (waiting) throw new HttpError(CONFLICT, waiting.status === "failed" ? `${waiting.name} could not be read. Please remove it and try another copy.` : `${waiting.name} is still being read. Please try again in a moment.`);
  return files.map(({ id, name, vaultId }) => ({ id, name, vaultId }));
}

/** Every file attached so far in a thread that the person can still open. */
export async function threadFiles(orgId: string, userId: string, chatId: string): Promise<ChatFile[]> {
  return withOrg(orgId, async (db) => {
    const r = await db.query<{ id: string }>(
      `SELECT f->>'id' AS id FROM messages m, jsonb_array_elements(COALESCE(m.notes->'files', '[]'::jsonb)) f
        WHERE m.chat_id = $1 AND m.role = 'user' GROUP BY 1 ORDER BY min(m.created_at)`,
      [chatId],
    );
    const out: ChatFile[] = [];
    for (const { id } of r.rows) {
      const d = await documentAccess(db, userId, id);
      if (d?.access.see && d.doc.status === "ready") out.push({ id, name: d.doc.filename, vaultId: d.doc.vault_id });
    }
    return out;
  });
}
