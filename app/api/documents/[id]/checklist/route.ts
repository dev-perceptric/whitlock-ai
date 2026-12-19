import { audit } from "@/lib/audit";
import { buildChecklist, checklistsFor } from "@/lib/checklist";
import { requireDoc } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";

export const maxDuration = 300;

/** Checklists already built from this agreement. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const lists = await withOrg(ctx.org.id, async (db) => {
    await requireDoc(db, ctx.user.id, id, "see");
    return checklistsFor(db, id);
  });
  return json({ checklists: lists });
});

/** Build a closing checklist from this purchase agreement. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  const checklistId = await withOrg(ctx.org.id, async (db) => {
    const cid = await buildChecklist(db, ctx.org.id, ctx.user.id, id);
    await audit(db, ctx.org.id, ctx.user.id, "checklist.built", id, { checklistId: cid, documentId: id });
    return cid;
  });
  return json({ checklistId });
});
