import { withOrg } from "@/lib/db";
import { exportDemand } from "@/lib/demand-docx";
import { DOCX_MIME } from "@/lib/docx";
import { fileResponse, route } from "@/lib/http";

/** Download the demand letter as a Word file. "?citations=0" gives the plain copy. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const citations = new URL(req.url).searchParams.get("citations") !== "0";
  const { file, filename } = await withOrg(ctx.org.id, (db) => exportDemand(db, { orgId: ctx.org.id, userId: ctx.user.id, firm: ctx.org.name, matterId: id, citations }));
  return fileResponse(file, filename, DOCX_MIME);
});
