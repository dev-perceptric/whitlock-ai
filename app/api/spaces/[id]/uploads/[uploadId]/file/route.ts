import { isUuid, withOrg } from "@/lib/db";
import { getFile } from "@/lib/storage";
import { requireSpace } from "@/lib/spaces";
import { fileResponse, notFound, route } from "@/lib/http";

const OCTET = "application/octet-stream";

/** Download a guest upload before filing it. */
export const GET = route<{ id: string; uploadId: string }>(async (_req, ctx, { id, uploadId }) => {
  const upload = await withOrg(ctx.org.id, async (db) => {
    await requireSpace(db, ctx.user.id, id);
    const r = isUuid(uploadId)
      ? await db.query<{ filename: string; storage_key: string }>(
          "SELECT filename, storage_key FROM space_uploads WHERE id = $1 AND space_id = $2 AND status = 'new'",
          [uploadId, id],
        )
      : null;
    return r?.rows[0] ?? null;
  });
  if (!upload) throw notFound("Upload");
  return fileResponse(await getFile(upload.storage_key), upload.filename, OCTET);
});
