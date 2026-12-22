import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { requireLead, setTeam, teamInput } from "@/lib/matters";

/** Set the matter team. Leads and firm admins only. People behind the wall cannot join. */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  const wanted = teamInput((await readJson(req)).members);
  await withOrg(ctx.org.id, async (db) => {
    const m = await requireLead(db, ctx.user.id, ctx.role, id);
    await setTeam(db, ctx.org.id, ctx.user.id, m, wanted);
  });
  return json({ ok: true });
});
