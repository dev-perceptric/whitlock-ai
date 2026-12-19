import { requireMatter } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { requireFirmUsers, wallReason } from "@/lib/matters";

/**
 * Put someone behind the matter's ethical wall. Firm admins only.
 * They are taken off the team and lose any direct access to the matter's Vaults.
 */
export const POST = route<{ id: string }>(
  async (req, ctx, { id }) => {
    const body = await readJson(req);
    const userId = String(body.userId ?? "");
    const reason = wallReason(body.reason);
    if (userId === ctx.user.id) throw new HttpError(BAD_REQUEST, "You cannot put yourself behind a wall.");
    await withOrg(ctx.org.id, async (db) => {
      const m = await requireMatter(db, ctx.user.id, id);
      await requireFirmUsers(db, ctx.org.id, [userId]);
      await db.query(
        `INSERT INTO walls (org_id, matter_id, user_id, reason, added_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (matter_id, user_id) DO UPDATE SET reason = EXCLUDED.reason`,
        [ctx.org.id, id, userId, reason, ctx.user.id],
      );
      await db.query("DELETE FROM matter_members WHERE matter_id = $1 AND user_id = $2", [id, userId]);
      await db.query("DELETE FROM vault_members vm USING vaults v WHERE vm.vault_id = v.id AND v.matter_id = $1 AND vm.user_id = $2", [id, userId]);
      await audit(db, ctx.org.id, ctx.user.id, "wall.added", m.name, { matterId: id, userId, reason });
    });
    return json({ ok: true });
  },
  { admin: true },
);

/** Take someone out from behind the wall (?userId=...). Firm admins only. */
export const DELETE = route<{ id: string }>(
  async (req, ctx, { id }) => {
    const userId = new URL(req.url).searchParams.get("userId") ?? "";
    if (!isUuid(userId)) throw new HttpError(BAD_REQUEST, "Pick a person.");
    await withOrg(ctx.org.id, async (db) => {
      const m = await requireMatter(db, ctx.user.id, id);
      await db.query("DELETE FROM walls WHERE matter_id = $1 AND user_id = $2", [id, userId]);
      await audit(db, ctx.org.id, ctx.user.id, "wall.removed", m.name, { matterId: id, userId });
    });
    return json({ ok: true });
  },
  { admin: true },
);
