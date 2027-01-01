import { withOrg } from "@/lib/db";
import { exportDemand } from "@/lib/demand-docx";
import { DOCX_MIME } from "@/lib/docx";
import { fileResponse, route } from "@/lib/http";
import { sentToday } from "@/lib/typed-day";

/** Download the demand letter as a Word file. "?citations=0" gives the plain copy. "?today=" is the date where the person is. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const sp = new URL(req.url).searchParams;
  const citations = sp.get("citations") !== "0";
  const { file, filename } = await withOrg(ctx.org.id, (db) => exportDemand(db, { orgId: ctx.org.id, userId: ctx.user.id, firm: ctx.org.name, matterId: id, citations, today: sentToday(sp.get("today")) }));
  return fileResponse(file, filename, DOCX_MIME);
});
