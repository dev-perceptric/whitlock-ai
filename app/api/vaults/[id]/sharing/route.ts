import { requireVault } from "@/lib/access";
import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";

type Member = { user_id: string; name: string; email: string; role: "view" | "edit" };
type FirmPerson = { id: string; name: string; email: string; firm_role: string };

const ROLES = ["view", "edit"];
const MAX_MEMBERS = 500;

/** Who can see this Vault, and everyone in the firm who could be added. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const data = await withOrg(ctx.org.id, async (db) => {
    const access = await requireVault(db, ctx.user.id, id, "see");
    const v = await db.query<{ visibility: string; created_by: string | null; matter_id: string | null; matter: string | null }>(
      "SELECT v.visibility, v.created_by, v.matter_id, m.name AS matter FROM vaults v LEFT JOIN matters m ON m.id = v.matter_id WHERE v.id = $1",
      [id],
    );
    const members = await db.query<Member>(
      `SELECT m.user_id, u.name, u.email, m.role FROM vault_members m JOIN users u ON u.id = m.user_id
        WHERE m.vault_id = $1 ORDER BY u.name`,
      [id],
    );
    const people = await db.query<FirmPerson>(
      `SELECT u.id, u.name, u.email, ms.role AS firm_role FROM memberships ms JOIN users u ON u.id = ms.user_id
        WHERE ms.org_id = $1 ORDER BY u.name`,
      [ctx.org.id],
    );
    return { access, vault: v.rows[0], members: members.rows, people: people.rows };
  });
  return json({
    visibility: data.vault.visibility,
    createdBy: data.vault.created_by,
    matter: data.vault.matter_id ? { id: data.vault.matter_id, name: data.vault.matter } : null,
    canManage: data.access.manage,
    members: data.members,
    people: data.access.manage ? data.people : [],
  });
});

/** Set who can see this Vault. Only its creator or a firm admin can do this. */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const asked = ["firm", "matter"].includes(String(body.visibility)) ? String(body.visibility) : "private";
  const raw = Array.isArray(body.members) ? body.members.slice(0, MAX_MEMBERS) : [];
  const wanted = raw
    .map((m) => (m ?? {}) as Record<string, unknown>)
    .filter((m) => typeof m.userId === "string" && ROLES.includes(String(m.role)))
    .map((m) => ({ userId: String(m.userId), role: String(m.role) }));
  await withOrg(ctx.org.id, async (db) => {
    await requireVault(db, ctx.user.id, id, "manage");
    const filed = await db.query<{ matter_id: string | null }>("SELECT matter_id FROM vaults WHERE id = $1", [id]);
    if (asked === "matter" && !filed.rows[0]?.matter_id) throw new HttpError(BAD_REQUEST, "File this Vault under a matter first.");
    const visibility = asked;
    // Only people in this firm can be added.
    const firm = await db.query<{ user_id: string }>("SELECT user_id FROM memberships WHERE org_id = $1 AND user_id = ANY($2::uuid[])", [
      ctx.org.id,
      wanted.map((w) => w.userId),
    ]);
    const inFirm = new Set(firm.rows.map((r) => r.user_id));
    if (wanted.some((w) => !inFirm.has(w.userId))) throw new HttpError(BAD_REQUEST, "Everyone you add must be in this firm.");
    await db.query("UPDATE vaults SET visibility = $2 WHERE id = $1", [id, visibility]);
    await db.query("DELETE FROM vault_members WHERE vault_id = $1", [id]);
    await db.query(
      `INSERT INTO vault_members (org_id, vault_id, user_id, role, added_by)
       SELECT $1, $2, w.user_id, w.role, $3 FROM unnest($4::uuid[], $5::text[]) AS w(user_id, role)`,
      [ctx.org.id, id, ctx.user.id, wanted.map((w) => w.userId), wanted.map((w) => w.role)],
    );
    const name = (await db.query<{ name: string }>("SELECT name FROM vaults WHERE id = $1", [id])).rows[0]?.name ?? "";
    await audit(db, ctx.org.id, ctx.user.id, "vault.sharing", name, { vaultId: id, visibility, members: wanted.length });
    // People behind the matter's wall cannot be added.
    await db.query("DELETE FROM vault_members vm USING walls w WHERE vm.vault_id = $1 AND w.matter_id = $2 AND w.user_id = vm.user_id", [id, filed.rows[0]?.matter_id ?? null]);
  });
  return json({ ok: true });
});
