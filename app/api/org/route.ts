import { query, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { json, readJson, route, str } from "@/lib/http";

export const PATCH = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const name = str(body.name, "Firm name", 120);
    await query("UPDATE organizations SET name = $1 WHERE id = $2", [name, ctx.org.id]);
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "firm.renamed", name));
    return json({ ok: true });
  },
  { admin: true },
);
