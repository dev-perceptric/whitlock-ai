import { withOrg } from "@/lib/db";
import { keepDuplicate, removeFact, setCounted, updateFact } from "@/lib/facts";
import { json, readJson, route } from "@/lib/http";

/** Edit a fact. A body with only "counted" or "duplicate_ok" settles a bill and changes nothing else. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => {
    if (typeof body.counted === "boolean") return setCounted(db, ctx.user.id, id, body.counted);
    if (body.duplicate_ok === true) return keepDuplicate(db, ctx.user.id, id);
    return updateFact(db, ctx.org.id, ctx.user.id, id, body);
  });
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => removeFact(db, ctx.user.id, id));
  return json({ ok: true });
});
