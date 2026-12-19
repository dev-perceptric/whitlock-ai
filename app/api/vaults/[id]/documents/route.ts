import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { getVault, ingestFile, type UploadResult } from "@/lib/vaults";
import { HttpError, json, route } from "@/lib/http";

const MAX_FILES = 20;

export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const vault = await withOrg(ctx.org.id, async (db) => {
    await requireVault(db, ctx.user.id, id, "edit");
    return getVault(db, id);
  });
  if (!vault) throw new HttpError(404, "Vault not found.");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Upload must be multipart form data.");
  }
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) throw new HttpError(400, "Choose at least one file.");
  if (files.length > MAX_FILES) throw new HttpError(400, `Upload at most ${MAX_FILES} files at a time.`);
  const folder = form.get("folderId");
  const folderId = isUuid(folder) ? folder : null;
  const results: UploadResult[] = [];
  for (const file of files) results.push(await ingestFile(ctx.org.id, ctx.user.id, id, file, folderId));
  return json({ results });
});
