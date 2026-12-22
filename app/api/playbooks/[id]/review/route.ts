import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, notFound, readJson, route, str } from "@/lib/http";
import { reviewDocument } from "@/lib/playbook-ai";
import { ruleStats, sortByChoices } from "@/lib/playbook-choices";
import { requirePlaybook, saveReview } from "@/lib/playbooks";
import { docxParagraphs } from "@/lib/redline";
import { redlineSource } from "@/lib/redline-source";
import { inScope } from "@/lib/usage";

export const maxDuration = 300;
const NOTES_MAX = 2000;

/** Check one document against a playbook. The result is kept with the document. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Playbook");
  const body = await readJson(req);
  if (!isUuid(body.documentId)) throw new HttpError(BAD_REQUEST, "Pick a document.");
  const options = { strict: body.strict === true, notes: str(body.notes, "Notes", NOTES_MAX, false) };
  const pb = await withOrg(ctx.org.id, (db) => requirePlaybook(db, ctx, id, "see"));
  const { doc, file } = await redlineSource(ctx.org.id, ctx.user.id, body.documentId);
  const paragraphs = await docxParagraphs(file);
  const found = await inScope({ documentId: doc.id }, () => reviewDocument(pb.rules.map((r) => ({ ...r, id: r.id ?? "" })), doc.filename, paragraphs, options));
  const results = sortByChoices(found, await withOrg(ctx.org.id, (db) => ruleStats(db, pb.id)));
  const reviewId = await withOrg(ctx.org.id, async (db) => {
    const rid = await saveReview(db, ctx.org.id, ctx.user.id, pb, doc.id, results);
    const fails = results.filter((r) => r.status === "fails" || r.status === "missing").length;
    await audit(db, ctx.org.id, ctx.user.id, "playbook.reviewed", doc.filename, { playbookId: pb.id, documentId: doc.id, reviewId: rid, fails });
    return rid;
  });
  return json({ reviewId, results });
});
