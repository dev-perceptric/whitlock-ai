import { requireDoc } from "@/lib/access";
import { audit } from "@/lib/audit";
import { fixTerm } from "@/lib/contract-terms";
import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";

/** A person fixes a value or date. It stays fixed when the contract is read again. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Value");
  const body = await readJson(req);
  return withOrg(ctx.org.id, async (db) => {
    const t = await db.query<{ document_id: string; label: string }>("SELECT document_id, label FROM contract_terms WHERE id = $1", [id]);
    if (!t.rows[0]) throw notFound("Value");
    const doc = await requireDoc(db, ctx.user.id, t.rows[0].document_id, "edit");
    const term = await fixTerm(db, ctx.user.id, id, body);
    await audit(db, ctx.org.id, ctx.user.id, "term.fixed", doc.filename, { documentId: doc.id, termId: id, label: t.rows[0].label });
    return json({ term });
  });
});
