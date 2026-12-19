import "server-only";
import { isUuid, withOrg } from "./db";
import { audit } from "./audit";
import { answerChat, type ChatTurn, type Source } from "./ai";
import { findSources, getVault } from "./vaults";
import { HttpError } from "./http";

const HISTORY_TURNS = 20;

export async function getChat(orgId: string, userId: string, chatId: string) {
  if (!isUuid(chatId)) return null;
  return withOrg(orgId, async (db) => {
    const c = await db.query<{ id: string; title: string; vault_id: string | null; vault_name: string | null }>(
      `SELECT c.id, c.title, c.vault_id, v.name AS vault_name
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
  const title = firstMessage.replace(/\s+/g, " ").slice(0, 80);
  return withOrg(orgId, async (db) => {
    if (vaultId && !(await getVault(db, vaultId))) throw new HttpError(404, "Vault not found.");
    const r = await db.query<{ id: string }>(
      "INSERT INTO chats (org_id, user_id, vault_id, title) VALUES ($1, $2, $3, $4) RETURNING id",
      [orgId, userId, vaultId, title],
    );
    return r.rows[0].id;
  });
}

/** Save the user's message, ask the AI (with Vault passages if the chat has a Vault), save the answer. */
export async function sendMessage(orgId: string, userId: string, chatId: string, text: string) {
  const data = await getChat(orgId, userId, chatId);
  if (!data) throw new HttpError(404, "Chat not found.");

  const history: ChatTurn[] = data.messages.slice(-HISTORY_TURNS).map((m) => ({ role: m.role, content: m.content }));
  // The API needs the history to start with a user turn.
  while (history.length && history[0].role !== "user") history.shift();

  const vaultId = data.chat.vault_id;
  const sources = vaultId ? await withOrg(orgId, (db) => findSources(db, vaultId, text)) : null;

  await withOrg(orgId, (db) =>
    db.query("INSERT INTO messages (org_id, chat_id, role, content) VALUES ($1, $2, 'user', $3)", [orgId, chatId, text]),
  );

  const answer = await answerChat(history, text, sources);
  // Keep only the sources the answer actually cites.
  const cited = new Set(Array.from(answer.matchAll(/\[(\d{1,3})\]/g), (m) => Number(m[1])));
  const usedSources = (sources ?? []).filter((s) => cited.has(s.n));

  await withOrg(orgId, async (db) => {
    await db.query(
      "INSERT INTO messages (org_id, chat_id, role, content, sources) VALUES ($1, $2, 'assistant', $3, $4)",
      [orgId, chatId, answer, JSON.stringify(usedSources)],
    );
    await db.query("UPDATE chats SET updated_at = now() WHERE id = $1", [chatId]);
    await audit(db, orgId, userId, "chat.message", data.chat.title, { chatId, vaultId, sources: usedSources.length });
  });
}
