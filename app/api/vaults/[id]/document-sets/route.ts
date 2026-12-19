import { withOrg } from "@/lib/db";
import { startDocumentSet } from "@/lib/document-set";
import { json, readJson, route, str } from "@/lib/http";

const ID_MAX = 64;

/** Draft a document set from a term sheet in this Vault. The drafting runs in the background. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const termSheetId = str(body.termSheetId, "Term sheet", ID_MAX);
  const setId = await withOrg(ctx.org.id, (db) => startDocumentSet(db, ctx.org.id, ctx.user.id, id, termSheetId));
  return json({ setId });
});
