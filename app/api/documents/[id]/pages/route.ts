import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { getDocumentPages } from "@/lib/vaults";
import { HttpError, json, route } from "@/lib/http";

export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Document not found.");
  const data = await withOrg(ctx.org.id, async (db) => {
    await requireDoc(db, ctx.user.id, id, "see");
    const d = await db.query<{ id: string; filename: string; vault_id: string; mime_type: string }>(
      "SELECT id, filename, vault_id, mime_type FROM documents WHERE id = $1",
      [id],
    );
    if (!d.rows.length) return null;
    return { ...d.rows[0], pages: await getDocumentPages(db, id) };
  });
  if (!data) throw new HttpError(404, "Document not found.");
  return json(data);
});
