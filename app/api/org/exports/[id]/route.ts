import { exportFile } from "@/lib/data-controls";
import { isUuid, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { fileResponse, notFound, route } from "@/lib/http";

/** Download a ready export within its 24 hours. Owners only. */
export const GET = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    if (!isUuid(id)) throw notFound("Export");
    const file = await exportFile(ctx.org.id, id);
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "export.downloaded", "Full export", { exportId: id }));
    return fileResponse(file.data, file.name, "application/zip");
  },
  { owner: true, always: true },
);
