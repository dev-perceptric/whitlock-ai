import "server-only";
import type { Db } from "./db";
import { escapeHtml, sendEmail } from "./email";

// In-app notifications (mentions and assignments). When Resend is set up, each one is also emailed.

export type Notification = { id: string; kind: string; title: string; body: string; link: string; read_at: Date | null; created_at: Date };

const RECENT = 30;

export type NewNotification = { kind: string; title: string; body: string; link: string };

/** Save a notification for each person, then email them. `base` is the app's address for email links. */
export async function notify(db: Db, orgId: string, userIds: string[], n: NewNotification, base: string): Promise<void> {
  const ids = Array.from(new Set(userIds));
  if (!ids.length) return;
  await db.query(
    `INSERT INTO notifications (org_id, user_id, kind, title, body, link)
     SELECT $1, u, $3, $4, $5, $6 FROM unnest($2::uuid[]) AS u`,
    [orgId, ids, n.kind, n.title, n.body, n.link],
  );
  const people = await db.query<{ email: string }>("SELECT email FROM users WHERE id = ANY($1::uuid[])", [ids]);
  const url = `${base}${n.link}`;
  await Promise.all(
    people.rows.map((p) =>
      sendEmail({
        to: p.email,
        subject: n.title,
        text: `${n.title}\n\n${n.body}\n\nOpen it: ${url}`,
        html: `<p>${escapeHtml(n.title)}</p><blockquote>${escapeHtml(n.body)}</blockquote><p><a href="${escapeHtml(url)}">Open in Whitlock</a></p>`,
      }),
    ),
  );
}

export async function listNotifications(db: Db, userId: string): Promise<Notification[]> {
  const r = await db.query<Notification>(
    "SELECT id, kind, title, body, link, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2",
    [userId, RECENT],
  );
  return r.rows;
}

export async function unreadCount(db: Db, userId: string): Promise<number> {
  const r = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL", [userId]);
  return r.rows[0].n;
}

/** Mark notifications read: all of them, or those whose link starts with this page path (made of ids, so no LIKE wildcards). */
export async function markRead(db: Db, userId: string, link: string | null): Promise<void> {
  if (link === null) {
    await db.query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL", [userId]);
    return;
  }
  await db.query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL AND starts_with(link, $2)", [userId, link]);
}
