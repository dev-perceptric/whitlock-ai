import { saveStyle, styleInput } from "@/lib/answer-style";
import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";

/** Save how I like my chat answers. */
export const PUT = route(async (req, ctx) => {
  const style = styleInput(await readJson(req));
  await withOrg(ctx.org.id, (db) => saveStyle(db, ctx.org.id, ctx.user.id, style));
  return json({ style });
});
