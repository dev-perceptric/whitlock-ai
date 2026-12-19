import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, readJson, route } from "@/lib/http";
import { choicesInput, recordChoices } from "@/lib/playbook-choices";
import { requirePlaybook } from "@/lib/playbooks";
import { redlineSource } from "@/lib/redline-source";

/** Count which suggested edits a lawyer applied and which they skipped. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Playbook");
  const body = await readJson(req);
  const choices = choicesInput(body.choices);
  const documentId = isUuid(body.documentId) ? (await redlineSource(ctx.org.id, ctx.user.id, body.documentId)).doc.id : null;
  const saved = await withOrg(ctx.org.id, async (db) => {
    const pb = await requirePlaybook(db, ctx, id, "see");
    return recordChoices(db, ctx.org.id, ctx.user.id, pb.id, documentId, choices);
  });
  return json({ saved });
});
