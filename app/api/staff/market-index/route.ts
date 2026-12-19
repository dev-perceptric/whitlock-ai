import { notFound } from "@/lib/errors";
import { json, readJson, route } from "@/lib/http";
import { enqueue } from "@/lib/jobs";
import { isStaff } from "@/lib/numbers";

const MAX_PER_TYPE = 200;
const DEFAULT_PER_TYPE = 80;

/** Whitlock staff only: add public contracts to the market index now. */
export const POST = route(async (req, ctx) => {
  if (!isStaff(ctx.user.email)) throw notFound("Page");
  const body = await readJson(req);
  const perType = Math.min(MAX_PER_TYPE, Math.max(1, Number(body.perType) || DEFAULT_PER_TYPE));
  await enqueue("market-index", null, { once: true, perType }, { uniqueKey: `market-index-now:${Date.now()}`, maxAttempts: 1 });
  return json({ ok: true, perType });
});
