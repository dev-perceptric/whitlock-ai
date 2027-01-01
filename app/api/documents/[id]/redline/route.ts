import { audit } from "@/lib/audit";
import { assertWritable } from "@/lib/billing";
import { withOrg } from "@/lib/db";
import { DOCX_MIME } from "@/lib/docx";
import { BAD_REQUEST, fileResponse, FORBIDDEN, HttpError, json, readJson, route } from "@/lib/http";
import { applyRedline } from "@/lib/redline";
import { parseEdits, skippedList, SKIPPED_HEADER } from "@/lib/redline-input";
import { redlineName, redlineSource } from "@/lib/redline-source";
import { ingestFile } from "@/lib/vaults";

/**
 * Write the accepted edits into the Word file as tracked changes.
 * { save: true } stores it in the same Vault folder; otherwise it downloads.
 * Edits that could not be made come back with the reason.
 */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const edits = parseEdits(body.edits);
  const { doc, file, canEdit } = await redlineSource(ctx.org.id, ctx.user.id, id);
  if (body.save) {
    if (!canEdit) throw new HttpError(FORBIDDEN, "You can read this Vault but not add files to it. Please download the Word file instead.");
    await assertWritable(ctx.org.id);
  }
  const { file: out, applied, why } = await applyRedline(file, edits);
  const skipped = skippedList(why);
  const name = redlineName(doc.filename);
  const log = (action: string) =>
    withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, action, doc.filename, { documentId: doc.id, edits: applied.filter(Boolean).length, skipped: skipped.length }));
  if (!body.save) {
    await log("redline.downloaded");
    const res = fileResponse(out, name, DOCX_MIME);
    if (skipped.length) res.headers.set(SKIPPED_HEADER, JSON.stringify(skipped));
    return res;
  }
  const result = await ingestFile(ctx.org.id, ctx.user.id, doc.vault_id, new File([new Uint8Array(out)], name, { type: DOCX_MIME }), doc.folder_id);
  if (!result.ok) throw new HttpError(BAD_REQUEST, result.error ?? "Could not save the redline.");
  await log("redline.saved");
  return json({ documentId: result.documentId, filename: result.filename, applied, skipped });
}, { always: true });
