import { documentAccess } from "@/lib/access";
import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { DOCX_MIME, safeFilename } from "@/lib/docx";
import { getFullReview } from "@/lib/full-review";
import { fileResponse, notFound, route } from "@/lib/http";
import { issuesListDocx } from "@/lib/issues-list";

/** The full review as a Word issues list. Only people who can see the file, or who ran the review, can get it. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Review");
  const review = await withOrg(ctx.org.id, async (db) => {
    const r = await getFullReview(db, id);
    if (!r) return null;
    const allowed = r.document_id ? !!(await documentAccess(db, ctx.user.id, r.document_id)) : r.created_by === ctx.user.id;
    if (!allowed) return null;
    await audit(db, ctx.org.id, ctx.user.id, "review.issues_exported", r.filename, { reviewId: r.id, documentId: r.document_id });
    return r;
  });
  if (!review) throw notFound("Review");
  const file = await issuesListDocx(ctx.org.name, review.filename, review.created_at, review.issues);
  return fileResponse(file, safeFilename(`${review.filename} - issues list`, ".docx"), DOCX_MIME);
});
