import { withOrg } from "@/lib/db";
import { getMatter, runExtractionBatch } from "@/lib/matters";
import { HttpError, json, readJson, route } from "@/lib/http";

export const maxDuration = 300;

/** Read the next few documents into the chronology. Send { rebuild: true } to start over. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson<{ rebuild?: boolean }>(req);
  if (body.rebuild) {
    const found = await withOrg(ctx.org.id, async (db) => {
      if (!(await getMatter(db, id))) return false;
      await db.query("DELETE FROM matter_scans WHERE matter_id = $1", [id]);
      return true;
    });
    if (!found) throw new HttpError(404, "Matter not found.");
  }
  const result = await runExtractionBatch(ctx.org.id, ctx.user.id, id);
  if (!result) throw new HttpError(404, "Matter not found.");
  return json(result);
});
