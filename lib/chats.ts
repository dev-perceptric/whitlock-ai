import "server-only";
import { isUuid, withOrg } from "./db";
import { audit } from "./audit";
import { streamChat, type ChatMode, type ChatTurn, type Source } from "./ai";
import { findSources, getVault } from "./vaults";
import { HttpError } from "./http";

const HISTORY_TURNS = 20;

export async function getChat(orgId: string, userId: string, chatId: string) {
  if (!isUuid(chatId)) return null;
  return withOrg(orgId, async (db) => {
    const c = await db.query<{ id: string; title: string; vault_id: string | null; vault_name: string | null; created_at: Date }>(
      `SELECT c.id, c.title, c.vault_id, v.name AS vault_name, c.created_at
         FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
        WHERE c.id = $1 AND c.user_id = $2`,
      [chatId, userId],
    );
    if (!c.rows.length) return null;
    const m = await db.query<{ id: string; role: "user" | "assistant"; content: string; sources: Source[]; created_at: Date }>(
      "SELECT id, role, content, sources, created_at FROM messages WHERE chat_id = $1 ORDER BY created_at, id",
      [chatId],
    );
    return { chat: c.rows[0], messages: m.rows };
  });
}

export async function createChat(orgId: string, userId: string, vaultId: string | null, firstMessage: string) {
  const title = firstMessage.replace(/\s+/g, " ").trim().slice(0, 80);
  return withOrg(orgId, async (db) => {
    if (vaultId && !(await getVault(db, vaultId))) throw new HttpError(404, "Vault not found.");
    const r = await db.query<{ id: string }>(
      "INSERT INTO chats (org_id, user_id, vault_id, title) VALUES ($1, $2, $3, $4) RETURNING id",
      [orgId, userId, vaultId, title],
    );
    await audit(db, orgId, userId, "chat.created", title, { chatId: r.rows[0].id, vaultId });
    return r.rows[0].id;
  });
}

export type ChatEvent =
  | { type: "status"; text: string }
  | { type: "files"; files: { documentId: string; filename: string }[] }
  | { type: "delta"; text: string }
  | { type: "done"; sources: Source[] }
  | { type: "error"; error: string };

/**
 * Save the user's message, stream the AI answer (with Vault passages if the
 * chat has a Vault), then save the answer. Events go to `emit` as they happen.
 */
export async function streamMessage(
  orgId: string,
  userId: string,
  chatId: string,
  text: string,
  mode: ChatMode,
  emit: (e: ChatEvent) => void,
) {
  const data = await getChat(orgId, userId, chatId);
  if (!data) throw new HttpError(404, "Chat not found.");

  const history: ChatTurn[] = data.messages.slice(-HISTORY_TURNS).map((m) => ({ role: m.role, content: m.content }));
  // The API needs the history to start with a user turn.
  while (history.length && history[0].role !== "user") history.shift();

  await withOrg(orgId, (db) =>
    db.query("INSERT INTO messages (org_id, chat_id, role, content) VALUES ($1, $2, 'user', $3)", [orgId, chatId, text]),
  );

  const vaultId = data.chat.vault_id;
  let sources: Source[] | null = null;
  if (vaultId) {
    emit({ type: "status", text: `Searching ${data.chat.vault_name ?? "the Vault"}` });
    sources = await withOrg(orgId, (db) => findSources(db, vaultId, text));
    const files = new Map<string, string>();
    for (const s of sources) files.set(s.documentId, s.filename);
    emit({ type: "files", files: Array.from(files, ([documentId, filename]) => ({ documentId, filename })) });
  }
  emit({ type: "status", text: mode === "draft" ? "Drafting" : "Writing the answer" });

  const answer = await streamChat(history, text, sources, mode, (delta) => emit({ type: "delta", text: delta }));
  // Keep only the sources the answer actually cites.
  const cited = new Set(Array.from(answer.matchAll(/\[(\d{1,3})\]/g), (m) => Number(m[1])));
  const usedSources = (sources ?? []).filter((s) => cited.has(s.n));

  await withOrg(orgId, async (db) => {
    await db.query(
      "INSERT INTO messages (org_id, chat_id, role, content, sources) VALUES ($1, $2, 'assistant', $3, $4)",
      [orgId, chatId, answer, JSON.stringify(usedSources)],
    );
    await db.query("UPDATE chats SET updated_at = now() WHERE id = $1", [chatId]);
    await audit(db, orgId, userId, "chat.message", data.chat.title, { chatId, vaultId, mode, sources: usedSources.length });
  });
  emit({ type: "done", sources: usedSources });
}
