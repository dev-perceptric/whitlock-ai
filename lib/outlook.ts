import "server-only";
import crypto from "node:crypto";
import { requireVault } from "./access";
import { withNotice, type AddinContext } from "./addin";
import { AiError, streamChat, type ChatMode, type Source } from "./ai";
import { audit } from "./audit";
import { isUuid, query, withOrg } from "./db";
import { BAD_REQUEST, HttpError, str } from "./errors";
import { fullReview, getFullReview, pickPlaybook, saveFullReview, type FullReview, type SavedReview } from "./full-review";
import { mailText } from "./mail";
import { detectType, extractPages, MAIL_TYPES, MAX_UPLOAD_BYTES, readMail } from "./parse";
import { hashToken } from "./passwords";
import { ruleStats } from "./playbook-choices";
import { findSources, ingestBuffer, queryVector, type UploadResult } from "./vaults";

// The Outlook add-in: save an email and its attachments to a Vault, ask about it,
// draft a reply, and run a full review on an attached contract.

const MAX_ATTACHMENTS = 20;
const HEADER_MAX = 2_000;
const SUBJECT_MAX = 500;
const BODY_MAX = 200_000;
const QUESTION_MAX = 4_000;
const PIECE_CHARS = 4_000;
/** Base64 writes every 3 bytes as 4 characters. */
const BASE64_CHARS = 4;
const BASE64_BYTES = 3;
const BASE64_GROWTH = BASE64_CHARS / BASE64_BYTES;
const TOKEN_BYTES = 32;
const LINK_MINUTES = 60;
const MINUTE_MS = 60_000;
const BAD_GATEWAY = 502;
const NO_OP = () => {};

export type OutlookAttachment = { name: string; data: Buffer };
export type OutlookEmail = { subject: string; from: string; to: string; cc: string; date: string; body: string; attachments: OutlookAttachment[] };

const field = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
/** A header value on one line, so it cannot add headers of its own. */
const oneLine = (v: string) => v.split("\r").join(" ").split("\n").join(" ").trim();

function readAttachment(raw: unknown): OutlookAttachment | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const name = oneLine(field(a.name, SUBJECT_MAX));
  const content = typeof a.content === "string" ? a.content : "";
  if (!name || !content) return null;
  if (content.length > MAX_UPLOAD_BYTES * BASE64_GROWTH) throw new HttpError(BAD_REQUEST, `${name} is larger than 25 MB.`);
  return { name, data: Buffer.from(content, "base64") };
}

/** The open email as the task pane sends it. Attachments come as base64. */
export function emailInput(body: Record<string, unknown>): OutlookEmail {
  const e = (body.email && typeof body.email === "object" ? body.email : {}) as Record<string, unknown>;
  const list = Array.isArray(e.attachments) ? e.attachments : [];
  if (list.length > MAX_ATTACHMENTS) throw new HttpError(BAD_REQUEST, `At most ${MAX_ATTACHMENTS} attachments.`);
  if (typeof e.body === "string" && e.body.length > BODY_MAX) {
    throw new HttpError(BAD_REQUEST, "This email thread is too long to read here. Please download it, upload it to a Vault and ask there.");
  }
  const email = {
    subject: oneLine(field(e.subject, SUBJECT_MAX)),
    from: oneLine(field(e.from, HEADER_MAX)),
    to: oneLine(field(e.to, HEADER_MAX)),
    cc: oneLine(field(e.cc, HEADER_MAX)),
    date: oneLine(field(e.date, HEADER_MAX)),
    body: field(e.body, BODY_MAX),
    attachments: list.map(readAttachment).filter((a): a is OutlookAttachment => a !== null),
  };
  if (!email.subject && !email.body.trim() && !email.attachments.length) throw new HttpError(BAD_REQUEST, "Open an email first.");
  return email;
}

/** The email as a plain .eml file, so the Vault reads it like any saved email. */
export function toEml(e: OutlookEmail): Buffer {
  const headers = [
    `From: ${e.from}`,
    `To: ${e.to}`,
    e.cc && `Cc: ${e.cc}`,
    `Subject: ${e.subject}`,
    e.date && `Date: ${e.date}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
  ].filter(Boolean);
  return Buffer.from(`${headers.join("\r\n")}\r\n\r\n${e.body.split("\r\n").join("\n").split("\n").join("\r\n")}`, "utf8");
}

/** A file name for the email, from its subject. */
export function emailFilename(e: OutlookEmail): string {
  const safe = Array.from(e.subject || "Email")
    .map((c) => ('\\/:*?"<>|'.includes(c) || c.charCodeAt(0) < " ".charCodeAt(0) ? " " : c))
    .join("")
    .trim();
  return `${(safe || "Email").slice(0, SUBJECT_MAX - ".eml".length)}.eml`;
}

export type SavedEmail = { documentId: string | null; vaultId: string; files: UploadResult[] };

/** Save the email to a Vault, then each attachment as a file linked to it. */
export async function saveEmail(ctx: AddinContext, body: Record<string, unknown>): Promise<SavedEmail> {
  if (!isUuid(body.vaultId)) throw new HttpError(BAD_REQUEST, "Pick a Vault.");
  const vaultId = body.vaultId;
  const email = emailInput(body);
  await withOrg(ctx.org.id, (db) => requireVault(db, ctx.user.id, vaultId, "edit"));
  const base = { orgId: ctx.org.id, userId: ctx.user.id, vaultId };
  const main = await ingestBuffer({ ...base, filename: emailFilename(email), data: toEml(email) });
  if (!main.ok || !main.documentId) return { documentId: null, vaultId, files: [main] };
  const parentId = main.documentId;
  const files = await email.attachments.reduce<Promise<UploadResult[]>>(async (prev, a) => {
    const done = await prev;
    return [...done, await ingestBuffer({ ...base, filename: a.name, data: a.data, parentId })];
  }, Promise.resolve([]));
  await withOrg(ctx.org.id, (db) =>
    audit(db, ctx.org.id, ctx.user.id, "outlook.saved", email.subject || "(no subject)", { vaultId, documentId: parentId, attachments: files.length }),
  );
  return { documentId: parentId, vaultId, files: [{ ...main, attachments: undefined }, ...files] };
}

/** The text of one attachment, or "" for a file type Whitlock cannot read. */
export async function attachmentText(a: OutlookAttachment): Promise<string> {
  const mime = detectType(a.name);
  if (!mime || !a.data.length) return "";
  try {
    if (MAIL_TYPES.includes(mime)) return mailText(await readMail(a.name, a.data));
    return (await extractPages(a.data, mime)).join("\n");
  } catch {
    return "";
  }
}

function pieces(text: string, label: string): Omit<Source, "n">[] {
  const count = text.trim() ? Math.ceil(text.length / PIECE_CHARS) : 0;
  return Array.from({ length: count }, (_, i) => ({
    documentId: "",
    vaultId: "",
    filename: label,
    page: i + 1,
    text: text.slice(i * PIECE_CHARS, (i + 1) * PIECE_CHARS),
    whole: true,
  }));
}

/** The email, its attachments and, if picked, the matter's Vault, as numbered sources, and a note naming attachments with no text. */
async function emailSources(ctx: AddinContext, email: OutlookEmail, vaultId: string | null, question: string): Promise<{ sources: Source[]; notice: string }> {
  const head = mailText({ ...email, attachments: email.attachments.map((a) => ({ filename: a.name, data: a.data })) });
  const files = await Promise.all(email.attachments.map(async (a) => pieces(await attachmentText(a), a.name)));
  const vector = vaultId ? await queryVector(question) : null;
  const unread = email.attachments.filter((_, i) => !files[i].length).map((a) => a.name);
  const notice = unread.length ? `Whitlock couldn't read ${unread.join(", ")}. A scan, a picture or a file with a password has no text it can read here. Please check ${unread.length === 1 ? "it" : "them"} yourself.` : "";
  const fromVault = vaultId
    ? await withOrg(ctx.org.id, async (db) => {
        await requireVault(db, ctx.user.id, vaultId, "see");
        return findSources(db, vaultId, question, [], vector);
      })
    : [];
  const all = [...pieces(head, "This email"), ...files.flat(), ...fromVault];
  return { sources: all.map((s, i) => ({ ...s, n: i + 1 })), notice };
}

async function answer(question: string, sources: Source[], mode: ChatMode): Promise<string> {
  try {
    return await streamChat([], question, sources, mode, NO_OP);
  } catch (err) {
    if (err instanceof AiError) throw new HttpError(BAD_GATEWAY, err.message);
    throw err;
  }
}

const vaultOf = (body: Record<string, unknown>) => (isUuid(body.vaultId) ? body.vaultId : null);

export type EmailAnswer = { answer: string; sources: { n: number; filename: string; page: number; text: string; documentId: string; vaultId: string }[]; notice: string };

/** Ask about the email thread and its attachments, with the matter's Vault too if picked. */
export async function askEmail(ctx: AddinContext, body: Record<string, unknown>): Promise<EmailAnswer> {
  const question = str(body.question, "Question", QUESTION_MAX);
  const email = emailInput(body);
  const vaultId = vaultOf(body);
  const { sources, notice } = await emailSources(ctx, email, vaultId, question);
  const reply = await answer(withNotice(question, notice), sources, "ask");
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "outlook.asked", question, { vaultId, subject: email.subject }));
  return { answer: reply, sources: sources.map(({ n, filename, page, text, documentId, vaultId: v }) => ({ n, filename, page, text, documentId, vaultId: v })), notice };
}

const REPLY_ASK =
  "Draft a reply to the last message in this email thread, from me. Answer each question it asks, using the email, its attachments and the matter's files. " +
  "Write only the body of the reply: no subject line, and no notes before or after it.";

/** Draft a reply. Outlook opens it in its own reply window. */
export async function draftReply(ctx: AddinContext, body: Record<string, unknown>): Promise<{ draft: string; notice: string }> {
  const extra = str(body.instructions, "Instructions", QUESTION_MAX, false);
  const email = emailInput(body);
  const vaultId = vaultOf(body);
  const request = extra ? `${REPLY_ASK}\n\nAlso: ${extra}` : REPLY_ASK;
  const { sources, notice } = await emailSources(ctx, email, vaultId, `${email.subject}\n${extra}`);
  const draft = await answer(withNotice(request, notice), sources, "draft");
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "outlook.drafted", email.subject || "(no subject)", { vaultId }));
  return { draft, notice };
}

/** Split a file's text into paragraphs for the review. */
export function toParagraphs(text: string): string[] {
  return text
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean);
}

export type AttachmentReview = FullReview & { reviewId: string; issuesUrl: string };

/** Full review of one attachment, with a short-lived link Outlook uses to attach the issues list to a reply. */
export async function reviewAttachment(ctx: AddinContext, body: Record<string, unknown>, base: string): Promise<AttachmentReview> {
  const att = readAttachment(body.attachment);
  if (!att) throw new HttpError(BAD_REQUEST, "Pick an attachment.");
  const paragraphs = toParagraphs(await attachmentText(att));
  if (!paragraphs.length) throw new HttpError(BAD_REQUEST, `Whitlock could not read ${att.name}. Use a PDF, Word or text file.`);
  const pb = await withOrg(ctx.org.id, (db) => pickPlaybook(db, isUuid(body.playbookId) ? body.playbookId : null, "", att.name));
  const review = await fullReview(paragraphs, att.name, pb, () => (pb ? withOrg(ctx.org.id, (db) => ruleStats(db, pb.id)) : Promise.resolve({})));
  const reviewId = await withOrg(ctx.org.id, async (db) => {
    const rid = await saveFullReview(db, ctx.org.id, ctx.user.id, { id: null, filename: att.name }, review);
    await audit(db, ctx.org.id, ctx.user.id, "outlook.review", att.name, { reviewId: rid, issues: review.issues.length, playbookId: pb?.id ?? null });
    return rid;
  });
  const token = await newIssuesLink(ctx.org.id, ctx.user.id, reviewId);
  return { ...review, reviewId, issuesUrl: `${base}/api/outlook/issues-list/${token}` };
}

/** A link to one issues list that works for an hour. Outlook fetches it to attach the file. */
export async function newIssuesLink(orgId: string, userId: string, reviewId: string): Promise<string> {
  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  await query("DELETE FROM outlook_links WHERE expires_at < now()");
  await query("INSERT INTO outlook_links (token_hash, org_id, user_id, review_id, expires_at) VALUES ($1, $2, $3, $4, $5)", [
    hashToken(token),
    orgId,
    userId,
    reviewId,
    new Date(Date.now() + LINK_MINUTES * MINUTE_MS),
  ]);
  return token;
}

/** The review a link points to, if the link is real, still live, and its maker is still in the firm. */
export async function reviewForLink(token: string): Promise<{ org: { id: string; name: string }; userId: string; review: SavedReview } | null> {
  if (!token) return null;
  const rows = await query<{ org_id: string; org_name: string; user_id: string; review_id: string }>(
    `SELECT l.org_id, o.name AS org_name, l.user_id, l.review_id
       FROM outlook_links l
       JOIN organizations o ON o.id = l.org_id
       JOIN memberships m ON m.org_id = l.org_id AND m.user_id = l.user_id
      WHERE l.token_hash = $1 AND l.expires_at > now()`,
    [hashToken(token)],
  );
  const link = rows[0];
  if (!link) return null;
  const review = await withOrg(link.org_id, async (db) => {
    const r = await getFullReview(db, link.review_id);
    if (r) await audit(db, link.org_id, link.user_id, "review.issues_exported", r.filename, { reviewId: r.id, via: "outlook" });
    return r;
  });
  return review ? { org: { id: link.org_id, name: link.org_name }, userId: link.user_id, review } : null;
}
