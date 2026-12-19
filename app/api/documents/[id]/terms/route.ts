import { requireDoc } from "@/lib/access";
import { audit } from "@/lib/audit";
import { readContract, type ContractTerm } from "@/lib/contract-terms";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import { inScope } from "@/lib/usage";

export const maxDuration = 300;

/** The key dates and obligations found in one contract. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) =>
  withOrg(ctx.org.id, async (db) => {
    await requireDoc(db, ctx.user.id, id, "see");
    const r = await db.query<ContractTerm>(
      `SELECT t.id, t.document_id, d.filename, d.vault_id, t.kind, t.label, t.value, to_char(t.due_on, 'YYYY-MM-DD') AS due_on, t.party, t.quote, t.edited_by
         FROM contract_terms t JOIN documents d ON d.id = t.document_id WHERE t.document_id = $1 ORDER BY t.due_on NULLS LAST`,
      [id],
    );
    return json({ terms: r.rows });
  }),
);

/** Read the contract again. Values a person fixed are kept. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  const doc = await withOrg(ctx.org.id, (db) => requireDoc(db, ctx.user.id, id, "edit"));
  const added = await inScope({ documentId: id, vaultId: doc.vault_id }, () => readContract(ctx.org.id, id));
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "terms.read", doc.filename, { documentId: id, added }));
  return json({ ok: true, added });
});
