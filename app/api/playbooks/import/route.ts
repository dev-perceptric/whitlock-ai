import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, route } from "@/lib/http";
import { detectType, extractPages, MAX_UPLOAD_BYTES } from "@/lib/parse";
import { importRules } from "@/lib/playbook-import";

export const maxDuration = 300;

/** Read a firm's own playbook file and turn it into rules. The file is not kept, and nothing is saved until a person checks the rules. */
export const POST = route(async (req, ctx) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size) throw new HttpError(BAD_REQUEST, "Choose your playbook file.");
  const type = detectType(file.name);
  if (!type) throw new HttpError(BAD_REQUEST, "Use a Word (.docx), PDF or text file.");
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(BAD_REQUEST, "This file is over 25 MB. Please try a smaller one.");
  const pages = await extractPages(Buffer.from(await file.arrayBuffer()), type).catch(() => {
    throw new HttpError(BAD_REQUEST, "This file could not be read. It may be damaged or locked with a password.");
  });
  const result = await importRules(file.name, pages);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "playbook.imported", file.name, { rules: result.rules.length }));
  return json(result);
});
