import { canEditVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { draftDocx } from "@/lib/court-docx";
import { readCourt } from "@/lib/court-paper";
import { DOCX_MIME, safeFilename, sourceNumbers } from "@/lib/docx";
import { json, NOT_FOUND, notFound, readJson, route, str, UNPROCESSABLE } from "@/lib/http";
import { ingestFile } from "@/lib/vaults";

const MAX_TITLE = 200;
const MAX_MARKDOWN = 400_000;

/** Save a Markdown draft into a Vault as a Word file. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id) || !(await withOrg(ctx.org.id, (db) => canEditVault(db, ctx.user.id, id)))) throw notFound("Vault");
  const body = await readJson(req);
  const title = str(body.title, "Title", MAX_TITLE, false) || "Draft";
  const markdown = str(body.markdown, "Draft", MAX_MARKDOWN);
  const data = await draftDocx(markdown, title, readCourt(body.court), sourceNumbers(body.sources));
  const file = new File([new Uint8Array(data)], safeFilename(title, ".docx"), { type: DOCX_MIME });
  const result = await ingestFile(ctx.org.id, ctx.user.id, id, file);
  if (!result.ok) return json({ error: result.error ?? "Could not save the draft." }, result.documentId ? UNPROCESSABLE : NOT_FOUND);
  return json({ documentId: result.documentId, filename: result.filename });
});
