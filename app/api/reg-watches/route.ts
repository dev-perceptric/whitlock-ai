import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { addWatch, listWatches, watchInput } from "@/lib/reg-watch";

/** The firm's regulation watch topics and what each one found. */
export const GET = route(async (_req, ctx) => withOrg(ctx.org.id, async (db) => json({ watches: await listWatches(db, ctx.user.id) })));

export const POST = route(async (req, ctx) => {
  const w = watchInput(await readJson(req));
  return withOrg(ctx.org.id, async (db) => {
    const id = await addWatch(db, ctx.org.id, ctx.user.id, w);
    await audit(db, ctx.org.id, ctx.user.id, "watch.added", w.topic, { watchId: id, source: w.source });
    return json({ id });
  });
});
