import { requireDoc } from "@/lib/access";
import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route, str } from "@/lib/http";
import { draftRules } from "@/lib/playbook-ai";
import { getDocumentPages } from "@/lib/vaults";

export const maxDuration = 300;
const MIN_EXAMPLES = 1;
const MAX_EXAMPLES = 10;
const TYPE_MAX = 80;

/** Draft playbook rules from signed example contracts. Nothing is saved until a person reviews the rules. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const contractType = str(body.contractType, "Contract type", TYPE_MAX, false);
  const ids = Array.isArray(body.documentIds) ? Array.from(new Set(body.documentIds.filter(isUuid))) : [];
  if (ids.length < MIN_EXAMPLES || ids.length > MAX_EXAMPLES) throw new HttpError(BAD_REQUEST, `Pick ${MIN_EXAMPLES} to ${MAX_EXAMPLES} example contracts.`);
  const docs = await withOrg(ctx.org.id, async (db) => {
    const list = await Promise.all(
      ids.map(async (id) => {
        const doc = await requireDoc(db, ctx.user.id, id, "see");
        return { id, filename: doc.filename, pages: await getDocumentPages(db, id) };
      }),
    );
    await audit(db, ctx.org.id, ctx.user.id, "playbook.drafted", contractType || "Playbook", { documentIds: ids });
    return list;
  });
  const rules = await draftRules(contractType, docs);
  return json({ rules });
});
