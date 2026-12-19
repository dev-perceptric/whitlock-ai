import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { getFile } from "@/lib/storage";
import { HttpError, route } from "@/lib/http";

export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Document not found.");
  const doc = await withOrg(ctx.org.id, async (db) => {
    await requireDoc(db, ctx.user.id, id, "see");
    const r = await db.query<{ storage_key: string; filename: string; mime_type: string }>(
      "SELECT storage_key, filename, mime_type FROM documents WHERE id = $1",
      [id],
    );
    return r.rows[0] ?? null;
  });
  if (!doc || !doc.storage_key) throw new HttpError(404, "Document not found.");
  const data = await getFile(doc.storage_key);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": doc.mime_type,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
