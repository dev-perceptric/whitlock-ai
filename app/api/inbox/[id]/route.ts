import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";
import { setInboxDone } from "@/lib/inbox-triage";

/** Mark an email handled, or not. Only the person's own. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Email");
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => setInboxDone(db, ctx.user.id, id, body.done === true));
  return json({ ok: true });
});
