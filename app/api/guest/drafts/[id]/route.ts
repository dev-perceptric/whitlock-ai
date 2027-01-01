import { withOrg } from "@/lib/db";
import { DOCX_MIME, markdownToDocx, safeFilename, sourceNumbers } from "@/lib/docx";
import { guestRoute } from "@/lib/guests";
import { guestDraft, logActivity } from "@/lib/spaces";
import { fileResponse, notFound } from "@/lib/http";

/** Download a draft shared into the guest's Space as a Word file. */
export const GET = guestRoute<{ id: string }>(async (_req, guest, { id }) => {
  const draft = await withOrg(guest.orgId, async (db) => {
    const d = await guestDraft(db, guest.spaceId, id);
    if (d) await logActivity(db, guest.orgId, guest.spaceId, { guestId: guest.guestId }, "draft.downloaded", d.title);
    return d;
  });
  if (!draft) throw notFound("Draft");
  const data = await markdownToDocx(draft.content, draft.title, sourceNumbers(draft.cited));
  return fileResponse(data, safeFilename(draft.title, ".docx"), DOCX_MIME);
});
