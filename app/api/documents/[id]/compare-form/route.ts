import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { readDocx } from "@/lib/redline";
import { redlineSource } from "@/lib/redline-source";
import { compareWithForm, cutNote, getForm } from "@/lib/standard-forms";
import { inScope } from "@/lib/usage";

export const maxDuration = 300;

/** Set this document next to one of the firm's standard forms, clause by clause. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const formId = body.formId;
  if (!isUuid(formId)) throw new HttpError(BAD_REQUEST, "Pick a standard form.");
  const form = await withOrg(ctx.org.id, (db) => getForm(db, ctx.user.id, formId));
  const theirs = await redlineSource(ctx.org.id, ctx.user.id, id);
  const ours = await redlineSource(ctx.org.id, ctx.user.id, form.document_id);
  const [oursRead, theirsRead] = [await readDocx(ours.file), await readDocx(theirs.file)];
  const clauses = await inScope({ documentId: theirs.doc.id }, () =>
    compareWithForm(
      { filename: ours.doc.filename, paragraphs: oursRead.paragraphs },
      { filename: theirs.doc.filename, paragraphs: theirsRead.paragraphs },
    ),
  );
  await withOrg(ctx.org.id, (db) =>
    audit(db, ctx.org.id, ctx.user.id, "form.compared", theirs.doc.filename, { documentId: theirs.doc.id, formId: form.id, clauses: clauses.length }),
  );
  const unread = [theirsRead.unread, cutNote("your form", oursRead.paragraphs), cutNote("their document", theirsRead.paragraphs)].filter(Boolean).join(" ");
  return json({ form: { id: form.id, contract_type: form.contract_type, filename: form.filename }, clauses, unread });
});
