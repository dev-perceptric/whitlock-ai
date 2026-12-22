import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireTable } from "@/lib/access";
import { columnSetInput, ensureLibrary, listColumnSets, MAX_SET_COLUMNS } from "@/lib/library";
import type { PresetColumn } from "@/lib/presets";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";

export const GET = route(async (_req, ctx) => {
  await ensureLibrary(ctx.org.id);
  const sets = await withOrg(ctx.org.id, listColumnSets);
  return json({ sets: sets.map((s) => ({ id: s.id, name: s.name, description: s.description, columns: s.columns })) });
});

/** Save a column set from a list of columns, or from a review table's columns ({tableId}). */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const tableId = typeof body.tableId === "string" ? body.tableId : null;
  const input = columnSetInput(body, !tableId);
  const id = await withOrg(ctx.org.id, async (db) => {
    const fromTable = async (tid: string): Promise<PresetColumn[]> => {
      if (!isUuid(tid)) throw new HttpError(BAD_REQUEST, "Unknown review table.");
      await requireTable(db, ctx.user.id, tid, "see");
      const r = await db.query<PresetColumn>("SELECT label, question, kind, options FROM review_columns WHERE table_id = $1 ORDER BY position", [tid]);
      return r.rows;
    };
    const columns = tableId ? await fromTable(tableId) : (input.columns ?? []);
    if (!columns.length) throw new HttpError(BAD_REQUEST, "This table has no columns to save.");
    if (columns.length > MAX_SET_COLUMNS) throw new HttpError(BAD_REQUEST, `A column set can have at most ${MAX_SET_COLUMNS} columns.`);
    const r = await db.query<{ id: string }>(
      "INSERT INTO column_sets (org_id, name, description, columns, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [ctx.org.id, input.name, input.description, JSON.stringify(columns), ctx.user.id],
    );
    await audit(db, ctx.org.id, ctx.user.id, "columns.saved", input.name, { setId: r.rows[0].id });
    return r.rows[0].id;
  });
  return json({ id });
});
