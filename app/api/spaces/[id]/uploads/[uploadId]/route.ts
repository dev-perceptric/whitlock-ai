import { isUuid, withOrg, type Db } from "@/lib/db";
import { requireVault } from "@/lib/access";
import { deleteFile, getFile } from "@/lib/storage";
import { ingestFile } from "@/lib/vaults";
import { logActivity, requireOpenSpace, requireSpace } from "@/lib/spaces";
import { BAD_REQUEST, HttpError, json, notFound, readJson, route, UNPROCESSABLE } from "@/lib/http";

type UploadRow = { id: string; filename: string; storage_key: string; status: string };

async function requireUpload(db: Db, spaceId: string, uploadId: string): Promise<UploadRow> {
  const r = isUuid(uploadId)
    ? await db.query<UploadRow>("SELECT id, filename, storage_key, status FROM space_uploads WHERE id = $1 AND space_id = $2", [uploadId, spaceId])
    : null;
  if (!r?.rows.length) throw notFound("Upload");
  return r.rows[0];
}

/** File a guest upload into one of the matter's Vaults: { vaultId, folderId? }. */
export const POST = route<{ id: string; uploadId: string }>(async (req, ctx, { id, uploadId }) => {
  const body = await readJson(req);
  const vaultId = String(body.vaultId ?? "");
  const folderId = typeof body.folderId === "string" && isUuid(body.folderId) ? body.folderId : null;
  const upload = await withOrg(ctx.org.id, async (db) => {
    const space = await requireOpenSpace(db, ctx.user.id, id);
    const u = await requireUpload(db, id, uploadId);
    if (u.status === "filed") throw new HttpError(BAD_REQUEST, "This upload is already filed.");
    await requireVault(db, ctx.user.id, vaultId, "edit");
    const v = await db.query<{ matter_id: string | null }>("SELECT matter_id FROM vaults WHERE id = $1", [vaultId]);
    if (v.rows[0]?.matter_id !== space.matter_id) throw new HttpError(BAD_REQUEST, "File guest uploads into one of this matter's Vaults.");
    return u;
  });
  const data = await getFile(upload.storage_key);
  const result = await ingestFile(ctx.org.id, ctx.user.id, vaultId, new File([new Uint8Array(data)], upload.filename), folderId);
  if (!result.ok || !result.documentId) throw new HttpError(UNPROCESSABLE, result.error ?? "Could not file this upload.");
  await withOrg(ctx.org.id, async (db) => {
    await db.query("UPDATE space_uploads SET status = 'filed', filed_document_id = $2, filed_by = $3 WHERE id = $1", [uploadId, result.documentId, ctx.user.id]);
    await logActivity(db, ctx.org.id, id, { userId: ctx.user.id }, "upload.filed", upload.filename);
  });
  await deleteFile(upload.storage_key);
  return json({ documentId: result.documentId });
});

/** Dismiss a guest upload without filing it. */
export const DELETE = route<{ id: string; uploadId: string }>(async (_req, ctx, { id, uploadId }) => {
  const upload = await withOrg(ctx.org.id, async (db) => {
    await requireSpace(db, ctx.user.id, id);
    const u = await requireUpload(db, id, uploadId);
    await db.query("DELETE FROM space_uploads WHERE id = $1", [uploadId]);
    await logActivity(db, ctx.org.id, id, { userId: ctx.user.id }, "upload.dismissed", u.filename);
    return u;
  });
  if (upload.status !== "filed") await deleteFile(upload.storage_key);
  return json({ ok: true });
});
