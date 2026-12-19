import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { json, readJson, route, str } from "@/lib/http";
import { requireOpenMatter } from "@/lib/matters";

const VISIBILITY = new Set(["firm", "private", "matter"]);

export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const name = str(body.name, "Vault name", 120);
  const description = str(body.description, "Description", 500, false);
  const matterId = typeof body.matterId === "string" && body.matterId ? body.matterId : null;
  const visibility = VISIBILITY.has(String(body.visibility)) && (matterId || body.visibility !== "matter") ? String(body.visibility) : "private";
  const id = await withOrg(ctx.org.id, async (db) => {
    if (matterId) await requireOpenMatter(db, ctx.user.id, matterId);
    const r = await db.query<{ id: string }>(
      "INSERT INTO vaults (org_id, name, description, created_by, visibility, matter_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [ctx.org.id, name, description, ctx.user.id, visibility, matterId],
    );
    await audit(db, ctx.org.id, ctx.user.id, "vault.created", name, { vaultId: r.rows[0].id, visibility, matterId });
    return r.rows[0].id;
  });
  return json({ id });
});
