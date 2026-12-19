import { requireVault } from "@/lib/access";
import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, notFound, readJson, route } from "@/lib/http";
import { requirePlaybook, ruleQuestion } from "@/lib/playbooks";

const LABEL_MAX = 60;
const NAME_MAX = 120;

/** Make a review table in a Vault with one column per playbook rule. Running it fills one row per file. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Playbook");
  const body = await readJson(req);
  if (!isUuid(body.vaultId)) throw new HttpError(BAD_REQUEST, "Pick a Vault.");
  const vaultId = body.vaultId;
  const tableId = await withOrg(ctx.org.id, async (db) => {
    const pb = await requirePlaybook(db, ctx, id, "see");
    await requireVault(db, ctx.user.id, vaultId, "edit");
    const name = `${pb.name} check`.slice(0, NAME_MAX);
    const t = await db.query<{ id: string }>("INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, $3, $4) RETURNING id", [
      ctx.org.id,
      vaultId,
      name,
      ctx.user.id,
    ]);
    await Promise.all(
      pb.rules.map((r, i) =>
        db.query("INSERT INTO review_columns (org_id, table_id, label, question, kind, position) VALUES ($1, $2, $3, $4, 'playbook', $5)", [
          ctx.org.id,
          t.rows[0].id,
          r.clause.slice(0, LABEL_MAX),
          ruleQuestion(r),
          i + 1,
        ]),
      ),
    );
    await audit(db, ctx.org.id, ctx.user.id, "review.created", name, { tableId: t.rows[0].id, playbookId: pb.id });
    return t.rows[0].id;
  });
  return json({ id: tableId, vaultId });
});
