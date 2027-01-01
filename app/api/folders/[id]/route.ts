import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { renameFolder } from "@/lib/file-tools";
import { HttpError, json, readJson, route, str } from "@/lib/http";

/** Delete a folder. Its files move back to the top of the Vault. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Folder not found.");
  await withOrg(ctx.org.id, async (db) => {
    await requireFolder(db, ctx.user.id, id, "edit");
    const r = await db.query<{ name: string; vault_id: string }>("DELETE FROM folders WHERE id = $1 RETURNING name, vault_id", [id]);
    if (!r.rows.length) throw new HttpError(404, "Folder not found.");
    await audit(db, ctx.org.id, ctx.user.id, "folder.deleted", r.rows[0].name, { folderId: id, vaultId: r.rows[0].vault_id });
  });
  return json({ ok: true });
});

export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  return json({ name: await renameFolder(ctx.org.id, ctx.user.id, id, str(body.name, "Name", NAME_MAX)) });
});

const NAME_MAX = 200;
