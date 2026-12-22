import { isUuid } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, notFound, readJson, route } from "@/lib/http";
import { startVersion } from "@/lib/uploads";

/** Start sending a new version of a file: { name, size }. Returns where to send its bytes. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Document");
  const body = await readJson(req);
  if (typeof body.name !== "string" || !body.name || typeof body.size !== "number") throw new HttpError(BAD_REQUEST, "Choose a file to upload.");
  return json({ target: await startVersion(ctx.org.id, ctx.user.id, id, { name: body.name, size: body.size }) });
});
