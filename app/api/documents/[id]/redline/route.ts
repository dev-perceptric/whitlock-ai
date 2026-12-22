import { audit } from "@/lib/audit";
import { assertWritable } from "@/lib/billing";
import { withOrg } from "@/lib/db";
import { DOCX_MIME } from "@/lib/docx";
import { BAD_REQUEST, fileResponse, FORBIDDEN, HttpError, json, readJson, route } from "@/lib/http";
import { applyRedline, type Edit } from "@/lib/redline";
import { redlineName, redlineSource } from "@/lib/redline-source";
import { ingestFile } from "@/lib/vaults";

const MAX_EDITS = 60;
const MAX_TEXT = 4000;

function parseEdits(value: unknown): Edit[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_EDITS) throw new HttpError(BAD_REQUEST, "Pick at least one edit.");
  return value.map((v) => {
    const e = (v ?? {}) as Record<string, unknown>;
    const find = typeof e.find === "string" ? e.find : "";
    const replace = typeof e.replace === "string" ? e.replace : "";
    const reason = typeof e.reason === "string" ? e.reason : "";
    if (!find || find.length > MAX_TEXT || replace.length > MAX_TEXT || reason.length > MAX_TEXT) throw new HttpError(BAD_REQUEST, "An edit is not valid.");
    return { find, replace, reason };
  });
}

/**
 * Write the accepted edits into the Word file as tracked changes.
 * { save: true } stores it in the same Vault folder; otherwise it downloads.
 */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const edits = parseEdits(body.edits);
  const { doc, file, canEdit } = await redlineSource(ctx.org.id, ctx.user.id, id);
  const { file: out, applied } = await applyRedline(file, edits);
  const name = redlineName(doc.filename);
  const count = applied.filter(Boolean).length;
  await withOrg(ctx.org.id, (db) =>
    audit(db, ctx.org.id, ctx.user.id, body.save ? "redline.saved" : "redline.downloaded", doc.filename, { documentId: doc.id, edits: count }),
  );
  if (!body.save) return fileResponse(out, name, DOCX_MIME);
  if (!canEdit) throw new HttpError(FORBIDDEN, "You can read this Vault but not add files to it. Please download the Word file instead.");
  await assertWritable(ctx.org.id);
  const result = await ingestFile(ctx.org.id, ctx.user.id, doc.vault_id, new File([new Uint8Array(out)], name, { type: DOCX_MIME }), doc.folder_id);
  if (!result.ok) throw new HttpError(BAD_REQUEST, result.error ?? "Could not save the redline.");
  return json({ documentId: result.documentId, filename: result.filename, applied });
}, { always: true });
