import type { Db } from "./db";

/** Write an audit event. Must run inside withOrg() so Row-Level Security accepts the row. */
export async function audit(
  db: Db,
  orgId: string,
  userId: string | null,
  action: string,
  target = "",
  detail: Record<string, unknown> = {},
): Promise<void> {
  await db.query(
    `INSERT INTO audit_events (org_id, user_id, action, target, detail, actor)
     VALUES ($1, $2, $3, $4, $5, coalesce((SELECT coalesce(nullif(name, ''), email) FROM users WHERE id = $2), ''))`,
    [orgId, userId, action, target, JSON.stringify(detail)],
  );
}
