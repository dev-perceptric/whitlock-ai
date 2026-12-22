import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { listMatters } from "@/lib/matters";
import { openMatter } from "@/lib/open-matter";

/** Matters the user can see. ?open=1 lists open matters only (for pickers). */
export const GET = route(async (req, ctx) => {
  const url = new URL(req.url);
  const status = url.searchParams.get("open") ? "open" : "";
  const matters = await withOrg(ctx.org.id, (db) => listMatters(db, ctx.user.id, url.searchParams.get("q") ?? "", status));
  return json({ matters: matters.map((m) => ({ id: m.id, number: m.number, name: m.name, client: m.client, status: m.status })) });
});

/** Open a new matter, with its team and, for kind "injury", its case details. See openMatter. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  return json({ id: await withOrg(ctx.org.id, (db) => openMatter(db, ctx.org.id, ctx.user.id, body)) });
});
