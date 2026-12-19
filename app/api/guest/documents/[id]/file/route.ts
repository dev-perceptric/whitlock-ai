import { withOrg } from "@/lib/db";
import { getFile } from "@/lib/storage";
import { guestRoute } from "@/lib/guests";
import { guestDocument, logActivity } from "@/lib/spaces";
import { fileResponse, notFound } from "@/lib/http";

/** Download a file shared into the guest's Space. */
export const GET = guestRoute<{ id: string }>(async (_req, guest, { id }) => {
  const doc = await withOrg(guest.orgId, async (db) => {
    const d = await guestDocument(db, guest.spaceId, id);
    if (d) await logActivity(db, guest.orgId, guest.spaceId, { guestId: guest.guestId }, "document.downloaded", d.filename);
    return d;
  });
  if (!doc || !doc.storage_key) throw notFound("Document");
  return fileResponse(await getFile(doc.storage_key), doc.filename, doc.mime_type);
});
