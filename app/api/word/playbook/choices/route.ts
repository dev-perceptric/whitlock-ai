import { isUuid, withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError } from "@/lib/errors";
import { json, readJson } from "@/lib/http";
import { choicesInput, recordChoices } from "@/lib/playbook-choices";
import { getPlaybook } from "@/lib/playbooks";
import { wordRoute } from "@/lib/word-route";

/** Count the fixes applied or skipped in Word. */
export const POST = wordRoute(async (req, ctx) => {
  const body = await readJson(req);
  const playbookId = body.playbookId;
  if (!isUuid(playbookId)) throw new HttpError(BAD_REQUEST, "Pick a playbook.");
  const choices = choicesInput(body.choices);
  const saved = await withOrg(ctx.org.id, async (db) => {
    const pb = await getPlaybook(db, playbookId);
    if (!pb) throw new HttpError(BAD_REQUEST, "Playbook not found.");
    return recordChoices(db, ctx.org.id, ctx.user.id, pb.id, null, choices);
  });
  return json({ saved });
});
