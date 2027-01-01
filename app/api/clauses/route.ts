import { audit } from "@/lib/audit";
import { listClauses, saveClause } from "@/lib/clauses";
import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";

/** The firm's clause library. ?q= searches, ?kind= filters by type. */
export const GET = route(async (req, ctx) => {
  const u = new URL(req.url);
  const clauses = await withOrg(ctx.org.id, (db) => listClauses(db, ctx.user.id, u.searchParams.get("q") ?? "", u.searchParams.get("kind") ?? ""));
  return json({ clauses });
});

/** Save a clause to the library. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const clause = await withOrg(ctx.org.id, async (db) => {
    const c = await saveClause(db, ctx.org.id, ctx.user.id, body);
    await audit(db, ctx.org.id, ctx.user.id, "clause.saved", c.name, { clauseId: c.id, documentId: c.source_document_id });
    return c;
  });
  return json({ clause });
});
