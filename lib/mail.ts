import "server-only";

// Reads saved emails: .eml (the standard format) and .msg (Outlook).
// Returns the text a lawyer would want to search and cite, plus the attachments,
// which become their own files in the Vault, linked to the email.

export type MailAttachment = { filename: string; data: Buffer };
export type ParsedMail = { subject: string; from: string; to: string; cc: string; date: string; body: string; attachments: MailAttachment[] };

const MAX_ATTACHMENTS = 50;

type Box = { name?: string; address?: string; group?: Box[] };

function people(list: Box[] | Box | undefined): string {
  const flat = (b: Box): Box[] => (b.group ? b.group.flatMap(flat) : [b]);
  const all = [list ?? []].flat().flatMap(flat);
  return all.map((b) => (b.name && b.address ? `${b.name} <${b.address}>` : b.address || b.name || "")).filter(Boolean).join(", ");
}

/** Plain text from an HTML-only email body. */
function htmlText(html: string): string {
  // Accepts: a whole tag, as in "<p class=x>". Rejects: plain text, as in "a < b".
  // https://regex101.com/?regex=%3C%5B%5E%3E%5D%2B%3E&flags=g&testString=%3Cp%20class%3Dx%3Ehi%3C%2Fp%3E
  const TAG = /<[^>]+>/g;
  const blocks = html.split("</p>").join("\n\n").split("<br>").join("\n").split("<br/>").join("\n");
  // In valid HTML a bare "<" or ">" only comes from a tag, so drop any left after a broken or nested tag.
  const text = blocks.replace(TAG, "").split("<").join("").split(">").join("");
  // Decode &amp; last so "&amp;lt;" stays the text "&lt;".
  return text.split("&nbsp;").join(" ").split("&lt;").join("<").split("&gt;").join(">").split("&amp;").join("&").trim();
}

function toBuffer(content: ArrayBuffer | Uint8Array | string): Buffer {
  if (typeof content === "string") return Buffer.from(content, "base64");
  return Buffer.from(content instanceof Uint8Array ? content : new Uint8Array(content));
}

async function parseEml(data: Buffer): Promise<ParsedMail> {
  const PostalMime = (await import("postal-mime")).default;
  const m = await PostalMime.parse(data);
  const files = m.attachments.filter((a) => a.filename && a.disposition !== "inline" && !a.related);
  return {
    subject: m.subject ?? "",
    from: people(m.from as Box | undefined),
    to: people(m.to as Box[] | undefined),
    cc: people(m.cc as Box[] | undefined),
    date: m.date ?? "",
    body: (m.text ?? "").trim() || htmlText(m.html ?? ""),
    attachments: files.slice(0, MAX_ATTACHMENTS).map((a) => ({ filename: a.filename ?? "attachment", data: toBuffer(a.content) })),
  };
}

async function parseMsg(data: Buffer): Promise<ParsedMail> {
  const MsgReader = (await import("@kenjiuno/msgreader")).default;
  const reader = new MsgReader(new DataView(data.buffer, data.byteOffset, data.byteLength));
  const f = reader.getFileData();
  if (f.error) throw new Error(f.error);
  const rec = (type: "to" | "cc") =>
    (f.recipients ?? [])
      .filter((r) => (r.recipType ?? "to") === type)
      .map((r) => (r.name && (r.smtpAddress || r.email) ? `${r.name} <${r.smtpAddress || r.email}>` : r.smtpAddress || r.email || r.name || ""))
      .filter(Boolean)
      .join(", ");
  const atts = (f.attachments ?? []).filter((a) => !a.attachmentHidden).slice(0, MAX_ATTACHMENTS);
  return {
    subject: f.subject ?? "",
    from: f.senderName && f.senderEmail ? `${f.senderName} <${f.senderEmail}>` : f.senderEmail || f.senderName || "",
    to: rec("to"),
    cc: rec("cc"),
    date: f.messageDeliveryTime || f.clientSubmitTime || "",
    body: (f.body ?? "").trim() || htmlText(f.bodyHtml ?? ""),
    attachments: atts.map((a) => {
      const got = reader.getAttachment(a);
      return { filename: got.fileName || a.fileName || "attachment", data: Buffer.from(got.content) };
    }),
  };
}

export const isMail = (filename: string) => filename.toLowerCase().endsWith(".eml") || filename.toLowerCase().endsWith(".msg");

/** Parse a saved email. Throws a readable error if the file is not an email. */
export async function parseMail(filename: string, data: Buffer): Promise<ParsedMail> {
  try {
    return filename.toLowerCase().endsWith(".msg") ? await parseMsg(data) : await parseEml(data);
  } catch {
    throw new Error("Could not read this email. It may be damaged.");
  }
}

/** The email as searchable text: a header block, then the message. */
export function mailText(m: ParsedMail): string {
  const head = [
    `Subject: ${m.subject || "(no subject)"}`,
    m.from && `From: ${m.from}`,
    m.to && `To: ${m.to}`,
    m.cc && `Cc: ${m.cc}`,
    m.date && `Date: ${m.date}`,
    m.attachments.length > 0 && `Attachments: ${m.attachments.map((a) => a.filename).join(", ")}`,
  ].filter(Boolean);
  return `${head.join("\n")}\n\n${m.body}`;
}
