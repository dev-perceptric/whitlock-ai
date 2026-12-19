import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { promptInput, requireChange } from "@/lib/library";
import { json, notFound, readJson, route } from "@/lib/http";

export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Prompt");
  const { title, prompt } = promptInput(await readJson(req));
  await withOrg(ctx.org.id, async (db) => {
    await requireChange(db, ctx, "saved_prompts", id);
    await db.query("UPDATE saved_prompts SET title = $2, prompt = $3, updated_at = now() WHERE id = $1", [id, title, prompt]);
    await audit(db, ctx.org.id, ctx.user.id, "prompt.updated", title, { promptId: id });
  });
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Prompt");
  await withOrg(ctx.org.id, async (db) => {
    await requireChange(db, ctx, "saved_prompts", id);
    const r = await db.query<{ title: string }>("DELETE FROM saved_prompts WHERE id = $1 RETURNING title", [id]);
    await audit(db, ctx.org.id, ctx.user.id, "prompt.deleted", r.rows[0]?.title ?? "", { promptId: id });
  });
  return json({ ok: true });
});
