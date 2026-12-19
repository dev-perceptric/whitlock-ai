import { withOrg } from "@/lib/db";
import { removeFact, updateFact } from "@/lib/facts";
import { json, readJson, route } from "@/lib/http";

export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => updateFact(db, ctx.org.id, ctx.user.id, id, body));
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => removeFact(db, ctx.user.id, id));
  return json({ ok: true });
});
