import { withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";
import { startRerun } from "@/lib/review";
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

/** Read one file again for one column, in the background. `edited` is the hand edit the person saw, if any. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const { columnId, documentId, edited } = await readJson(req);
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const queued = await startRerun(ctx.org.id, ctx.user.id, id, { columnId: text(columnId), documentId: text(documentId), edited: text(edited) });
  if (!queued) throw notFound("Cell");
  return json({ queued: true });
});
