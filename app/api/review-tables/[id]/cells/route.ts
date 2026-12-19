import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { actorOf, editCell, tableFor } from "@/lib/review-team";

/** Change a cell's answer by hand, or put the AI answer back with answer null. */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, async (db) => {
    const table = await tableFor(db, ctx.user.id, id, "edit");
    await editCell(db, actorOf(ctx, req), table, { columnId: body.columnId, documentId: body.documentId, answer: body.answer ?? null });
  });
  return json({ ok: true });
});
