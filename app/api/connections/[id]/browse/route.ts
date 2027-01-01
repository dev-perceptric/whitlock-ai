import { browse } from "@/lib/connectors";
import { json, route } from "@/lib/http";

const MAX_QUERY = 200;

/** List one folder (or search) in OneDrive and SharePoint. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const url = new URL(req.url);
  const folder = url.searchParams.get("folder") ?? "";
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY);
  const items = await browse(ctx.org.id, ctx.user.id, id, folder, q);
  return json({ items, more: Boolean(items.more) });
});
