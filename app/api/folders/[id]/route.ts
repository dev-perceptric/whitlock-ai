import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, json, route } from "@/lib/http";

/** Delete a folder. Its files move back to the top of the Vault. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Folder not found.");
  await withOrg(ctx.org.id, async (db) => {
    await requireFolder(db, ctx.user.id, id, "edit");
    const r = await db.query<{ name: string }>("DELETE FROM folders WHERE id = $1 RETURNING name", [id]);
    if (!r.rows.length) throw new HttpError(404, "Folder not found.");
    await audit(db, ctx.org.id, ctx.user.id, "folder.deleted", r.rows[0].name);
  });
  return json({ ok: true });
});
