import { audit } from "@/lib/audit";
import { getChecklist, removeChecklist } from "@/lib/checklist";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";

export const GET = route<{ id: string }>(async (_req, ctx, { id }) => json({ checklist: await withOrg(ctx.org.id, (db) => getChecklist(db, ctx.user.id, id)) }));

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, async (db) => {
    const title = await removeChecklist(db, ctx.user.id, id);
    await audit(db, ctx.org.id, ctx.user.id, "checklist.removed", title, { checklistId: id });
  });
  return json({ ok: true });
});
