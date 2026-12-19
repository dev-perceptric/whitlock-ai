import { aiMode } from "@/lib/ai";
import { audit } from "@/lib/audit";
import { assertWritable } from "@/lib/billing";
import { withOrg } from "@/lib/db";
import { DOCX_MIME } from "@/lib/docx";
import { BAD_REQUEST, fileResponse, HttpError, json, notFound, readJson, route } from "@/lib/http";
import { redlineSource } from "@/lib/redline-source";
import { isLanguage, LANGUAGES } from "@/lib/languages";
import { translateDocx, translatedName } from "@/lib/translate";
import { ingestFile } from "@/lib/vaults";

export const maxDuration = 300;

/**
 * Translate a document into another language as a Word file. Word files keep their layout.
 * { save: true } stores the copy in the same Vault folder; otherwise it downloads.
 */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  if (!isLanguage(body.to)) throw new HttpError(BAD_REQUEST, `Pick a language: ${Object.values(LANGUAGES).join(", ")}.`);
  const to = body.to;
  const { doc, file, canEdit } = await redlineSource(ctx.org.id, ctx.user.id, id);
  if (body.save && !canEdit) throw notFound("Document");
  const out = await translateDocx(file, to);
  const name = translatedName(doc.filename, to);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "document.translated", doc.filename, { documentId: doc.id, to, saved: Boolean(body.save) }));
  if (!body.save) return fileResponse(out, name, DOCX_MIME);
  await assertWritable(ctx.org.id);
  const result = await ingestFile(ctx.org.id, ctx.user.id, doc.vault_id, new File([new Uint8Array(out)], name, { type: DOCX_MIME }), doc.folder_id);
  if (!result.ok) throw new HttpError(BAD_REQUEST, result.error ?? "Could not save the translation.");
  return json({ documentId: result.documentId, filename: result.filename, demo: aiMode() === "demo" });
}, { always: true });
