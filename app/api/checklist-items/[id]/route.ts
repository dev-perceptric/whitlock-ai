import { removeItem, updateItem } from "@/lib/checklist";
import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";

/** Change an item: its status, notes, who is responsible, or its wording. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  return json({ item: await withOrg(ctx.org.id, (db) => updateItem(db, ctx.user.id, id, body)) });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => removeItem(db, ctx.user.id, id));
  return json({ ok: true });
});
