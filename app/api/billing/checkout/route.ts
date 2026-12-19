import { startCheckout } from "@/lib/billing";
import { isPlanId } from "@/lib/plans";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";

/** Open Stripe Checkout for a plan. Owners only. */
export const POST = route(
  async (req, ctx) => {
    const { plan } = await readJson(req);
    if (!isPlanId(plan)) throw new HttpError(BAD_REQUEST, "Pick a plan.");
    return json({ url: await startCheckout(ctx.org.id, ctx.user, plan) });
  },
  { owner: true, always: true },
);
