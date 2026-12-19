import { withOrg } from "@/lib/db";
import { getDocumentSet } from "@/lib/document-set";
import { json, route } from "@/lib/http";

/** A document set and how far along it is. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const set = await withOrg(ctx.org.id, (db) => getDocumentSet(db, ctx.user.id, id));
  return json({ set });
});
