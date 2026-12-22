import { withOrg } from "@/lib/db";
import { DOCX_MIME } from "@/lib/docx";
import { fileResponse, route } from "@/lib/http";
import { exportRequest } from "@/lib/request-docx";

/** Download the letter as a Word file. "?second=1" gives the second letter. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const second = new URL(req.url).searchParams.get("second") === "1";
  const { file, filename } = await withOrg(ctx.org.id, (db) => exportRequest(db, ctx.org.id, ctx.user.id, id, second));
  return fileResponse(file, filename, DOCX_MIME);
});
