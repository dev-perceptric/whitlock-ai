import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { changeRequest, deleteRequest } from "@/lib/record-requests";

/** Change a records request: its details, its wording, when it was sent, or what came back. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => changeRequest(db, ctx.org.id, ctx.user.id, id, body));
  return json({ ok: true });
});

/** Delete a draft. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => deleteRequest(db, ctx.org.id, ctx.user.id, id));
  return json({ ok: true });
});
