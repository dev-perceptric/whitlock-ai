import crypto from "node:crypto";
import { outbound } from "./outbound";
// Send email through Claritia, our own email service, when CLARITIA_API_KEY is set (deploy/emails.sh), or through
// Resend when only RESEND_API_KEY is. Without a key nothing is sent and callers show the link on screen instead.

/** CLARITIA_API_URL and RESEND_API_URL can point at a test server. */
const claritiaUrl = () => process.env.CLARITIA_API_URL || "https://app.tryclaritia.com/api/v1/emails/send";
const resendUrl = () => process.env.RESEND_API_URL || "https://api.resend.com/emails";
const DEFAULT_FROM = "Whitlock <no-reply@askwhitlock.com>";
const SERVER_ERROR = 500;
const SEND_MS = 10_000;

export type Email = { to: string; subject: string; text: string; html: string };

export function emailConfigured(): boolean {
  return Boolean(process.env.CLARITIA_API_KEY || process.env.RESEND_API_KEY);
}

/** Returns true when the email was accepted for delivery. */
export async function sendEmail(email: Email): Promise<boolean> {
  const from = process.env.EMAIL_FROM || DEFAULT_FROM;
  if (process.env.CLARITIA_API_KEY) return throughClaritia(email, process.env.CLARITIA_API_KEY, from);
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await post(resendUrl(), key, { from, ...email });
    if (!res.ok) console.error("Email failed", res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error("Email failed", err);
    return false;
  }
}

const post = (url: string, key: string, body: object) =>
  outbound(url, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }, SEND_MS);

/** The address it comes from is set in Claritia (deploy/emails.sh). The name is ours. */
async function throughClaritia({ to, subject, text, html }: Email, key: string, from: string): Promise<boolean> {
  // The same key both times, so a second try never sends a second email.
  const body = { email: "product", from_name: from.split("<")[0].replaceAll('"', "").trim() || "Whitlock", to, subject, text, html, idempotency_key: crypto.randomUUID() };
  const attempt = async () => {
    try {
      return await post(claritiaUrl(), key, body);
    } catch (err) {
      return err as Error;
    }
  };
  let res = await attempt();
  if (res instanceof Error || res.status >= SERVER_ERROR) res = await attempt();
  if (res instanceof Error) {
    console.error("Email failed", res);
    return false;
  }
  const answer = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
  // Suppressed: this address bounced or complained before, so nothing goes to it.
  if (res.ok && answer.status !== "suppressed") return true;
  console.error("Email failed", res.status, answer.error?.message ?? answer.status ?? "");
  return false;
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(s: string): string {
  // Characters that are special in HTML. Matches "<" in "a<b"; rejects plain letters like "ab".
  // https://regex101.com/r/7m3Hqf/1
  return s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}
