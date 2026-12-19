import { canEditVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { safeFilename } from "@/lib/docx";
import { readFiling } from "@/lib/edgar";
import { BAD_REQUEST, HttpError, json, NOT_FOUND, notFound, readJson, route, str, UNPROCESSABLE } from "@/lib/http";
import { ingestFile } from "@/lib/vaults";

const MAX_TITLE = 200;
const MAX_URL = 500;
const SEC_ARCHIVES = "https://www.sec.gov/Archives/edgar/data/";

async function download(url: string): Promise<string> {
  try {
    return await readFiling(url);
  } catch {
    throw new HttpError(BAD_REQUEST, "Could not download this filing from SEC EDGAR. Please try again.");
  }
}

/** Save an SEC filing into a Vault as a text file, so it can be searched and cited. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id) || !(await withOrg(ctx.org.id, (db) => canEditVault(db, ctx.user.id, id)))) throw notFound("Vault");
  const body = await readJson(req);
  const url = str(body.url, "Filing link", MAX_URL);
  if (!url.startsWith(SEC_ARCHIVES)) throw new HttpError(BAD_REQUEST, "Only SEC EDGAR filing links can be saved.");
  const title = str(body.title, "Title", MAX_TITLE, false) || "SEC filing";
  const text = await download(url);
  if (!text.trim()) throw new HttpError(BAD_REQUEST, "This filing has no text to save.");
  const file = new File([`${title}\nSource: ${url}\n\n${text}`], safeFilename(title, ".txt"), { type: "text/plain" });
  const result = await ingestFile(ctx.org.id, ctx.user.id, id, file);
  if (!result.ok) return json({ error: result.error ?? "Could not save the filing." }, result.documentId ? UNPROCESSABLE : NOT_FOUND);
  return json({ documentId: result.documentId, filename: result.filename });
});
