import "server-only";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { streamChat, type ChatMode, type ChatTurn, type Source, type Speed } from "./ai";
import { withSections } from "./source-sections";
import { mentionsClauses, runAgent, storedSources, type AgentResult, type AgentStep } from "./agent";
import { findSources, getVault, inReachSql, queryVector, WHOLE_VAULT_CHARS } from "./vaults";
import { canSeeVault, isWalled, logWallBlock } from "./access";
import { outsideAllowed } from "./orgs";
import { mentionsApp, searchAppsFor } from "./nango-search";
import { anySource, OUTSIDE, pickSources, type OutsideSources } from "./sources";
import { BAD_REQUEST, HttpError, notFound } from "./errors";
import { askText, cardNote, carrySources, checkQuotes, citedNumbers, MAX_QUOTE_CHARS, saidSoFar, tidyCitations, type AnswerNotes, type ChatFile } from "./chat-answer";
import { readyFiles, threadFiles } from "./chat-files";
import { suggestTitle } from "./chat-title";
import { endRun, startRun } from "./chat-runs";
import { asksForWork } from "./chat-work-words";
import { listPlaybooks } from "./playbooks";
import { inScope } from "./usage";
import { addMemory, MEMORY_MAX_CHARS, rememberCommand } from "./firm-profile";

const HISTORY_TURNS = 20;
// The quick path (one search, one answer) is fine for a small Vault. Bigger
// Vaults and questions about many files go to the agent.
const QUICK_MAX_DOCS = 3;
// Words that mean the question covers many files. Matches "compare the leases" and "list every NDA"; rejects "what is the term".
// Test: https://regex101.com/?flavor=javascript&flags=i&regex=%5Cb%28compare%7Ccomparison%7Call%7Cevery%7Ceach%7Cwhich%7Clist%7Cacross%7Cdifferences%3F%29%5Cb&testString=compare%20the%20leases%0Alist%20every%20NDA%0Awhat%20is%20the%20term
const MANY_FILES_RE = /\b(compare|comparison|all|every|each|which|list|across|differences?)\b/i;
// Runs of whitespace. Matches "  \n "; rejects "a".
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5Cs%2B&testString=a%20%20%0A%20b
const SPACES_RE = /\s+/g;
const TITLE_CHARS = 80;
/** Playbooks named to the AI in one chat. */
const MAX_PLAYBOOKS = 40;
/** A question this short is already a good title. */
const SHORT_QUESTION = 60;

export type ChatSources = OutsideSources;

/** Keep only the sources an answer actually cites. */
export function citedOnly(answer: string, sources: Source[]): Source[] {
  const cited = citedNumbers(answer, sources);
  return sources.filter((s) => cited.has(s.n));
}

/** Read the outside sources from a request body. Anything else counts as off. */
export const parseSources = pickSources;

export type ChatRow = {
  id: string;
  title: string;
  user_id: string;
  vault_id: string | null;
  vault_name: string | null;
  matter_id: string | null;
  created_at: Date;
  shared: boolean;
  sources: ChatSources;
};

export type MessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** The person's own version of the answer, from the document panel. */
  edited: string | null;
  sources: Source[];
  steps: AgentStep[];
  notes: AnswerNotes;
  mode: ChatMode;
  created_at: Date;
};

async function loadChat(db: Db, chatId: string): Promise<{ chat: ChatRow; messages: MessageRow[] } | null> {
  const c = await db.query<ChatRow>(
    `SELECT c.id, c.title, c.user_id, c.vault_id, v.name AS vault_name, c.matter_id, c.created_at, c.shared, c.sources
       FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
      WHERE c.id = $1`,
    [chatId],
  );
  if (!c.rows.length) return null;
  const m = await db.query<MessageRow>(
    "SELECT id, role, content, edited, sources, steps, notes, mode, created_at FROM messages WHERE chat_id = $1 ORDER BY created_at, id",
    [chatId],
  );
  return { chat: c.rows[0], messages: m.rows };
}

/** True (and logged) when a wall blocks the user from the thread's matter. */
async function blockedByWall(db: Db, userId: string, chat: ChatRow): Promise<boolean> {
  if (!(await isWalled(db, userId, chat.matter_id))) return false;
  await logWallBlock(db, userId, chat.title, { chatId: chat.id, matterId: chat.matter_id });
  return true;
}

/** The signed-in user's own thread. */
export async function getChat(orgId: string, userId: string, chatId: string) {
  if (!isUuid(chatId)) return null;
  return withOrg(orgId, async (db) => {
    const data = await loadChat(db, chatId);
    if (!data || data.chat.user_id !== userId) return null;
    return (await blockedByWall(db, userId, data.chat)) ? null : data;
  });
}

/** A thread someone shared with the firm. Read-only, and only if the reader can see its Vault. */
export async function getSharedChat(orgId: string, userId: string, chatId: string) {
  if (!isUuid(chatId)) return null;
  return withOrg(orgId, async (db) => {
    const data = await loadChat(db, chatId);
    if (!data) return null;
    if (await blockedByWall(db, userId, data.chat)) return null;
    if (data.chat.user_id === userId) return data;
    if (!data.chat.shared) return null;
    if (data.chat.vault_id && !(await canSeeVault(db, userId, data.chat.vault_id))) return null;
    return data;
  });
}

const cleanTitle = (s: string) => s.replace(SPACES_RE, " ").trim().slice(0, TITLE_CHARS);

/** Give a thread a new name. Only its owner can. */
export async function renameChat(orgId: string, userId: string, chatId: string, name: string): Promise<string> {
  const title = cleanTitle(name);
  if (!title) throw new HttpError(BAD_REQUEST, "Please give the thread a name.");
  if (!isUuid(chatId)) throw notFound("Chat");
  return withOrg(orgId, async (db) => {
    const r = await db.query("UPDATE chats SET title = $3 WHERE id = $1 AND user_id = $2 RETURNING 1", [chatId, userId, title]);
    if (!r.rows.length) throw notFound("Chat");
    await audit(db, orgId, userId, "chat.renamed", title, { chatId });
    return title;
  });
}

/** Save the person's own version of an answer, or go back to the answer as written (null). Only the thread's owner can. */
export async function saveDraft(orgId: string, userId: string, chatId: string, messageId: string, text: string | null): Promise<void> {
  const data = await getChat(orgId, userId, chatId);
  const message = data?.messages.find((m) => m.id === messageId && m.role === "assistant");
  if (!data || !message) throw notFound("Draft");
  await withOrg(orgId, async (db) => {
    await db.query("UPDATE messages SET edited = $2 WHERE id = $1", [messageId, text]);
    // Saving happens every few seconds, so the log notes the first edit and going back, not each save.
    if ((message.edited === null) !== (text === null)) await audit(db, orgId, userId, text === null ? "draft.restored" : "draft.edited", data.chat.title, { chatId, messageId });
  });
}

export async function createChat(orgId: string, userId: string, vaultId: string | null, firstMessage: string, sources: ChatSources) {
  const title = cleanTitle(firstMessage);
  return withOrg(orgId, async (db) => {
    if (vaultId && !((await getVault(db, vaultId)) && (await canSeeVault(db, userId, vaultId)))) throw notFound("Vault");
    // A thread is filed under its Vault's matter.
    const m = vaultId ? await db.query<{ matter_id: string | null }>("SELECT matter_id FROM vaults WHERE id = $1", [vaultId]) : null;
    const r = await db.query<{ id: string }>(
      "INSERT INTO chats (org_id, user_id, vault_id, title, sources, matter_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [orgId, userId, vaultId, title, JSON.stringify({ vault: !!vaultId, ...sources }), m?.rows[0]?.matter_id ?? null],
    );
    await audit(db, orgId, userId, "chat.created", title, { chatId: r.rows[0].id, vaultId, ...sources });
    return r.rows[0].id;
  });
}

export type ChatEvent =
  | { type: "status"; text: string }
  | { type: "files"; files: { documentId: string; filename: string }[] }
  | { type: "step"; step: AgentStep }
  | { type: "delta"; text: string }
  | { type: "retract" }
  | { type: "done"; id: string; content: string; sources: Source[]; steps: AgentStep[]; notes: AnswerNotes }
  | { type: "title"; title: string }
  | { type: "error"; error: string };

async function shouldUseAgent(orgId: string, vaultId: string | null, docs: string[], question: string, sources: ChatSources): Promise<boolean> {
  if (anySource(sources)) return true;
  if (!vaultId && !docs.length) return false;
  if (MANY_FILES_RE.test(question) || asksForWork(question)) return true;
  const size = await withOrg(orgId, (db) =>
    db.query<{ docs: string; chars: string }>(
      `SELECT count(*) AS docs, COALESCE(SUM(char_count), 0) AS chars FROM documents WHERE ${inReachSql("vault_id", "id")} AND status = 'ready'`,
      [vaultId, docs],
    ),
  );
  return Number(size.rows[0].docs) > QUICK_MAX_DOCS || Number(size.rows[0].chars) > WHOLE_VAULT_CHARS;
}

/** One answer at a time per thread. Stop ends it early (see chat-runs). */
export async function streamMessage(...args: AnswerArgs): Promise<void> {
  const [orgId, , chatId] = args;
  const signal = startRun(chatId);
  try {
    await answerMessage(signal, ...args);
  } finally {
    endRun(chatId);
  }
  // A long first question gets a short name. The thread is free again while this runs.
  await nameThread(orgId, chatId, args[3], args[6]);
}

/** Sent with a question: file ids, and the part of an answer the person selected. */
export type AskExtra = { files?: string[]; quote?: string };

/** The facts saved with a question, after checking the person can open each file. */
export async function questionNotes(orgId: string, userId: string, extra: AskExtra): Promise<AnswerNotes> {
  const files = extra.files?.length ? await readyFiles(orgId, userId, extra.files) : [];
  const quote = extra.quote?.trim().slice(0, MAX_QUOTE_CHARS);
  return { ...(quote && { quote }), ...(files.length && { files }) };
}

type AnswerArgs = [orgId: string, userId: string, chatId: string, text: string, mode: ChatMode, requested: Partial<ChatSources> | null, emit: (e: ChatEvent) => void, speed?: Speed, extra?: AskExtra];

/** Replace the first question with a short title. Later questions, and a thread the person has renamed, ask for none. */
async function nameThread(orgId: string, chatId: string, question: string, emit: (e: ChatEvent) => void): Promise<void> {
  if (question.trim().length <= SHORT_QUESTION) return;
  const unnamed = await withOrg(orgId, async (db) => (await db.query("SELECT 1 FROM chats WHERE id = $1 AND title = $2", [chatId, cleanTitle(question)])).rows.length > 0);
  if (!unnamed) return;
  const title = await inScope({ chatId }, () => suggestTitle(question)).catch(() => "");
  if (!title) return;
  const saved = await withOrg(orgId, (db) => db.query("UPDATE chats SET title = $3 WHERE id = $1 AND title = $2 RETURNING 1", [chatId, cleanTitle(question), cleanTitle(title)]));
  if (saved.rows.length) emit({ type: "title", title: cleanTitle(title) });
}

/** Save a "remember ..." note. Returns what to tell the person when it was not saved as written. */
async function saveNote(db: Db, orgId: string, userId: string, note: string): Promise<string> {
  try {
    if (!(await addMemory(db, orgId, userId, note, "user"))) return "This wasn't saved to your memory, because memory is turned off.";
    return note.length > MEMORY_MAX_CHARS ? `A note can hold ${MEMORY_MAX_CHARS} characters, so only the first part was saved to your memory.` : "";
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    return `This wasn't saved to your memory. ${err.message}`;
  }
}

/**
 * Save the user's message, answer it (quick path or agent), then save the
 * answer. Events go to `emit` as they happen.
 */
async function answerMessage(signal: AbortSignal, ...[orgId, userId, chatId, text, mode, requested, emit, speed = "standard", extra = {}]: AnswerArgs) {
  const data = await getChat(orgId, userId, chatId);
  if (!data) throw notFound("Chat");
  const vaultId = data.chat.vault_id;
  if (vaultId && !(await withOrg(orgId, (db) => canSeeVault(db, userId, vaultId)))) throw notFound("Chat");

  const about = await questionNotes(orgId, userId, extra);

  // Outside sources: what the user picked, limited by the firm's settings.
  const firm = await outsideAllowed(orgId);
  const want = pickSources({ ...data.chat.sources, ...(requested ?? {}) });
  const sources = Object.fromEntries(OUTSIDE.map((k) => [k, firm[k] && want[k]])) as ChatSources;

  // Asking the same thing again after a failed answer: the question is already saved.
  const last = data.messages.at(-1);
  const again = last?.role === "user" && last.content === text;
  const before = again ? data.messages.slice(0, -1) : data.messages;
  const { history: recent, sources: earlier } = carrySources(before.slice(-HISTORY_TURNS).map((m) => ({ ...m, content: m.role === "user" ? askText(m.content, m.notes) : (m.edited ?? m.content) + cardNote(m.notes.cards) })));
  // The API needs the history to start with a user turn.
  const firstUser = recent.findIndex((t) => t.role === "user");
  // An answer stopped before its first word is empty, and the API refuses empty turns.
  const history = firstUser < 0 ? [] : recent.slice(firstUser).filter((t) => t.content.trim());

  // "Remember that ..." saves a note to the person's memory before the answer, so the answer can use it.
  const note = rememberCommand(text);
  const memory = await withOrg(orgId, async (db) => {
    const problem = note ? await saveNote(db, orgId, userId, note) : "";
    if (again) await db.query("UPDATE messages SET notes = notes || $2::jsonb WHERE id = $1", [last.id, JSON.stringify(about)]);
    else await db.query("INSERT INTO messages (org_id, chat_id, role, content, mode, notes) VALUES ($1, $2, 'user', $3, $4, $5)", [orgId, chatId, text, mode, JSON.stringify(about)]);
    await db.query("UPDATE chats SET sources = sources || $2::jsonb WHERE id = $1", [chatId, JSON.stringify(sources)]);
    return problem;
  });

  // Files attached now or earlier in the thread.
  const files = await threadFiles(orgId, userId, chatId);
  const question = askText(text, again ? { ...last.notes, ...about } : about) + (memory && `\n\n(Tell the user: ${memory})`);
  const said = saidSoFar(text, before.slice(-HISTORY_TURNS).map((m) => ({ ...m, content: m.edited ?? m.content })));
  const vault = vaultId ? { id: vaultId, name: data.chat.vault_name ?? "the Vault" } : null;
  // Connected apps (Notion, Confluence, Slack) are searched when the question names one.
  const apps = await searchAppsFor(orgId, userId);
  // The clause library is searched when the firm has saved clauses.
  const clauses = await withOrg(orgId, async (db) => (await db.query("SELECT 1 FROM clauses LIMIT 1")).rows.length > 0);
  const playbooks = (await withOrg(orgId, listPlaybooks)).slice(0, MAX_PLAYBOOKS);
  const result = await inScope({ chatId }, async () =>
    mentionsApp(text, apps) || (clauses && mentionsClauses(text)) || (await shouldUseAgent(orgId, vaultId, files.map((f) => f.id), text, sources))
      ? runAgent({ orgId, vault, files, worker: { userId, playbooks }, request: text, said, sources, apps, clauses, speed, history, question, mode, emit, signal, startSources: earlier, canAsk: mode === "ask" })
      : quickAnswer(orgId, vault, files, history, question, mode, emit, speed, earlier, signal, said),
  );

  // With no passages at all there are no numbers to tidy, only the AI's own words.
  const { content, sources: usedSources } = tidyCitations(result.answer, result.sources);
  const notes: AnswerNotes = {
    ...(signal.aborted && { stopped: true }),
    ...(memory && { memory }),
    ...(result.badQuotes?.length && { badQuotes: result.badQuotes }),
    ...(result.cards?.length && { cards: result.cards }),
    ...(result.choices?.length && { choices: result.choices }),
  };

  const id = await withOrg(orgId, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO messages (org_id, chat_id, role, content, sources, steps, mode, notes) VALUES ($1, $2, 'assistant', $3, $4, $5, $6, $7) RETURNING id",
      [orgId, chatId, content, JSON.stringify(usedSources), JSON.stringify(result.steps), mode, JSON.stringify(notes)],
    );
    await db.query("UPDATE chats SET updated_at = now() WHERE id = $1", [chatId]);
    await audit(db, orgId, userId, "chat.message", data.chat.title, {
      chatId,
      vaultId,
      mode,
      speed,
      agent: result.steps.length > 0,
      ...sources,
      sources: usedSources.length,
    });
    return r.rows[0].id;
  });
  emit({ type: "done", id, content, sources: usedSources, steps: result.steps, notes });
}

/** One search, one answer. Used for small Vaults and plain chats. */
async function quickAnswer(
  orgId: string,
  vault: { id: string; name: string } | null,
  attached: ChatFile[],
  history: ChatTurn[],
  text: string,
  mode: ChatMode,
  emit: (e: ChatEvent) => void,
  speed: Speed,
  earlier: Source[],
  signal: AbortSignal,
  said: string,
): Promise<AgentResult> {
  const vector = vault || attached.length ? await queryVector(text) : null;
  const fresh = vault || attached.length ? await withOrg(orgId, (db) => findSources(db, vault?.id ?? null, text, attached.map((f) => f.id), vector)) : null;
  // New passages are numbered after the ones earlier answers cited.
  const found = fresh?.map((s) => ({ ...s, n: s.n + earlier.length })) ?? null;
  if (found) {
    emit({ type: "status", text: vault ? `Searching ${vault.name}` : "Reading the attached files" });
    const files = new Map(found.map((s) => [s.documentId, s.filename]));
    emit({ type: "files", files: Array.from(files, ([documentId, filename]) => ({ documentId, filename })) });
  }
  emit({ type: "status", text: mode === "draft" ? "Drafting" : "Writing the answer" });
  const answer = await streamChat(history, text, found, mode, (delta) => emit({ type: "delta", text: delta }), speed, { earlier, signal });
  const checked = checkQuotes(answer, [...earlier, ...(found ?? [])], said);
  return { answer, sources: await withSections(orgId, storedSources(checked.sources)), steps: [], badQuotes: checked.bad };
}
