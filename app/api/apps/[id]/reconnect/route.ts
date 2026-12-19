import { json, route } from "@/lib/http";
import { reconnectSession } from "@/lib/nango";

/** A Nango session to sign in again. The connection keeps its id. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => json(await reconnectSession(ctx.org.id, { id: ctx.user.id, email: ctx.user.email }, id)));
