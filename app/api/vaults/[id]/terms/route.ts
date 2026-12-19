import { requireVault } from "@/lib/access";
import { audit } from "@/lib/audit";
import { trackVault, vaultTerms } from "@/lib/contract-terms";
import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { getVault } from "@/lib/vaults";

/** Key dates and obligations in a Vault of signed contracts. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) =>
  withOrg(ctx.org.id, async (db) => {
    const access = await requireVault(db, ctx.user.id, id, "see");
    const vault = await getVault(db, id);
    const on = await db.query<{ tracks_contracts: boolean }>("SELECT tracks_contracts FROM vaults WHERE id = $1", [id]);
    return json({ vault: { id, name: vault?.name ?? "" }, tracking: on.rows[0]?.tracks_contracts ?? false, canEdit: access.edit, canManage: access.manage, terms: await vaultTerms(db, id) });
  }),
);

/** Turn tracking on (reads every file in the Vault) or off. */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const on = body.on === true;
  return withOrg(ctx.org.id, async (db) => {
    await requireVault(db, ctx.user.id, id, "manage");
    const queued = await trackVault(db, ctx.org.id, id, on);
    const vault = await getVault(db, id);
    await audit(db, ctx.org.id, ctx.user.id, on ? "vault.tracking_on" : "vault.tracking_off", vault?.name ?? id, { vaultId: id, queued });
    return json({ ok: true, tracking: on, queued });
  });
});
