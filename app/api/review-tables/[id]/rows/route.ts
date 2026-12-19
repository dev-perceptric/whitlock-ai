import { isUuid, withOrg } from "@/lib/db";
import { HttpError, json, readJson, route } from "@/lib/http";

/** Mark a row (one document) as verified or flagged, or clear the mark. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Table not found.");
  const body = await readJson(req);
  const documentId = body.documentId;
  if (!isUuid(documentId)) throw new HttpError(400, "Bad document.");
  const status = body.status;
  if (status !== "verified" && status !== "flagged" && status !== "clear") throw new HttpError(400, "Bad status.");
  await withOrg(ctx.org.id, async (db) => {
    const t = await db.query<{ vault_id: string }>("SELECT vault_id FROM review_tables WHERE id = $1", [id]);
    if (!t.rows.length) throw new HttpError(404, "Table not found.");
    const d = await db.query("SELECT 1 FROM documents WHERE id = $1 AND vault_id = $2", [documentId, t.rows[0].vault_id]);
    if (!d.rows.length) throw new HttpError(404, "Document not found.");
    if (status === "clear") {
      await db.query("DELETE FROM review_rows WHERE table_id = $1 AND document_id = $2", [id, documentId]);
    } else {
      await db.query(
        `INSERT INTO review_rows (org_id, table_id, document_id, status, updated_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (table_id, document_id) DO UPDATE SET status = EXCLUDED.status, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [ctx.org.id, id, documentId, status, ctx.user.id],
      );
    }
  });
  return json({ ok: true });
});
