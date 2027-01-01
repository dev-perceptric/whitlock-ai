import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { redlineSource } from "@/lib/redline-source";
import { listForms, markForm } from "@/lib/standard-forms";

/** The firm's standard forms. */
export const GET = route(async (_req, ctx) => json({ forms: await withOrg(ctx.org.id, (db) => listForms(db, ctx.user.id)) }));

/** Admins mark a file as the firm's form for one contract type. */
export const POST = route(
  async (req, ctx) => {
    const body = await readJson(req);
    if (typeof body.documentId !== "string") throw new HttpError(BAD_REQUEST, "Pick a file.");
    const { doc } = await redlineSource(ctx.org.id, ctx.user.id, body.documentId);
    const id = await withOrg(ctx.org.id, async (db) => {
      const formId = await markForm(db, ctx.org.id, ctx.user.id, doc.id, body);
      await audit(db, ctx.org.id, ctx.user.id, "form.marked", doc.filename, { documentId: doc.id, contractType: String(body.contractType) });
      return formId;
    });
    return json({ id });
  },
  { admin: true },
);
