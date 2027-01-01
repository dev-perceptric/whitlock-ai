import { requireDoc } from "@/lib/access";
import { audit } from "@/lib/audit";
import { setAlert } from "@/lib/date-alerts";
import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";

/** Mark a date handled ({done: true}), undo that ({done: false}), or snooze its alert ({snoozeDays: 7}). */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Date");
  const body = await readJson(req);
  return withOrg(ctx.org.id, async (db) => {
    const t = await db.query<{ document_id: string; label: string }>("SELECT document_id, label FROM contract_terms WHERE id = $1", [id]);
    if (!t.rows[0]) throw notFound("Date");
    const doc = await requireDoc(db, ctx.user.id, t.rows[0].document_id, "see");
    const action = { done: body.done === true, snoozeDays: typeof body.snoozeDays === "number" ? body.snoozeDays : 0 };
    await setAlert(db, ctx.user.id, id, action);
    await audit(db, ctx.org.id, ctx.user.id, action.done ? "date.done" : action.snoozeDays ? "date.snoozed" : "date.reopened", doc.filename, { termId: id, label: t.rows[0].label });
    return json({ ok: true });
  });
});
