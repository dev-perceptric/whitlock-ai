import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { KINDS, type PresetColumn } from "@/lib/presets";
import { getColumnSet } from "@/lib/library";
import { HttpError, json, readJson, route, str } from "@/lib/http";

const MAX_COLUMNS = 20;

/** Add one column ({label, question, kind}) or a preset set of columns ({preset}). */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw new HttpError(404, "Table not found.");
  const body = await readJson(req);
  const single = (): PresetColumn[] => {
    const kind = typeof body.kind === "string" && (KINDS as readonly string[]).includes(body.kind) ? (body.kind as PresetColumn["kind"]) : "text";
    return [{ label: str(body.label, "Column name", 60), question: str(body.question, "Question", 1000), kind }];
  };
  const preset = typeof body.preset === "string" ? body.preset : null;
  const singleCols = preset ? null : single();
  const ids = await withOrg(ctx.org.id, async (db) => {
    await requireTable(db, ctx.user.id, id, "edit");
    const set = preset && isUuid(preset) ? await getColumnSet(db, preset) : null;
    if (preset && !set) throw new HttpError(400, "Unknown column set.");
    const cols: PresetColumn[] = set ? set.columns : (singleCols ?? []);
    const count = await db.query<{ n: number; pos: number }>(
      "SELECT count(*)::int AS n, COALESCE(max(position), 0)::int AS pos FROM review_columns WHERE table_id = $1",
      [id],
    );
    let { n, pos } = count.rows[0];
    if (n + cols.length > MAX_COLUMNS) throw new HttpError(400, `A table can have at most ${MAX_COLUMNS} columns.`);
    const out: string[] = [];
    for (const c of cols) {
      const r = await db.query<{ id: string }>(
        "INSERT INTO review_columns (org_id, table_id, label, question, kind, position) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        [ctx.org.id, id, c.label, c.question, c.kind, ++pos],
      );
      out.push(r.rows[0].id);
      n++;
    }
    return out;
  });
  return json({ id: ids[0], ids });
});
