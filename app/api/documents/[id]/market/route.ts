import { json, route } from "@/lib/http";
import { compareDocument } from "@/lib/market";

export const maxDuration = 300;

/** Compare this contract's terms to public contracts and to the firm's own. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => json(await compareDocument(ctx.org.id, ctx.user.id, id)));
