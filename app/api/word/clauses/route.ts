import { audit } from "@/lib/audit";
import { listClauses, saveClause } from "@/lib/clauses";
import { withOrg } from "@/lib/db";
import { json, readJson } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

/** Search the clause library from Word. */
export const GET = wordRoute(async (req, ctx) => {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return json({ clauses: await withOrg(ctx.org.id, (db) => listClauses(db, ctx.user.id, q)) });
});

/** Save the selected text in Word as a clause. */
export const POST = wordRoute(async (req, ctx) => {
  const body = await readJson(req);
  const clause = await withOrg(ctx.org.id, async (db) => {
    const c = await saveClause(db, ctx.org.id, ctx.user.id, { ...body, sourceDocumentId: null });
    await audit(db, ctx.org.id, ctx.user.id, "clause.saved", c.name, { clauseId: c.id, from: "word" });
    return c;
  });
  return json({ clause });
});
