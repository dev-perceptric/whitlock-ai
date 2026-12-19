import { withOrg } from "@/lib/db";
import { askFacts } from "@/lib/facts";
import { json, readJson, route } from "@/lib/http";

export const maxDuration = 300;

/** Ask who knew what, when. The answer cites the facts and their files. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const answer = await withOrg(ctx.org.id, (db) => askFacts(db, ctx.org.id, ctx.user.id, id, body));
  return json(answer);
});
