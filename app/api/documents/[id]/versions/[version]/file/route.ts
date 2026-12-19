import { requireDoc } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { fileResponse, notFound, route } from "@/lib/http";
import { getFile } from "@/lib/storage";

/** Download one version of a file. The current version comes from the documents row. */
export const GET = route<{ id: string; version: string }>(async (_req, ctx, { id, version }) => {
  const n = Number(version);
  if (!isUuid(id) || !Number.isInteger(n)) throw notFound("Version");
  const row = await withOrg(ctx.org.id, async (db) => {
    await requireDoc(db, ctx.user.id, id, "see");
    const cur = await db.query<{ filename: string; mime_type: string; storage_key: string }>(
      "SELECT filename, mime_type, storage_key FROM documents WHERE id = $1 AND version = $2",
      [id, n],
    );
    if (cur.rows[0]) return cur.rows[0];
    const old = await db.query<{ filename: string; mime_type: string; storage_key: string }>(
      "SELECT filename, mime_type, storage_key FROM document_versions WHERE document_id = $1 AND version = $2",
      [id, n],
    );
    return old.rows[0] ?? null;
  });
  if (!row) throw notFound("Version");
  return fileResponse(await getFile(row.storage_key), row.filename, row.mime_type);
});
