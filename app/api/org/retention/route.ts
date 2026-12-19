import { retentionView, runRetention, setRetention } from "@/lib/data-controls";
import { json, readJson, route } from "@/lib/http";

/** The retention rule and what it clears now or soon. Admins only. */
export const GET = route(async (_req, ctx) => json(await retentionView(ctx.org.id)), { admin: true });

/** Set the rule: {days: number} or {days: null} to keep everything. */
export const PATCH = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const days = body.days === null || body.days === "" ? null : Number(body.days);
    await setRetention(ctx.org.id, ctx.user.id, days);
    return json(await retentionView(ctx.org.id));
  },
  { admin: true },
);

/** Apply the rule now, without waiting for the nightly run. */
export const POST = route(
  async (_req, ctx) => {
    const cleared = await runRetention(ctx.org.id, ctx.user.id);
    return json({ cleared, ...(await retentionView(ctx.org.id)) });
  },
  { admin: true },
);
