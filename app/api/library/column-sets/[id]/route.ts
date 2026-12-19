import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { columnSetInput, requireChange } from "@/lib/library";
import { json, notFound, readJson, route } from "@/lib/http";

/** Rename a column set or change its columns. Leave columns out to keep them. */
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Column set");
  const input = columnSetInput(await readJson(req), false);
  await withOrg(ctx.org.id, async (db) => {
    await requireChange(db, ctx, "column_sets", id);
    await db.query(
      "UPDATE column_sets SET name = $2, description = $3, columns = COALESCE($4::jsonb, columns), updated_at = now() WHERE id = $1",
      [id, input.name, input.description, input.columns ? JSON.stringify(input.columns) : null],
    );
    await audit(db, ctx.org.id, ctx.user.id, "columns.updated", input.name, { setId: id });
  });
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Column set");
  await withOrg(ctx.org.id, async (db) => {
    await requireChange(db, ctx, "column_sets", id);
    const r = await db.query<{ name: string }>("DELETE FROM column_sets WHERE id = $1 RETURNING name", [id]);
    await audit(db, ctx.org.id, ctx.user.id, "columns.deleted", r.rows[0]?.name ?? "", { setId: id });
  });
  return json({ ok: true });
});
