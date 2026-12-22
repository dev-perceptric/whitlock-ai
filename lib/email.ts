import { outbound } from "./outbound";
// Send email through Resend's HTTP API when RESEND_API_KEY is set.
// Without a key nothing is sent and callers show the link on screen instead.

/** RESEND_API_URL can point at a test server. */
const resendUrl = () => process.env.RESEND_API_URL || "https://api.resend.com/emails";
const DEFAULT_FROM = "Whitlock <no-reply@askwhitlock.com>";

export type Email = { to: string; subject: string; text: string; html: string };

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

/** Returns true when the email was accepted for delivery. */
export async function sendEmail(email: Email): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await outbound(resendUrl(), {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || DEFAULT_FROM, ...email }),
    });
    if (!res.ok) console.error("Email failed", res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error("Email failed", err);
    return false;
  }
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(s: string): string {
  // Characters that are special in HTML. Matches "<" in "a<b"; rejects plain letters like "ab".
  // https://regex101.com/r/7m3Hqf/1
  return s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}
