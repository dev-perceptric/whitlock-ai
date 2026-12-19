import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getVault } from "@/lib/vaults";
import { HttpError, json, readJson, route, str } from "@/lib/http";

export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const name = str(body.name, "Table name", 120);
  const tableId = await withOrg(ctx.org.id, async (db) => {
    if (!(await getVault(db, id))) throw new HttpError(404, "Vault not found.");
    const r = await db.query<{ id: string }>(
      "INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, $3, $4) RETURNING id",
      [ctx.org.id, id, name, ctx.user.id],
    );
    await audit(db, ctx.org.id, ctx.user.id, "review.created", name, { tableId: r.rows[0].id });
    return r.rows[0].id;
  });
  return json({ id: tableId });
});
