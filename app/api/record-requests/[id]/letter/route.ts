import { withOrg } from "@/lib/db";
import { DOCX_MIME } from "@/lib/docx";
import { fileResponse, route } from "@/lib/http";
import { exportRequest } from "@/lib/request-docx";
import { sentToday } from "@/lib/typed-day";

/** Download the letter as a Word file. "?second=1" gives the second letter. "?today=" is the date where the person is. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const sp = new URL(req.url).searchParams;
  const second = sp.get("second") === "1";
  const { file, filename } = await withOrg(ctx.org.id, (db) => exportRequest(db, ctx.org.id, ctx.user.id, id, second, sentToday(sp.get("today"))));
  return fileResponse(file, filename, DOCX_MIME);
});
