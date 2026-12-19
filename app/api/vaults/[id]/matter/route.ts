import { requireVault } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { json, readJson, route } from "@/lib/http";
import { requireOpenMatter } from "@/lib/matters";

/** File a Vault (and its threads) under a matter, or take it out ({matterId: null}). */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const matterId = typeof body.matterId === "string" && body.matterId ? body.matterId : null;
  await withOrg(ctx.org.id, async (db) => {
    await requireVault(db, ctx.user.id, id, "manage");
    const m = matterId ? await requireOpenMatter(db, ctx.user.id, matterId) : null;
    // A Vault shared with "the matter team" goes back to private when it leaves its matter.
    await db.query("UPDATE vaults SET matter_id = $2, visibility = CASE WHEN $2::uuid IS NULL AND visibility = 'matter' THEN 'private' ELSE visibility END WHERE id = $1", [id, matterId]);
    await db.query("UPDATE chats SET matter_id = $2 WHERE vault_id = $1", [id, matterId]);
    const name = (await db.query<{ name: string }>("SELECT name FROM vaults WHERE id = $1", [id])).rows[0]?.name ?? "";
    await audit(db, ctx.org.id, ctx.user.id, "vault.matter", name, { vaultId: id, matterId, matter: m?.name ?? null });
  });
  return json({ ok: true });
});
