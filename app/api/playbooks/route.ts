import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createPlaybook, listPlaybooks, playbookInput } from "@/lib/playbooks";
import { json, readJson, route } from "@/lib/http";

/** The firm's playbooks. */
export const GET = route(async (_req, ctx) => {
  const list = await withOrg(ctx.org.id, listPlaybooks);
  return json({ playbooks: list.map((p) => ({ id: p.id, name: p.name, contractType: p.contract_type, rules: p.rule_count })) });
});

export const POST = route(async (req, ctx) => {
  const input = playbookInput(await readJson(req));
  const id = await withOrg(ctx.org.id, async (db) => {
    const pid = await createPlaybook(db, ctx.org.id, ctx.user.id, input);
    await audit(db, ctx.org.id, ctx.user.id, "playbook.created", input.name, { playbookId: pid, rules: input.rules.length });
    return pid;
  });
  return json({ id });
});
