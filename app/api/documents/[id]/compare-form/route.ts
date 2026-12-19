import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { docxParagraphs } from "@/lib/redline";
import { redlineSource } from "@/lib/redline-source";
import { compareWithForm, getForm } from "@/lib/standard-forms";
import { inScope } from "@/lib/usage";

export const maxDuration = 300;

/** Set this document next to one of the firm's standard forms, clause by clause. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const formId = body.formId;
  if (!isUuid(formId)) throw new HttpError(BAD_REQUEST, "Pick a standard form.");
  const form = await withOrg(ctx.org.id, (db) => getForm(db, formId));
  const theirs = await redlineSource(ctx.org.id, ctx.user.id, id);
  const ours = await redlineSource(ctx.org.id, ctx.user.id, form.document_id);
  const clauses = await inScope({ documentId: theirs.doc.id }, async () =>
    compareWithForm(
      { filename: ours.doc.filename, paragraphs: await docxParagraphs(ours.file) },
      { filename: theirs.doc.filename, paragraphs: await docxParagraphs(theirs.file) },
    ),
  );
  await withOrg(ctx.org.id, (db) =>
    audit(db, ctx.org.id, ctx.user.id, "form.compared", theirs.doc.filename, { documentId: theirs.doc.id, formId: form.id, clauses: clauses.length }),
  );
  return json({ form: { id: form.id, contract_type: form.contract_type, filename: form.filename }, clauses });
});
