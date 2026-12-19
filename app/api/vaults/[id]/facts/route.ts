import { requireVault } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { addFact, issuesOf, latestRun, listEntities, listFacts } from "@/lib/facts";
import { json, readJson, route } from "@/lib/http";

/** The Vault's facts table: people and organizations, dated events, and the last read. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const sp = new URL(req.url).searchParams;
  const data = await withOrg(ctx.org.id, async (db) => {
    await requireVault(db, ctx.user.id, id, "see");
    return {
      entities: await listEntities(db, id),
      facts: await listFacts(db, id, { person: sp.get("person") ?? "", issue: sp.get("issue") ?? "" }),
      issues: await issuesOf(db, id),
      run: await latestRun(db, id),
    };
  });
  return json(data);
});

/** Add a fact by hand. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const factId = await withOrg(ctx.org.id, (db) => addFact(db, ctx.org.id, ctx.user.id, id, body));
  return json({ id: factId });
});
