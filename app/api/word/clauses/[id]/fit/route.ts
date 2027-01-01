import { adaptClause, getClause } from "@/lib/clauses";
import { withOrg } from "@/lib/db";
import { json, readJson } from "@/lib/http";
import { MAX_DOC_CHARS } from "@/lib/addin";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 120;

/** A saved clause rewritten with the open document's defined terms, ready to insert at the cursor. */
export const POST = wordRoute(async (req, ctx) => {
  const id = new URL(req.url).pathname.split("/").slice(-2)[0];
  const body = await readJson(req);
  const clause = await withOrg(ctx.org.id, (db) => getClause(db, ctx.user.id, id));
  const text = typeof body.text === "string" ? body.text.slice(0, MAX_DOC_CHARS) : "";
  return json({ clause: { id: clause.id, name: clause.name }, ...(await adaptClause(clause.body, text)) });
});
