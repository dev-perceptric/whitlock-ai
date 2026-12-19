import { withOrg } from "@/lib/db";
import { mergeEntity } from "@/lib/facts";
import { json, readJson, route, str } from "@/lib/http";

const ID_MAX = 64;

/** Merge this person into another: the same person under two names. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const into = str(body.into, "Merge into", ID_MAX);
  await withOrg(ctx.org.id, (db) => mergeEntity(db, ctx.user.id, id, into));
  return json({ ok: true });
});
