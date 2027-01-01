import { audit } from "@/lib/audit";
import { removeClause, requireClauseChange, updateClause } from "@/lib/clauses";
import { withOrg } from "@/lib/db";
import { json, readJson, route } from "@/lib/http";
import { isAdmin } from "@/lib/roles";

/** Change a clause. Its author or a firm admin. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const clause = await withOrg(ctx.org.id, async (db) => {
    await requireClauseChange(db, ctx.user.id, isAdmin(ctx.role), id);
    const c = await updateClause(db, ctx.user.id, id, body);
    await audit(db, ctx.org.id, ctx.user.id, "clause.changed", c.name, { clauseId: id });
    return c;
  });
  return json({ clause });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, async (db) => {
    await requireClauseChange(db, ctx.user.id, isAdmin(ctx.role), id);
    const name = await removeClause(db, id);
    await audit(db, ctx.org.id, ctx.user.id, "clause.removed", name, { clauseId: id });
  });
  return json({ ok: true });
});
