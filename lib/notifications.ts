import "server-only";
import { afterCommit, type Db } from "./db";
import { escapeHtml, sendEmail } from "./email";

// In-app notifications (mentions and assignments). When email is set up, each one is also emailed.

export type Notification = { id: string; kind: string; title: string; body: string; link: string; read_at: Date | null; created_at: Date };

const RECENT = 30;

export type NewNotification = { kind: string; title: string; body: string; link: string };

/** Save a notification for each person, and email them once the change is saved. `base` is the app's address for email links. */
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
  afterCommit(db, () =>
    Promise.all(people.rows.map((p) =>
      sendEmail({
        to: p.email,
        subject: n.title,
        text: `${n.title}\n\n${n.body}\n\nOpen it: ${url}`,
        html: `<p>${escapeHtml(n.title)}</p><blockquote>${escapeHtml(n.body)}</blockquote><p><a href="${escapeHtml(url)}">Open in Whitlock</a></p>`,
      }),
    )),
  );
}

/**
 * Leaves out news about a matter its reader has been walled off from since. A notice has no matter of its
 * own, so its link is compared with the pages of the walled matters. $1 is the reader.
 */
const NOT_WALLED = `NOT EXISTS (
  SELECT 1 FROM walls w
    LEFT JOIN vaults v ON v.matter_id = w.matter_id
    LEFT JOIN chats c ON c.matter_id = w.matter_id OR c.vault_id = v.id
   WHERE w.user_id = $1 AND (starts_with(n.link, '/matters/' || w.matter_id) OR starts_with(n.link, '/vault/' || v.id) OR starts_with(n.link, '/chat/' || c.id)))`;

export async function listNotifications(db: Db, userId: string): Promise<Notification[]> {
  const r = await db.query<Notification>(
    `SELECT n.id, n.kind, n.title, n.body, n.link, n.read_at, n.created_at FROM notifications n
      WHERE n.user_id = $1 AND ${NOT_WALLED} ORDER BY n.created_at DESC LIMIT $2`,
    [userId, RECENT],
  );
  return r.rows;
}

/** Notices about a row in a review table. */
export const REVIEW_KINDS = ["mention", "assigned"];

/** Notices not read yet, of every kind or only the kinds given. */
export async function unreadCount(db: Db, userId: string, kinds: string[] | null = null): Promise<number> {
  const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM notifications n WHERE n.user_id = $1 AND n.read_at IS NULL AND ($2::text[] IS NULL OR n.kind = ANY($2)) AND ${NOT_WALLED}`, [userId, kinds]);
  return r.rows[0].n;
}

export async function markOneRead(db: Db, userId: string, id: string): Promise<void> {
  await db.query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND id = $2 AND read_at IS NULL", [userId, id]);
}

/** Mark notifications read: all of them, or those whose link starts with this page path (made of ids, so no LIKE wildcards). */
export async function markRead(db: Db, userId: string, link: string | null): Promise<void> {
  if (link === null) {
    await db.query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL", [userId]);
    return;
  }
  await db.query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL AND starts_with(link, $2)", [userId, link]);
}
