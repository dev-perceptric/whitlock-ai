import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteFile } from "@/lib/storage";
import { HttpError, json, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Document not found.");
  const key = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ storage_key: string; filename: string }>(
      "DELETE FROM documents WHERE id = $1 RETURNING storage_key, filename",
      [id],
    );
    if (!r.rows.length) throw new HttpError(404, "Document not found.");
    await audit(db, ctx.org.id, ctx.user.id, "document.deleted", r.rows[0].filename, { documentId: id });
    return r.rows[0].storage_key;
  });
  if (key) await deleteFile(key);
  return json({ ok: true });
});
