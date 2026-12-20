import { withOrg } from "@/lib/db";
import { ensureDemand, getMatter } from "@/lib/matters";
import { moneyField } from "@/lib/matter-input";
import { HttpError, json, readJson, route } from "@/lib/http";

/** Set the settlement amount the letter asks for. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const amount = moneyField(body.amount, "Demand amount");
  await withOrg(ctx.org.id, async (db) => {
    if (!(await getMatter(db, id))) throw new HttpError(404, "Matter not found.");
    const { demand } = await ensureDemand(db, ctx.org.id, ctx.user.id, id);
    await db.query("UPDATE demands SET amount = $2, updated_at = now() WHERE id = $1", [demand.id, amount]);
  });
  return json({ ok: true });
});
