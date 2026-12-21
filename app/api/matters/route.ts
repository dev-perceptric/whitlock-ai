import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { json, readJson, route } from "@/lib/http";
import { matterFields } from "@/lib/matter-input";

/** Create a matter and its own Vault for the case records. */
export const POST = route(async (req, ctx) => {
  const f = matterFields(await readJson(req));
  const id = await withOrg(ctx.org.id, async (db) => {
    const v = await db.query<{ id: string }>(
      "INSERT INTO vaults (org_id, name, description, created_by) VALUES ($1, $2, $3, $4) RETURNING id",
      [ctx.org.id, `${f.title} records`, `Records for the matter ${f.title}`, ctx.user.id],
    );
    const r = await db.query<{ id: string }>(
      `INSERT INTO matters (org_id, vault_id, title, client_name, incident, incident_date, state, insurer, claim_number, policy_limit, sol_date, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [ctx.org.id, v.rows[0].id, f.title, f.client_name, f.incident, f.incident_date, f.state, f.insurer, f.claim_number, f.policy_limit, f.sol_date, ctx.user.id],
    );
    await audit(db, ctx.org.id, ctx.user.id, "matter.created", f.title as string, { matterId: r.rows[0].id });
    return r.rows[0].id;
  });
  return json({ id });
});
