import { json, route } from "@/lib/http";
import { browseApp } from "@/lib/nango-files";

const Q_MAX = 200;

/** List a folder in Box, Dropbox or OneDrive, or search it. ?folder=<id>&q=<words> */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const url = new URL(req.url);
  const items = await browseApp(ctx.org.id, ctx.user.id, id, url.searchParams.get("folder") ?? "", (url.searchParams.get("q") ?? "").slice(0, Q_MAX));
  return json({ items, more: Boolean(items.more) });
});
