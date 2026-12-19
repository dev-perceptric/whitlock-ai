import { portalUrl } from "@/lib/billing";
import { json, route } from "@/lib/http";

/** Open Stripe's billing portal: cards, invoices, tax ids. Owners only. */
export const POST = route(async (_req, ctx) => json({ url: await portalUrl(ctx.org.id) }), { owner: true, always: true });
