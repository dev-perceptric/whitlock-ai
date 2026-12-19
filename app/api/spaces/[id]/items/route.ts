import { withOrg } from "@/lib/db";
import { addItem, ITEM_KINDS, removeItem, requireOpenSpace, requireSpace, type ItemKind } from "@/lib/spaces";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";

/** Share a file, thread or draft into the Space: { kind, id }. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const kind = String(body.kind ?? "");
  if (!ITEM_KINDS.has(kind)) throw new HttpError(BAD_REQUEST, "Pick a file, thread or draft.");
  const itemId = await withOrg(ctx.org.id, async (db) => {
    const space = await requireOpenSpace(db, ctx.user.id, id);
    return addItem(db, ctx.org.id, ctx.user.id, space, kind as ItemKind, String(body.id ?? ""));
  });
  return json({ id: itemId });
});

/** Take an item out of the Space (?itemId=...). Guests lose it at once. */
export const DELETE = route<{ id: string }>(async (req, ctx, { id }) => {
  const itemId = new URL(req.url).searchParams.get("itemId") ?? "";
  await withOrg(ctx.org.id, async (db) => {
    await requireSpace(db, ctx.user.id, id);
    await removeItem(db, ctx.org.id, ctx.user.id, id, itemId);
  });
  return json({ ok: true });
});
