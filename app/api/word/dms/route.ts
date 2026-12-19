import { withOrg } from "@/lib/db";
import { wordTargets } from "@/lib/dms";
import { json } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

const MAX_QUERY = 200;

/** Word files the person can save back to iManage or NetDocuments. */
export const GET = wordRoute(async (req, ctx) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, MAX_QUERY);
  return json({ files: await withOrg(ctx.org.id, (db) => wordTargets(db, ctx.user.id, q)) });
});
