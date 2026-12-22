import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { answerMissing, undoAnswer } from "@/lib/record-answers";

/** Settle a missing record: a file covers it, or it is not needed. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => answerMissing(db, ctx.org.id, ctx.user.id, id, body));
  return json({ ok: true });
});

/** Put a settled line back on the list. */
export const DELETE = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => undoAnswer(db, ctx.org.id, ctx.user.id, id, body));
  return json({ ok: true });
});
