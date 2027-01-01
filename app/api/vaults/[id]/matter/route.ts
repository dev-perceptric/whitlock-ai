import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { fileVault } from "@/lib/matters";

/** File a Vault (and its threads) under a matter, or take it out ({matterId: null}). */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const matterId = typeof body.matterId === "string" && body.matterId ? body.matterId : null;
  const unshared = await withOrg(ctx.org.id, (db) => fileVault(db, ctx.org.id, ctx.user.id, id, matterId));
  return json({ ok: true, unshared });
});
