import { addItem, getChecklist } from "@/lib/checklist";
import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";

/** Add an item the agreement does not list. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const checklist = await withOrg(ctx.org.id, async (db) => {
    await addItem(db, ctx.org.id, ctx.user.id, id, body);
    return getChecklist(db, ctx.user.id, id);
  });
  return json({ checklist });
});
