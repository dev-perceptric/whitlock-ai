import { DOCX_MIME, safeFilename } from "@/lib/docx";
import { fileResponse } from "@/lib/http";
import { issuesListDocx } from "@/lib/issues-list";
import { reviewForLink } from "@/lib/outlook";

const NOT_FOUND = 404;
const TOKEN_MAX = 100;

/** An issues list Outlook attaches to a reply. The link is random and lasts an hour, so it works without cookies. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params;
  const found = token.length <= TOKEN_MAX ? await reviewForLink(token) : null;
  if (!found) return new Response("Link not found or expired.", { status: NOT_FOUND, headers: { "Cache-Control": "no-store" } });
  const { review, org } = found;
  const file = await issuesListDocx(org.name, review.filename, review.created_at, review.issues);
  return fileResponse(file, safeFilename(`${review.filename} - issues list`, ".docx"), DOCX_MIME);
}
