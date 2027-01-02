import { isUuid } from "@/lib/db";
import { json, notFound, route } from "@/lib/http";
import { readDocument } from "@/lib/reading";

/** A file laid out for reading. `?v=2` reads an older version. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const v = new URL(req.url).searchParams.get("v");
  if (!isUuid(id) || (v !== null && !Number.isInteger(Number(v)))) throw notFound("Document");
  return json(await readDocument(ctx.org.id, ctx.user.id, id, v === null ? null : Number(v)));
});
