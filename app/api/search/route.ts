import { searchEverything } from "@/lib/global-search";
import { json, route } from "@/lib/http";

const QUERY_MAX = 100;

/** Search titles across the firm for the command palette. */
export const GET = route(async (req, ctx) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, QUERY_MAX);
  return json({ hits: await searchEverything(ctx.org.id, ctx.user.id, q) });
});
