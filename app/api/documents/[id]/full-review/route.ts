import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { fullReview, pickPlaybook, saveFullReview } from "@/lib/full-review";
import { json, readJson, route } from "@/lib/http";
import { ruleStats } from "@/lib/playbook-choices";
import { readDocx } from "@/lib/redline";
import { redlineSource } from "@/lib/redline-source";
import { inScope } from "@/lib/usage";

export const maxDuration = 300;

/** Playbook check, risk review and proofread in one click. The result is kept with the document. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const { doc, file } = await redlineSource(ctx.org.id, ctx.user.id, id);
  const { paragraphs, labels, unread } = await readDocx(file);
  const docType = await withOrg(ctx.org.id, async (db) => (await db.query<{ doc_type: string }>("SELECT doc_type FROM documents WHERE id = $1", [doc.id])).rows[0]?.doc_type ?? "");
  const pb = await withOrg(ctx.org.id, (db) => pickPlaybook(db, isUuid(body.playbookId) ? body.playbookId : null, docType, doc.filename));
  const review = await inScope({ documentId: doc.id }, () =>
    fullReview(paragraphs, doc.filename, pb, () => (pb ? withOrg(ctx.org.id, (db) => ruleStats(db, pb.id)) : Promise.resolve({})), unread, labels),
  );
  const reviewId = await withOrg(ctx.org.id, async (db) => {
    const rid = await saveFullReview(db, ctx.org.id, ctx.user.id, { id: doc.id, filename: doc.filename }, review);
    const high = review.issues.filter((i) => i.severity === "high").length;
    await audit(db, ctx.org.id, ctx.user.id, "review.full", doc.filename, { documentId: doc.id, reviewId: rid, issues: review.issues.length, high, playbookId: pb?.id ?? null });
    return rid;
  });
  return json({ reviewId, ...review });
});
