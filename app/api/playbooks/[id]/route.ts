import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { canEditPlaybook, playbookInput, requirePlaybook, updatePlaybook } from "@/lib/playbooks";
import { json, notFound, readJson, route } from "@/lib/http";

export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Playbook");
  const pb = await withOrg(ctx.org.id, (db) => requirePlaybook(db, ctx, id, "see"));
  return json({ playbook: { ...pb, canEdit: canEditPlaybook(ctx, pb) } });
});

export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Playbook");
  const input = playbookInput(await readJson(req));
  await withOrg(ctx.org.id, async (db) => {
    await requirePlaybook(db, ctx, id, "edit");
    await updatePlaybook(db, ctx.org.id, id, input);
    await audit(db, ctx.org.id, ctx.user.id, "playbook.updated", input.name, { playbookId: id, rules: input.rules.length });
  });
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Playbook");
  await withOrg(ctx.org.id, async (db) => {
    const pb = await requirePlaybook(db, ctx, id, "edit");
    await db.query("DELETE FROM playbooks WHERE id = $1", [id]);
    await audit(db, ctx.org.id, ctx.user.id, "playbook.deleted", pb.name, { playbookId: id });
  });
  return json({ ok: true });
});
