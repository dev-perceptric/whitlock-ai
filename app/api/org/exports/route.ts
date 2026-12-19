import { listExports, requestExport } from "@/lib/data-controls";
import { json, route } from "@/lib/http";

/** Recent full exports. Owners only. */
export const GET = route(async (_req, ctx) => json({ exports: await listExports(ctx.org.id) }), { owner: true, always: true });

/** Start a full export of the firm's data. It works even when the firm is read-only, so data can always leave. */
export const POST = route(
  async (_req, ctx) => {
    const id = await requestExport(ctx.org.id, ctx.user.id);
    return json({ id, exports: await listExports(ctx.org.id) });
  },
  { owner: true, always: true },
);
