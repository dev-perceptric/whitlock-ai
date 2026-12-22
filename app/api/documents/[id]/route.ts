import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { renameDocument } from "@/lib/file-tools";
import { deleteFile } from "@/lib/storage";
import { HttpError, json, readJson, route } from "@/lib/http";

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Document not found.");
  const keys = await withOrg(ctx.org.id, async (db) => {
    await requireDoc(db, ctx.user.id, id, "edit");
    const versions = await db.query<{ storage_key: string }>("SELECT storage_key FROM document_versions WHERE document_id = $1", [id]);
    const r = await db.query<{ storage_key: string; filename: string }>(
      "DELETE FROM documents WHERE id = $1 RETURNING storage_key, filename",
      [id],
    );
    if (!r.rows.length) throw new HttpError(404, "Document not found.");
    await audit(db, ctx.org.id, ctx.user.id, "document.deleted", r.rows[0].filename, { documentId: id });
    return [r.rows[0].storage_key, ...versions.rows.map((v) => v.storage_key)].filter(Boolean);
  });
  await Promise.all(keys.map((k) => deleteFile(k)));
  return json({ ok: true });
});

/** Rename a document, or move it into a folder of the same Vault (folderId null = top level). */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Document not found.");
  const body = await readJson(req);
  if (typeof body.filename === "string") return json({ filename: await renameDocument(ctx.org.id, ctx.user.id, id, body.filename) });
  const folderId = body.folderId === null || body.folderId === "" ? null : body.folderId;
  if (folderId !== null && !isUuid(folderId)) throw new HttpError(400, "Bad folder.");
  await withOrg(ctx.org.id, async (db) => {
    await requireDoc(db, ctx.user.id, id, "edit");
    const d = await db.query<{ vault_id: string; filename: string }>("SELECT vault_id, filename FROM documents WHERE id = $1", [id]);
    if (!d.rows.length) throw new HttpError(404, "Document not found.");
    if (folderId) {
      const f = await db.query("SELECT 1 FROM folders WHERE id = $1 AND vault_id = $2", [folderId, d.rows[0].vault_id]);
      if (!f.rows.length) throw new HttpError(404, "Folder not found.");
    }
    await db.query("UPDATE documents SET folder_id = $2 WHERE id = $1", [id, folderId]);
    await audit(db, ctx.org.id, ctx.user.id, "document.moved", d.rows[0].filename, { documentId: id, folderId });
  });
  return json({ ok: true });
});
