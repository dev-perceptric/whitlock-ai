import { listExports, requestExport } from "@/lib/data-controls";
import { withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";
import type { OrgContext } from "@/lib/auth";
import { requireLead } from "@/lib/matters";

const mine = (ctx: OrgContext, matterId: string) => listExports(ctx.org.id, { matterId, userId: ctx.user.id });
const lead = (ctx: OrgContext, matterId: string) => withOrg(ctx.org.id, (db) => requireLead(db, ctx.user.id, ctx.role, matterId));

/** The exports this person made of one matter. Leads and admins only. */
export const GET = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    await lead(ctx, id);
    return json({ exports: await mine(ctx, id) });
  },
  { always: true },
);

/** Start an export of one matter. It works even when the firm is read-only, so data can always leave. */
export const POST = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    await lead(ctx, id);
    const exportId = await requestExport(ctx.org.id, ctx.user.id, id);
    return json({ id: exportId, exports: await mine(ctx, id) });
  },
  { always: true },
);
