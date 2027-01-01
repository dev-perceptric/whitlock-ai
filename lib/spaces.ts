import "server-only";
import crypto from "node:crypto";
import { isUuid, query, withOrg, type Db } from "./db";
import { requireDoc, requireMatter } from "./access";
import { BAD_REQUEST, HttpError, notFound, str } from "./errors";
import { hashToken, normalizeEmail } from "./passwords";
import { queryVector, searchChunks } from "./vaults";
import type { Source } from "./ai";
import { matchSql, searchWords } from "./search-words";

/** One day in milliseconds. */
const DAY_MS = 86_400_000;
export const INVITE_DAYS = 7;
export const GUEST_SESSION_DAYS = 30;
const TOKEN_BYTES = 32;
const NAME_MAX = 160;
const DESCRIPTION_MAX = 500;
const EMAIL_MAX = 200;
const QUESTION_MAX = 4000;
/** Shared files up to this size are sent whole; bigger sets are searched. */
const WHOLE_CHARS = 120_000;
const SEARCH_LIMIT = 24;
const MAX_SEARCH_WORDS = 30;
/** Words this long are searched without their last letters, which change with grammar. */
const LONG_WORD = 5;
const ENDING = 2;
/** A page view is logged at most once in this window. */
const VIEW_LOG_GAP_MS = 600_000; // ten minutes

export type SpaceRow = {
  id: string;
  matter_id: string;
  name: string;
  description: string;
  created_at: Date;
  matter_name: string;
  matter_status: "open" | "closed";
};

export type GuestContext = { guestId: string; orgId: string; spaceId: string; email: string; name: string };

export type ItemKind = "document" | "chat" | "draft";
export const ITEM_KINDS: ReadonlySet<string> = new Set(["document", "chat", "draft"]);

export function spaceInput(body: Record<string, unknown>): { name: string; description: string } {
  return {
    name: str(body.name, "Space name", NAME_MAX),
    description: str(body.description, "Description", DESCRIPTION_MAX, false),
  };
}

export function guestInput(body: Record<string, unknown>): { email: string; name: string } {
  const email = normalizeEmail(str(body.email, "Email", EMAIL_MAX));
  // A simple email shape: something@something.tld. Matches "ana@client.com"; rejects "ana@client".
  // https://regex101.com/r/Xq1wN4/1
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(BAD_REQUEST, "Enter a valid email address.");
  return { email, name: str(body.name, "Name", NAME_MAX, false) };
}

export function questionInput(body: Record<string, unknown>): string {
  return str(body.question, "Question", QUESTION_MAX);
}

const SPACE_SELECT = `SELECT s.id, s.matter_id, s.name, s.description, s.created_at, m.name AS matter_name, m.status AS matter_status
  FROM spaces s JOIN matters m ON m.id = s.matter_id`;

/** The Space, for a firm member. 404 when it does not exist or the user is walled off its matter. */
export async function requireSpace(db: Db, userId: string, spaceId: string): Promise<SpaceRow> {
  const r = isUuid(spaceId) ? await db.query<SpaceRow>(`${SPACE_SELECT} WHERE s.id = $1`, [spaceId]) : null;
  const space = r?.rows[0];
  if (!space) throw notFound("Space");
  await requireMatter(db, userId, space.matter_id);
  return space;
}

/** Like requireSpace, and the matter must be open. */
export async function requireOpenSpace(db: Db, userId: string, spaceId: string): Promise<SpaceRow> {
  const space = await requireSpace(db, userId, spaceId);
  if (space.matter_status === "closed") throw new HttpError(BAD_REQUEST, "This matter is closed. Reopen it to change its Spaces.");
  return space;
}

export async function getSpace(db: Db, spaceId: string): Promise<SpaceRow | null> {
  return (await db.query<SpaceRow>(`${SPACE_SELECT} WHERE s.id = $1`, [spaceId])).rows[0] ?? null;
}

export async function listSpaces(db: Db, matterId: string) {
  return (
    await db.query<{ id: string; name: string; description: string; created_at: Date; items: number; guests: number }>(
      `SELECT s.id, s.name, s.description, s.created_at,
              (SELECT count(*)::int FROM space_items i WHERE i.space_id = s.id) AS items,
              (SELECT count(*)::int FROM space_guests g WHERE g.space_id = s.id AND g.status <> 'revoked') AS guests
         FROM spaces s WHERE s.matter_id = $1 ORDER BY s.created_at`,
      [matterId],
    )
  ).rows;
}

export async function logActivity(
  db: Db,
  orgId: string,
  spaceId: string,
  who: { guestId?: string; userId?: string },
  action: string,
  target = "",
): Promise<void> {
  await db.query("INSERT INTO space_activity (org_id, space_id, guest_id, user_id, action, target) VALUES ($1, $2, $3, $4, $5, $6)", [
    orgId,
    spaceId,
    who.guestId ?? null,
    who.userId ?? null,
    action,
    target.slice(0, NAME_MAX),
  ]);
}

// ---------------------------------------------------------------------------
// Invites and guest sign-in
// ---------------------------------------------------------------------------

/** Make a new one-time invite link token for the guest. Any older link stops working. */
export async function createInvite(orgId: string, spaceId: string, guestId: string): Promise<string> {
  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  const expires = new Date(Date.now() + INVITE_DAYS * DAY_MS);
  await query(
    `INSERT INTO guest_invites (token_hash, guest_id, org_id, space_id, expires_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (guest_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at, created_at = now()`,
    [hashToken(token), guestId, orgId, spaceId, expires],
  );
  return token;
}

type InviteRow = { guest_id: string; org_id: string; space_id: string; expires_at: Date };

/** What an invite link opens, without using it up. Null when the link is used, old or revoked. */
export async function peekInvite(token: string): Promise<{ spaceName: string; firmName: string; email: string } | null> {
  if (!token) return null;
  const invite = (await query<InviteRow>("SELECT guest_id, org_id, space_id, expires_at FROM guest_invites WHERE token_hash = $1", [hashToken(token)]))[0];
  if (!invite || invite.expires_at.getTime() < Date.now()) return null;
  return withOrg(invite.org_id, async (db) => {
    const r = await db.query<{ space: string; firm: string; email: string; status: string }>(
      `SELECT s.name AS space, o.name AS firm, g.email, g.status
         FROM space_guests g JOIN spaces s ON s.id = g.space_id JOIN organizations o ON o.id = g.org_id
        WHERE g.id = $1`,
      [invite.guest_id],
    );
    const row = r.rows[0];
    return row && row.status !== "revoked" ? { spaceName: row.space, firmName: row.firm, email: row.email } : null;
  });
}

/**
 * Use an invite link: the link is deleted (one time only) and a guest session is made.
 * Returns the session token and the Space, or null when the link is used, old or revoked.
 */
export async function redeemInvite(token: string): Promise<{ sessionToken: string; spaceId: string; expires: Date } | null> {
  if (!token) return null;
  const invite = (await query<InviteRow>("DELETE FROM guest_invites WHERE token_hash = $1 RETURNING guest_id, org_id, space_id, expires_at", [hashToken(token)]))[0];
  if (!invite || invite.expires_at.getTime() < Date.now()) return null;
  const ok = await withOrg(invite.org_id, async (db) => {
    const r = await db.query<{ email: string }>(
      "UPDATE space_guests SET status = 'active' WHERE id = $1 AND status <> 'revoked' RETURNING email",
      [invite.guest_id],
    );
    if (!r.rows.length) return false;
    await logActivity(db, invite.org_id, invite.space_id, { guestId: invite.guest_id }, "guest.joined", r.rows[0].email);
    return true;
  });
  if (!ok) return null;
  const sessionToken = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  const expires = new Date(Date.now() + GUEST_SESSION_DAYS * DAY_MS);
  await query("INSERT INTO guest_sessions (token_hash, guest_id, org_id, space_id, expires_at) VALUES ($1, $2, $3, $4, $5)", [
    hashToken(sessionToken),
    invite.guest_id,
    invite.org_id,
    invite.space_id,
    expires,
  ]);
  return { sessionToken, spaceId: invite.space_id, expires };
}

/** The guest behind a session token. Checked on every request, so a revoke works at once. */
export async function guestFromToken(token: string | undefined): Promise<GuestContext | null> {
  if (!token) return null;
  const s = (
    await query<{ guest_id: string; org_id: string; space_id: string }>(
      "SELECT guest_id, org_id, space_id FROM guest_sessions WHERE token_hash = $1 AND expires_at > now()",
      [hashToken(token)],
    )
  )[0];
  if (!s) return null;
  const g = await withOrg(s.org_id, async (db) => {
    const r = await db.query<{ email: string; name: string }>(
      "SELECT email, name FROM space_guests WHERE id = $1 AND space_id = $2 AND status = 'active'",
      [s.guest_id, s.space_id],
    );
    return r.rows[0] ?? null;
  });
  return g ? { guestId: s.guest_id, orgId: s.org_id, spaceId: s.space_id, email: g.email, name: g.name } : null;
}

/** Sign-ins made before each Space had its own cookie. */
const OLD_COOKIE = "wl_guest";
/** Each Space has its own guest cookie, so one browser can hold several Spaces at once. */
export const guestCookie = (spaceId: string) => `${OLD_COOKIE}_${spaceId}`;

/** The cookie that signs a guest in to one Space, and who they are. `read` gets a cookie by name. */
export async function guestSignIn(read: (name: string) => string | undefined, spaceId: string): Promise<{ cookie: string; token: string; guest: GuestContext } | null> {
  if (!isUuid(spaceId)) return null;
  const tries = await Promise.all(
    [guestCookie(spaceId), OLD_COOKIE].map(async (cookie) => {
      const token = read(cookie) ?? "";
      return { cookie, token, guest: await guestFromToken(token) };
    }),
  );
  const found = tries.find((t) => t.guest?.spaceId === spaceId);
  return found?.guest ? { ...found, guest: found.guest } : null;
}

export async function endGuestSession(token: string): Promise<void> {
  await query("DELETE FROM guest_sessions WHERE token_hash = $1", [hashToken(token)]);
}

/** Revoke a guest: their sessions and invite link stop working at once. */
export async function revokeGuest(db: Db, orgId: string, spaceId: string, guestId: string, userId: string): Promise<void> {
  if (!isUuid(guestId)) throw notFound("Guest");
  const r = await db.query<{ email: string }>(
    "UPDATE space_guests SET status = 'revoked' WHERE id = $1 AND space_id = $2 RETURNING email",
    [guestId, spaceId],
  );
  if (!r.rows.length) throw notFound("Guest");
  await query("DELETE FROM guest_sessions WHERE guest_id = $1", [guestId]);
  await query("DELETE FROM guest_invites WHERE guest_id = $1", [guestId]);
  await logActivity(db, orgId, spaceId, { userId }, "guest.revoked", r.rows[0].email);
}

/** Log a guest page view, at most once every few minutes. */
export async function noteGuestView(guest: GuestContext): Promise<void> {
  await withOrg(guest.orgId, async (db) => {
    const r = await db.query(
      "UPDATE space_guests SET last_seen_at = now() WHERE id = $1 AND (last_seen_at IS NULL OR last_seen_at < now() - $2 * interval '1 millisecond') RETURNING id",
      [guest.guestId, VIEW_LOG_GAP_MS],
    );
    if (r.rows.length) await logActivity(db, guest.orgId, guest.spaceId, { guestId: guest.guestId }, "guest.viewed");
  });
}

// ---------------------------------------------------------------------------
// Shared items
// ---------------------------------------------------------------------------

type ChatCheck = { user_id: string; shared: boolean; matter_id: string | null; title: string };

async function shareableChat(db: Db, userId: string, chatId: string, matterId: string): Promise<ChatCheck> {
  const r = isUuid(chatId) ? await db.query<ChatCheck>("SELECT user_id, shared, matter_id, title FROM chats WHERE id = $1", [chatId]) : null;
  const c = r?.rows[0];
  if (!c || (c.user_id !== userId && !c.shared)) throw notFound("Thread");
  if (c.matter_id !== matterId) throw new HttpError(BAD_REQUEST, "Only threads filed under this matter can go in its Spaces.");
  return c;
}

/** `content` and `thread` are copies of what is shared, so later edits and messages stay private. */
type AddPlan = { column: "document_id" | "chat_id" | "message_id"; label: string; content?: string; thread?: string };

/** What a thread says now, with the lawyer's own corrections. `chat` is the SQL for the thread's id, and `until` stops at a time. */
const threadSql = (chat: string, until = "") =>
  `COALESCE((SELECT jsonb_agg(jsonb_build_object('role', m.role, 'content', COALESCE(m.edited, m.content)) ORDER BY m.created_at)
               FROM messages m WHERE m.chat_id = ${chat}${until && ` AND m.created_at <= ${until}`}), '[]'::jsonb)`;

const ADDERS: Record<ItemKind, (db: Db, userId: string, id: string, matterId: string) => Promise<AddPlan>> = {
  document: async (db, userId, id, matterId) => {
    const doc = await requireDoc(db, userId, id, "see");
    const v = await db.query<{ matter_id: string | null }>("SELECT matter_id FROM vaults WHERE id = $1", [doc.vault_id]);
    if (v.rows[0]?.matter_id !== matterId) throw new HttpError(BAD_REQUEST, "Only files in this matter's Vaults can go in its Spaces.");
    return { column: "document_id", label: doc.filename };
  },
  chat: async (db, userId, id, matterId) => {
    const c = await shareableChat(db, userId, id, matterId);
    const r = await db.query<{ thread: unknown }>(`SELECT ${threadSql("$1")} AS thread`, [id]);
    return { column: "chat_id", label: c.title, thread: JSON.stringify(r.rows[0].thread) };
  },
  draft: async (db, userId, id, matterId) => {
    const r = isUuid(id)
      ? await db.query<{ chat_id: string; text: string }>("SELECT chat_id, COALESCE(edited, content) AS text FROM messages WHERE id = $1 AND role = 'assistant' AND mode = 'draft'", [id])
      : null;
    if (!r?.rows.length) throw notFound("Draft");
    const c = await shareableChat(db, userId, r.rows[0].chat_id, matterId);
    return { column: "message_id", label: `Draft in ${c.title}`, content: r.rows[0].text };
  },
};

/** Share a file, thread or draft into the Space. It must be filed under the Space's matter. */
export async function addItem(db: Db, orgId: string, userId: string, space: SpaceRow, kind: ItemKind, id: string): Promise<string> {
  const plan = await ADDERS[kind](db, userId, id, space.matter_id);
  const r = await db.query<{ id: string }>(
    `INSERT INTO space_items (org_id, space_id, kind, ${plan.column}, added_by, content, thread) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT DO NOTHING RETURNING id`,
    [orgId, space.id, kind, id, userId, plan.content ?? null, plan.thread ?? null],
  );
  if (r.rows.length) await logActivity(db, orgId, space.id, { userId }, `${kind}.shared`, plan.label);
  // Sharing a thread or draft again brings the copy in the Space up to date.
  else if (plan.content !== undefined || plan.thread !== undefined) {
    const u = await db.query(
      `UPDATE space_items SET content = $3, thread = $4::jsonb WHERE space_id = $1 AND ${plan.column} = $2
          AND (content IS DISTINCT FROM $3 OR thread IS DISTINCT FROM $4::jsonb) RETURNING 1`,
      [space.id, id, plan.content ?? null, plan.thread ?? null],
    );
    if (u.rows.length) await logActivity(db, orgId, space.id, { userId }, `${kind}.shared`, plan.label);
  }
  return r.rows[0]?.id ?? "";
}

export async function removeItem(db: Db, orgId: string, userId: string, spaceId: string, itemId: string): Promise<void> {
  if (!isUuid(itemId)) throw notFound("Item");
  const r = await db.query<{ kind: string }>("DELETE FROM space_items WHERE id = $1 AND space_id = $2 RETURNING kind", [itemId, spaceId]);
  if (!r.rows.length) throw notFound("Item");
  await logActivity(db, orgId, spaceId, { userId }, `${r.rows[0].kind}.removed`);
}

export type SharedDocument = { item_id: string; id: string; filename: string; page_count: number; size_bytes: number; status: string };
export type SharedChat = { item_id: string; id: string; title: string; messages: { role: string; content: string }[] };
export type SharedDraft = { item_id: string; id: string; title: string; content: string };

/** True in SQL when a shared item is still filed under its Space's matter. `matter` is the item's own matter column. */
const sameMatterSql = (matter: string) => `${matter} = (SELECT s.matter_id FROM spaces s WHERE s.id = i.space_id)`;

/** Everything shared into the Space. Guests see exactly this. */
export async function spaceItems(db: Db, spaceId: string) {
  const documents = await db.query<SharedDocument>(
    `SELECT i.id AS item_id, d.id, d.filename, d.page_count, d.size_bytes, d.status
       FROM space_items i JOIN documents d ON d.id = i.document_id JOIN vaults v ON v.id = d.vault_id
      WHERE i.space_id = $1 AND ${sameMatterSql("v.matter_id")} ORDER BY i.created_at`,
    [spaceId],
  );
  const chats = await db.query<SharedChat>(
    `SELECT i.id AS item_id, c.id, c.title, COALESCE(i.thread, ${threadSql("c.id", "i.created_at")}) AS messages
       FROM space_items i JOIN chats c ON c.id = i.chat_id
      WHERE i.space_id = $1 AND ${sameMatterSql("c.matter_id")} ORDER BY i.created_at`,
    [spaceId],
  );
  const drafts = await db.query<SharedDraft>(
    `SELECT i.id AS item_id, m.id, c.title, COALESCE(i.content, m.content) AS content
       FROM space_items i JOIN messages m ON m.id = i.message_id JOIN chats c ON c.id = m.chat_id
      WHERE i.space_id = $1 AND ${sameMatterSql("c.matter_id")} ORDER BY i.created_at`,
    [spaceId],
  );
  return { documents: documents.rows, chats: chats.rows, drafts: drafts.rows };
}

/** A shared file, for a guest. Null when it is not in their Space. */
export async function guestDocument(db: Db, spaceId: string, documentId: string) {
  if (!isUuid(documentId)) return null;
  const r = await db.query<{ id: string; filename: string; mime_type: string; storage_key: string }>(
    `SELECT d.id, d.filename, d.mime_type, d.storage_key
       FROM space_items i JOIN documents d ON d.id = i.document_id JOIN vaults v ON v.id = d.vault_id
      WHERE i.space_id = $1 AND ${sameMatterSql("v.matter_id")} AND i.document_id = $2`,
    [spaceId, documentId],
  );
  return r.rows[0] ?? null;
}

/** A shared draft, for a guest. Null when it is not in their Space. */
export async function guestDraft(db: Db, spaceId: string, messageId: string) {
  if (!isUuid(messageId)) return null;
  const r = await db.query<{ title: string; content: string; cited: number[] | null }>(
    `SELECT c.title, COALESCE(i.content, m.content) AS content, jsonb_path_query_array(m.sources, '$[*].n') AS cited FROM space_items i JOIN messages m ON m.id = i.message_id JOIN chats c ON c.id = m.chat_id
      WHERE i.space_id = $1 AND ${sameMatterSql("c.matter_id")} AND i.message_id = $2`,
    [spaceId, messageId],
  );
  return r.rows[0] ?? null;
}

/**
 * Parts of a question to look for inside the text, for writing the word search cannot split or stem.
 * Chinese, Japanese and Thai have no spaces, so each pair of characters is a part: "租金多少" gives "租金", "金多", "多少".
 * Other long words lose their last two letters, so "аренду" also finds "аренда".
 */
export function searchParts(question: string): string[] {
  // Runs of letters, marks and digits in any alphabet. Matches "租金" and "rent" in "租金? rent"; rejects "?".
  // https://regex101.com/?regex=%5B%5Cp%7BL%7D%5Cp%7BM%7D%5Cp%7BN%7D%5D%7B2%2C%7D&flags=gu
  const words = question.toLowerCase().match(/[\p{L}\p{M}\p{N}]{2,}/gu) ?? [];
  const parts = words.flatMap((w) => {
    const chars = Array.from(w);
    // Scripts written without spaces. Matches "租"; rejects "r" and "а".
    // https://regex101.com/?regex=%5B%5Cp%7BScript%3DHan%7D%5Cp%7BScript%3DHiragana%7D%5Cp%7BScript%3DKatakana%7D%5Cp%7BScript%3DThai%7D%5D&flags=u
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(w)) return chars.slice(1).map((c, i) => chars[i] + c);
    return [chars.length >= LONG_WORD ? chars.slice(0, -ENDING).join("") : w];
  });
  return Array.from(new Set(parts)).slice(0, MAX_SEARCH_WORDS);
}

/** True when the question has letters outside the Latin alphabet, such as Chinese, Arabic or Russian. */
// Matches "租" and "а"; rejects "é" and "7". https://regex101.com/?regex=%5B%5E%5Cp%7BScript%3DLatin%7D%5CP%7BL%7D%5D&flags=u
const otherAlphabet = (question: string) => /[^\p{Script=Latin}\P{L}]/u.test(question);

/** What a question means, for the search by meaning. Only a question in another alphabet needs it. */
export const guestVector = async (question: string) => (otherAlphabet(question) ? queryVector(question) : null);

type ChunkRow = { document_id: string; vault_id: string; filename: string; page_no: number; text: string };

/** Shared passages for a question the word search found nothing for: by parts of words, then by meaning, then the start of each file. */
async function anyAlphabet(db: Db, spaceId: string, question: string, vector: number[] | null): Promise<ChunkRow[]> {
  const from = `FROM chunks c JOIN documents d ON d.id = c.document_id JOIN space_items i ON i.document_id = d.id JOIN vaults v ON v.id = d.vault_id
     WHERE i.space_id = $1 AND ${sameMatterSql("v.matter_id")} AND d.status = 'ready'`;
  const select = "SELECT c.document_id, d.vault_id, d.filename, c.page_no, c.text";
  const byParts = await db.query<ChunkRow>(
    `SELECT document_id, vault_id, filename, page_no, text
       FROM (${select}, (SELECT count(*) FROM unnest($2::text[]) p WHERE strpos(lower(c.text), p) > 0) AS n ${from}) x
      WHERE n > 0 ORDER BY n DESC LIMIT $3`,
    [spaceId, searchParts(question), SEARCH_LIMIT],
  );
  if (byParts.rows.length) return byParts.rows;
  const docs = await db.query<{ document_id: string }>(`SELECT DISTINCT c.document_id ${from}`, [spaceId]);
  const byMeaning = await searchChunks(db, null, question, SEARCH_LIMIT, { docs: docs.rows.map((r) => r.document_id), vector });
  if (byMeaning.length) return byMeaning;
  return (await db.query<ChunkRow>(`${select} ${from} ORDER BY c.seq, d.filename LIMIT $2`, [spaceId, SEARCH_LIMIT])).rows;
}

/**
 * Sources for a guest question: only the files shared into the Space.
 * Small sets are sent whole; bigger ones are searched. `vector` comes from guestVector, worked out before the transaction.
 */
export async function guestSources(db: Db, spaceId: string, question: string, vector: number[] | null = null): Promise<Source[]> {
  const shared = `SELECT i.document_id FROM space_items i JOIN documents x ON x.id = i.document_id JOIN vaults v ON v.id = x.vault_id
                   WHERE i.space_id = $1 AND ${sameMatterSql("v.matter_id")}`;
  const size = await db.query<{ total: string }>(
    `SELECT COALESCE(SUM(length(c.text)), 0) AS total FROM chunks c WHERE c.document_id IN (${shared})`,
    [spaceId],
  );
  const whole = Number(size.rows[0].total) <= WHOLE_CHARS;
  const words = searchWords(question);
  if (!whole && !words.query && !words.pairs.length) return [];
  const match = matchSql(words, "$2", "$4");
  const rows = whole
    ? await db.query<ChunkRow>(
        `SELECT c.document_id, d.vault_id, d.filename, c.page_no, c.text
           FROM chunks c JOIN documents d ON d.id = c.document_id
          WHERE c.document_id IN (${shared}) AND d.status = 'ready'
          ORDER BY d.filename, c.seq`,
        [spaceId],
      )
    : await db.query<ChunkRow>(
        `SELECT c.document_id, d.vault_id, d.filename, c.page_no, c.text
           FROM chunks c JOIN documents d ON d.id = c.document_id
          WHERE c.document_id IN (${shared}) AND d.status = 'ready' AND ${match.where}
          ORDER BY ${match.rank} DESC LIMIT $3`,
        [spaceId, words.query, SEARCH_LIMIT, words.pairs],
      );
  const found = rows.rows.length || whole || !otherAlphabet(question) ? rows.rows : await anyAlphabet(db, spaceId, question, vector);
  return found.map((r, i) => ({ n: i + 1, documentId: r.document_id, vaultId: r.vault_id, filename: r.filename, page: r.page_no, text: r.text }));
}

export function uploadKey(orgId: string, uploadId: string): string {
  return `${orgId}/space-uploads/${uploadId}`;
}
