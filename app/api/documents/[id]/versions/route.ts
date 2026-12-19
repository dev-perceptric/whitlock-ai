import { isUuid } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, notFound, route } from "@/lib/http";
import { uploadVersion } from "@/lib/versions";

/** Upload a new version of a file (multipart form with one "file"). */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Document");
  const form = await readForm(req);
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(BAD_REQUEST, "Choose a file to upload.");
  const result = await uploadVersion(ctx.org.id, ctx.user.id, id, file);
  return json(result);
});

async function readForm(req: Request): Promise<FormData> {
  try {
    return await req.formData();
  } catch {
    throw new HttpError(BAD_REQUEST, "Upload must be multipart form data.");
  }
}
