import "server-only";
import { ruleStats, sortByChoices } from "./playbook-choices";
import { fullReview, pickPlaybook, saveFullReview, type FullReview } from "./full-review";
import crypto from "node:crypto";
import { query, withOrg } from "./db";
import { audit } from "./audit";
import { requireVault, visibleVaultSql } from "./access";
import { hashToken } from "./passwords";
import { BAD_REQUEST, HttpError, NOT_FOUND, str } from "./errors";
import { AiError, streamChat, type Source } from "./ai";
import { findSources, queryVector } from "./vaults";
import { planRedline, type PlannedEdit } from "./redline";
import type { Role } from "./roles";
import { ensureLibrary } from "./library";
import { getPlaybook, listPlaybooks, type RuleResult } from "./playbooks";
import { reviewDocument } from "./playbook-ai";
import { isUuid } from "./db";

// The Word add-in signs in through an Office dialog and then calls the API with a bearer token.

const TOKEN_BYTES = 32;
const HOUR_MS = 3_600_000;
/** A Word sign-in lasts one working day and a bit. */
export const TOKEN_HOURS = 12;
const BAD_GATEWAY = 502;
const UNAUTHORIZED = 401;
const USER_AGENT_MAX = 300;

/** Most text read from the Word document in one request. */
export const MAX_DOC_CHARS = 150_000;
const PIECE_CHARS = 4_000;
const FILENAME_MAX = 200;
const QUESTION_MAX = 4_000;
const NO_OP = () => {};

export type AddinContext = {
  user: { id: string; email: string; name: string };
  org: { id: string; name: string };
  role: Role;
  tokenHash: string;
};

/** Make a token for the signed-in user's current firm. Only its hash is stored. */
export async function issueToken(userId: string, orgId: string, opts: { mfaOk?: boolean; sso?: boolean; userAgent?: string } = {}): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  const expiresAt = new Date(Date.now() + TOKEN_HOURS * HOUR_MS);
  await query("INSERT INTO addin_tokens (token_hash, user_id, org_id, expires_at, mfa_ok, user_agent, sso) VALUES ($1, $2, $3, $4, $5, $6, $7)", [
    hashToken(token),
    userId,
    orgId,
    expiresAt,
    Boolean(opts.mfaOk),
    (opts.userAgent ?? "").slice(0, USER_AGENT_MAX),
    Boolean(opts.sso),
  ]);
  await query("DELETE FROM addin_tokens WHERE expires_at < now()");
  return { token, expiresAt };
}

/** Read "Authorization: Bearer <token>". Membership is checked every time, so removing someone works at once. */
export async function addinContext(req: Request): Promise<AddinContext> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) throw new HttpError(UNAUTHORIZED, "Sign in to Whitlock.");
  const hash = hashToken(token);
  const rows = await query<{ user_id: string; email: string; name: string; org_id: string; org_name: string; role: Role; blocked: boolean; needs_sso: boolean }>(
    `SELECT t.user_id, u.email, u.name, t.org_id, o.name AS org_name, m.role, (o.require_mfa AND NOT t.mfa_ok) AS blocked,
            (o.require_sso AND NOT t.sso AND o.break_glass_user IS DISTINCT FROM t.user_id) AS needs_sso
       FROM addin_tokens t
       JOIN users u ON u.id = t.user_id
       JOIN organizations o ON o.id = t.org_id
       JOIN memberships m ON m.org_id = t.org_id AND m.user_id = t.user_id
      WHERE t.token_hash = $1 AND t.expires_at > now()`,
    [hash],
  );
  const r = rows[0];
  if (!r) throw new HttpError(UNAUTHORIZED, "Your Word sign-in has ended. Sign in again.");
  if (r.needs_sso) throw new HttpError(UNAUTHORIZED, "Your firm signs in with single sign-on. Sign in again.");
  if (r.blocked) throw new HttpError(UNAUTHORIZED, "Your firm requires two-step sign-in. Sign in again with your code.");
  await query("UPDATE addin_tokens SET last_used_at = now() WHERE token_hash = $1", [hash]);
  return { user: { id: r.user_id, email: r.email, name: r.name }, org: { id: r.org_id, name: r.org_name }, role: r.role, tokenHash: hash };
}

export async function revokeToken(tokenHash: string): Promise<void> {
  await query("DELETE FROM addin_tokens WHERE token_hash = $1", [tokenHash]);
}

/** What the task pane needs at start: who you are, Vaults you can see, and Library prompts. */
export async function addinHome(ctx: AddinContext) {
  await ensureLibrary(ctx.org.id);
  return withOrg(ctx.org.id, async (db) => {
    const vaults = await db.query<{ id: string; name: string }>(`SELECT v.id, v.name FROM vaults v WHERE ${visibleVaultSql("v", "$1")} ORDER BY v.name`, [ctx.user.id]);
    const prompts = await db.query<{ id: string; title: string; prompt: string }>("SELECT id, title, prompt FROM saved_prompts ORDER BY title");
    const playbooks = (await listPlaybooks(db)).map((p) => ({ id: p.id, name: p.name }));
    return { user: ctx.user, org: ctx.org, vaults: vaults.rows, prompts: prompts.rows, playbooks };
  });
}

/** The Word text, and a note for the person when it was too long to read whole. */
function docText(value: unknown): { text: string; notice: string } {
  const all = typeof value === "string" ? value : "";
  const read = MAX_DOC_CHARS.toLocaleString("en-US");
  const notice = all.length > MAX_DOC_CHARS ? `This text is very long. Whitlock read the first ${read} characters of ${all.length.toLocaleString("en-US")}. Select a later part to ask about the rest.` : "";
  return { text: all.slice(0, MAX_DOC_CHARS), notice };
}

/** The request with a note for the AI about text it does not have, so it does not say something is missing when it was not read. */
export const withNotice = (request: string, notice: string) =>
  notice ? `${request}\n\nNote from Whitlock: ${notice} Don't say something is missing without adding that this part was not read.` : request;

/** Split the Word text into numbered sources so the answer can cite them. */
function wordSources(text: string, label: string): Source[] {
  const count = text.trim() ? Math.ceil(text.length / PIECE_CHARS) : 0;
  const pieces = Array.from({ length: count }, (_, i) => text.slice(i * PIECE_CHARS, (i + 1) * PIECE_CHARS));
  return pieces.map((piece, i) => ({ n: i + 1, documentId: "", vaultId: "", filename: label, page: i + 1, text: piece, whole: true }));
}

async function answer(...args: Parameters<typeof streamChat>): Promise<string> {
  try {
    return await streamChat(...args);
  } catch (err) {
    if (err instanceof AiError) throw new HttpError(BAD_GATEWAY, err.message);
    throw err;
  }
}

export type WordAnswer = { answer: string; sources: { n: number; filename: string; page: number; text: string; documentId: string; vaultId: string }[]; notice: string };

/** Ask about the selection or the whole document, and optionally a Vault too. */
export async function askInWord(ctx: AddinContext, body: Record<string, unknown>): Promise<WordAnswer> {
  const question = str(body.question, "Question", QUESTION_MAX);
  const { text, notice } = docText(body.text);
  const scope = body.scope === "selection" ? "Selected text" : "This Word document";
  const vaultId = typeof body.vaultId === "string" && body.vaultId ? body.vaultId : null;
  const local = wordSources(text, scope);
  const vector = vaultId ? await queryVector(question) : null;
  const fromVault = vaultId
    ? await withOrg(ctx.org.id, async (db) => {
        await requireVault(db, ctx.user.id, vaultId, "see");
        return findSources(db, vaultId, question, [], vector);
      })
    : [];
  const sources = [...local, ...fromVault.map((s, i) => ({ ...s, n: local.length + i + 1 }))];
  if (!sources.length) throw new HttpError(BAD_REQUEST, "The document is empty. Select some text or pick a Vault.");
  const reply = await answer([], withNotice(question, notice), sources, "ask", NO_OP);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "word.asked", question.slice(0, QUESTION_MAX), { vaultId, scope }));
  return { answer: reply, sources: sources.map(({ n, filename, page, text: t, documentId, vaultId: v }) => ({ n, filename, page, text: t, documentId, vaultId: v })), notice };
}

/** Plan tracked-change edits for the document's paragraphs. Word applies them in the task pane. */
export async function redlineInWord(ctx: AddinContext, body: Record<string, unknown>): Promise<PlannedEdit[]> {
  const instructions = str(body.instructions, "Instructions", QUESTION_MAX);
  const paragraphs = Array.isArray(body.paragraphs) ? body.paragraphs.filter((p): p is string => typeof p === "string") : [];
  if (!paragraphs.some((p) => p.trim())) throw new HttpError(BAD_REQUEST, "The document is empty.");
  const edits = await planRedline(instructions, "Word document", paragraphs);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "word.redlined", instructions.slice(0, QUESTION_MAX), { edits: edits.length }));
  return edits;
}

/** Write a draft to insert at the cursor. The selection, if any, is given as context. */
export async function draftInWord(ctx: AddinContext, body: Record<string, unknown>): Promise<{ draft: string; notice: string }> {
  const request = str(body.request, "Request", QUESTION_MAX);
  const { text, notice } = docText(body.text);
  const sources = text.trim() ? wordSources(text, "Selected text") : null;
  const draft = await answer([], withNotice(request, notice), sources, "draft", NO_OP);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "word.drafted", request.slice(0, QUESTION_MAX), {}));
  return { draft, notice };
}

/** Check the open Word document against a playbook. The task pane applies the fixes as tracked changes. */
export async function playbookInWord(ctx: AddinContext, body: Record<string, unknown>): Promise<RuleResult[]> {
  if (!isUuid(body.playbookId)) throw new HttpError(BAD_REQUEST, "Pick a playbook.");
  const paragraphs = Array.isArray(body.paragraphs) ? body.paragraphs.filter((p): p is string => typeof p === "string") : [];
  if (!paragraphs.some((p) => p.trim())) throw new HttpError(BAD_REQUEST, "The document is empty.");
  const playbookId = body.playbookId;
  const pb = await withOrg(ctx.org.id, (db) => getPlaybook(db, playbookId));
  if (!pb) throw new HttpError(NOT_FOUND, "Playbook not found.");
  const found = await reviewDocument(pb.rules.map((r) => ({ ...r, id: r.id ?? "" })), "Word document", paragraphs);
  const results = sortByChoices(found, await withOrg(ctx.org.id, (db) => ruleStats(db, pb.id)));
  const fails = results.filter((r) => r.status === "fails" || r.status === "missing").length;
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "word.playbook", pb.name, { playbookId: pb.id, fails }));
  return results;
}

/** Full review of the open Word document. The playbook is the one picked, or the one for the file's type. */
export async function reviewInWord(ctx: AddinContext, body: Record<string, unknown>): Promise<FullReview & { reviewId: string }> {
  const paragraphs = Array.isArray(body.paragraphs) ? body.paragraphs.filter((p): p is string => typeof p === "string") : [];
  if (!paragraphs.some((p) => p.trim())) throw new HttpError(BAD_REQUEST, "The document is empty.");
  const filename = typeof body.filename === "string" && body.filename.trim() ? body.filename.trim().slice(0, FILENAME_MAX) : "Word document";
  const pb = await withOrg(ctx.org.id, (db) => pickPlaybook(db, isUuid(body.playbookId) ? body.playbookId : null, "", filename));
  const review = await fullReview(paragraphs, filename, pb, () => (pb ? withOrg(ctx.org.id, (db) => ruleStats(db, pb.id)) : Promise.resolve({})));
  const reviewId = await withOrg(ctx.org.id, async (db) => {
    const rid = await saveFullReview(db, ctx.org.id, ctx.user.id, { id: null, filename }, review);
    await audit(db, ctx.org.id, ctx.user.id, "word.review", filename, { reviewId: rid, issues: review.issues.length, playbookId: pb?.id ?? null });
    return rid;
  });
  return { reviewId, ...review };
}
