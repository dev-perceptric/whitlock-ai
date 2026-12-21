import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteFile } from "@/lib/storage";
import { getMatter } from "@/lib/matters";
import { matterFields } from "@/lib/matter-input";
import { HttpError, json, readJson, route } from "@/lib/http";

export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const fields = matterFields(await readJson(req), true);
  const keys = Object.keys(fields);
  if (!keys.length) throw new HttpError(400, "Nothing to update.");
  await withOrg(ctx.org.id, async (db) => {
    const matter = await getMatter(db, id);
    if (!matter) throw new HttpError(404, "Matter not found.");
    // Column names come from matterFields' fixed list, never from the request.
    const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
    await db.query(`UPDATE matters SET ${sets} WHERE id = $1`, [id, ...keys.map((k) => fields[k])]);
    await audit(db, ctx.org.id, ctx.user.id, "matter.updated", matter.title, { matterId: id, fields: keys });
  });
  return json({ ok: true });
});

/** Delete the matter together with its records Vault and files. */
export const DELETE = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    const keys = await withOrg(ctx.org.id, async (db) => {
      const matter = await getMatter(db, id);
      if (!matter) throw new HttpError(404, "Matter not found.");
      const docs = await db.query<{ storage_key: string }>("SELECT storage_key FROM documents WHERE vault_id = $1", [matter.vault_id]);
      await db.query("DELETE FROM vaults WHERE id = $1", [matter.vault_id]); // cascades to the matter
      await audit(db, ctx.org.id, ctx.user.id, "matter.deleted", matter.title, { matterId: id });
      return docs.rows.map((d) => d.storage_key).filter(Boolean);
    });
    await Promise.all(keys.map((k) => deleteFile(k)));
    return json({ ok: true });
  },
  { admin: true },
);
