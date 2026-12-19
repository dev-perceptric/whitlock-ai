import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { MAX_TEAM, requireFirmUsers, requireLead } from "@/lib/matters";

const ROLES = new Set(["lead", "member"]);

/** Set the matter team. Leads and firm admins only. People behind the wall cannot join. */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const raw = Array.isArray(body.members) ? body.members.slice(0, MAX_TEAM) : [];
  const wanted = raw
    .map((m) => (m ?? {}) as Record<string, unknown>)
    .filter((m) => typeof m.userId === "string" && ROLES.has(String(m.role)))
    .map((m) => ({ userId: String(m.userId), role: String(m.role) }));
  if (!wanted.some((w) => w.role === "lead")) throw new HttpError(BAD_REQUEST, "A matter needs at least one lead.");
  await withOrg(ctx.org.id, async (db) => {
    const m = await requireLead(db, ctx.user.id, ctx.role, id);
    await requireFirmUsers(db, ctx.org.id, wanted.map((w) => w.userId));
    const walled = await db.query("SELECT 1 FROM walls WHERE matter_id = $1 AND user_id = ANY($2::uuid[])", [id, wanted.map((w) => w.userId)]);
    if (walled.rows.length) throw new HttpError(BAD_REQUEST, "Someone you added is behind this matter's ethical wall.");
    await db.query("DELETE FROM matter_members WHERE matter_id = $1", [id]);
    await db.query(
      `INSERT INTO matter_members (org_id, matter_id, user_id, role, added_by)
       SELECT $1, $2, w.user_id, w.role, $3 FROM unnest($4::uuid[], $5::text[]) AS w(user_id, role)`,
      [ctx.org.id, id, ctx.user.id, wanted.map((w) => w.userId), wanted.map((w) => w.role)],
    );
    await audit(db, ctx.org.id, ctx.user.id, "matter.team", m.name, { matterId: id, members: wanted.length });
  });
  return json({ ok: true });
});
