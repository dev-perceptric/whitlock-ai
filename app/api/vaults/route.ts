import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { json, readJson, route, str } from "@/lib/http";

export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const name = str(body.name, "Vault name", 120);
  const description = str(body.description, "Description", 500, false);
  const visibility = body.visibility === "firm" ? "firm" : "private";
  const id = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO vaults (org_id, name, description, created_by, visibility) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [ctx.org.id, name, description, ctx.user.id, visibility],
    );
    await audit(db, ctx.org.id, ctx.user.id, "vault.created", name, { vaultId: r.rows[0].id, visibility });
    return r.rows[0].id;
  });
  return json({ id });
});
