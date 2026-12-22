import { audit } from "@/lib/audit";
import { exportFile } from "@/lib/data-controls";
import { isUuid, withOrg } from "@/lib/db";
import { fileResponse, notFound, route } from "@/lib/http";
import { requireLead } from "@/lib/matters";

/** Download a ready export of one matter, within its 24 hours. Only the person who made it can. */
export const GET = route<{ id: string; exportId: string }>(
  async (_req, ctx, { id, exportId }) => {
    if (!isUuid(exportId)) throw notFound("Export");
    const matter = await withOrg(ctx.org.id, (db) => requireLead(db, ctx.user.id, ctx.role, id));
    const file = await exportFile(ctx.org.id, exportId, id, ctx.user.id);
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "export.downloaded", matter.name, { exportId, matterId: id }));
    return fileResponse(file.data, file.name, "application/zip");
  },
  { always: true },
);
