import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { actorOf, assignRow, tableFor } from "@/lib/review-team";

/** Assign a row to a person, or clear it with userId null. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, async (db) => {
    const table = await tableFor(db, ctx.user.id, id, "edit");
    await assignRow(db, actorOf(ctx, req), table, body.documentId, body.userId ?? null);
  });
  return json({ ok: true });
});
