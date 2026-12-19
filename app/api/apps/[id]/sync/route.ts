import { json, route } from "@/lib/http";
import { syncAppNow } from "@/lib/nango-files";

/** Check this connection's imported files for new versions now. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => json({ changed: await syncAppNow(ctx.org.id, ctx.user.id, id) }));
