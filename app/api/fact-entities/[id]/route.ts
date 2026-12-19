import { withOrg } from "@/lib/db";
import { updateEntity } from "@/lib/facts";
import { json, readJson, route } from "@/lib/http";

/** Rename a person or organization, or fix their role. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => updateEntity(db, ctx.user.id, id, body));
  return json({ ok: true });
});
