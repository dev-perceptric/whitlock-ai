import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, json, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Table not found.");
  await withOrg(ctx.org.id, async (db) => {
    await requireTable(db, ctx.user.id, id, "edit");
    const r = await db.query<{ name: string; vault_id: string }>("DELETE FROM review_tables WHERE id = $1 RETURNING name, vault_id", [id]);
    if (!r.rows.length) throw new HttpError(404, "Table not found.");
    await audit(db, ctx.org.id, ctx.user.id, "review.deleted", r.rows[0].name, { tableId: id, vaultId: r.rows[0].vault_id });
  });
  return json({ ok: true });
});
