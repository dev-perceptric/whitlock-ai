// Small typed wrapper over Office.js for the Outlook task pane. Browser only.

type AsyncResult<T> = { status: string; value: T; error?: { message: string } };
type Person = { displayName?: string; emailAddress?: string };
type AttachmentInfo = { id: string; name: string; size: number; attachmentType: string; isInline: boolean };
type AttachmentContent = { format: string; content: string };
type ReplyForm = { htmlBody: string; attachments?: { type: "file"; name: string; url: string }[] };
type MailItem = {
  subject: string;
  from?: Person;
  to?: Person[];
  cc?: Person[];
  dateTimeCreated?: Date;
  attachments?: AttachmentInfo[];
  body: { getAsync: (type: string, cb: (r: AsyncResult<string>) => void) => void };
  getAttachmentContentAsync: (id: string, cb: (r: AsyncResult<AttachmentContent>) => void) => void;
  displayReplyForm: (form: ReplyForm) => void;
};
type Mailbox = { item: MailItem | null; addHandlerAsync?: (type: string, fn: () => void) => void };
type OfficeWithMail = { context: { mailbox?: Mailbox }; EventType?: { ItemChanged?: string } };

export type Attachment = { id: string; name: string; size: number };
export type OpenEmail = {
  subject: string;
  from: string;
  to: string;
  cc: string;
  date: string;
  body: string;
  attachments: Attachment[];
};
export type EmailPayload = Omit<OpenEmail, "attachments"> & { attachments: { name: string; content: string }[] };

const office = () => (window as Window & { Office?: OfficeWithMail }).Office;

function item(): MailItem {
  const it = office()?.context.mailbox?.item;
  if (!it) throw new Error("Open an email in Outlook first.");
  return it;
}

/** True when the page runs inside Outlook. */
export function inOutlook(): boolean {
  return Boolean(office()?.context.mailbox);
}

/** Run fn again when the person opens another email while the pane is pinned. */
export function onItemChanged(fn: () => void): void {
  const o = office();
  const type = o?.EventType?.ItemChanged;
  if (type) o?.context.mailbox?.addHandlerAsync?.(type, fn);
}

function done<T>(resolve: (v: T) => void, reject: (e: Error) => void) {
  return (r: AsyncResult<T>) => (r.status === "failed" ? reject(new Error(r.error?.message ?? "Outlook could not read the email.")) : resolve(r.value));
}

function who(p?: Person): string {
  if (!p) return "";
  if (p.displayName && p.emailAddress) return `${p.displayName} <${p.emailAddress}>`;
  return p.emailAddress || p.displayName || "";
}

/** The open email: headers, plain text body and the list of attachments (not their bytes). */
export async function readEmail(): Promise<OpenEmail> {
  const it = item();
  const body = await new Promise<string>((resolve, reject) => it.body.getAsync("text", done(resolve, reject)));
  return {
    subject: it.subject ?? "",
    from: who(it.from),
    to: (it.to ?? []).map(who).join(", "),
    cc: (it.cc ?? []).map(who).join(", "),
    date: it.dateTimeCreated ? new Date(it.dateTimeCreated).toUTCString() : "",
    body,
    attachments: (it.attachments ?? []).filter((a) => !a.isInline && a.attachmentType !== "cloud").map((a) => ({ id: a.id, name: a.name, size: a.size })),
  };
}

/** Text as UTF-8 base64. Built one byte at a time, so a long email does not overflow the call stack. */
const toBase64 = (text: string) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""));

/** One attachment's bytes, as base64. An attached email comes back as .eml. */
export async function attachmentContent(a: Attachment): Promise<{ name: string; content: string }> {
  const it = item();
  const r = await new Promise<AttachmentContent>((resolve, reject) => it.getAttachmentContentAsync(a.id, done(resolve, reject)));
  if (r.format === "eml") return { name: a.name.toLowerCase().endsWith(".eml") ? a.name : `${a.name}.eml`, content: toBase64(r.content) };
  if (r.format !== "base64") throw new Error(`${a.name} cannot be read from Outlook.`);
  return { name: a.name, content: r.content };
}

/** The email with every attachment's bytes, for saving or asking. */
export async function emailWithFiles(e: OpenEmail): Promise<EmailPayload> {
  const attachments = await Promise.all(e.attachments.map(attachmentContent));
  return { ...e, attachments };
}

const escapeHtml = (s: string) => s.split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;");

/** Plain text as simple HTML paragraphs for Outlook's reply window. */
export function textToHtml(text: string): string {
  return text
    .split("\n\n")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).split("\n").join("<br>")}</p>`)
    .join("");
}

/** Open Outlook's reply window with the text, and an attachment Outlook fetches from the link. */
export function openReply(text: string, file?: { name: string; url: string }): void {
  item().displayReplyForm({ htmlBody: textToHtml(text), attachments: file ? [{ type: "file", ...file }] : undefined });
}
