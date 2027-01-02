import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { json, readJson, route, str } from "@/lib/http";
import { planRedline, readDocx } from "@/lib/redline";
import { redlineSource } from "@/lib/redline-source";
import { inScope } from "@/lib/usage";

export const maxDuration = 300;
const MAX_INSTRUCTIONS = 4000;

/** Ask Whitlock for a list of edits to a document. Nothing is written yet. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const instructions = str(body.instructions, "Instructions", MAX_INSTRUCTIONS);
  const { doc, file } = await redlineSource(ctx.org.id, ctx.user.id, id);
  const { paragraphs, labels, unread } = await readDocx(file);
  const edits = await inScope({ documentId: doc.id }, () => planRedline(instructions, doc.filename, paragraphs, labels));
  await withOrg(ctx.org.id, (db) =>
    audit(db, ctx.org.id, ctx.user.id, "redline.planned", doc.filename, { documentId: doc.id, edits: edits.length }),
  );
  return json({ edits, unread });
});
