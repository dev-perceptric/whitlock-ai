import { withOrg } from "@/lib/db";
import { checkStorage } from "@/lib/billing";
import { putFile } from "@/lib/storage";
import { detectType, MAX_UPLOAD_BYTES } from "@/lib/parse";
import { GUEST_UPLOAD_MAX, tooManyFiles } from "@/lib/guest-limits";
import { guestRoute } from "@/lib/guests";
import { logActivity, uploadKey } from "@/lib/spaces";
import { BAD_REQUEST, HttpError, json } from "@/lib/http";

const MAX_NAME = 255;

/** A guest uploads files into the Space inbox. Firm members file them into a Vault. */
export const POST = guestRoute(async (req, guest) => {
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) throw new HttpError(BAD_REQUEST, "Pick a file to upload.");
  if (files.length > GUEST_UPLOAD_MAX) throw new HttpError(BAD_REQUEST, tooManyFiles(files.length));
  const bad = files.find((f) => !detectType(f.name) || f.size === 0 || f.size > MAX_UPLOAD_BYTES);
  if (bad) throw new HttpError(BAD_REQUEST, `${bad.name}: use a PDF, DOCX, XLSX, PPTX, TXT or MD file up to 25 MB.`);
  await checkStorage(guest.orgId, files.reduce((n, f) => n + f.size, 0));
  const saved = await Promise.all(
    files.map(async (file) => {
      const filename = file.name.slice(0, MAX_NAME);
      const id = await withOrg(guest.orgId, async (db) => {
        const r = await db.query<{ id: string }>(
          "INSERT INTO space_uploads (org_id, space_id, guest_id, filename, size_bytes, storage_key) VALUES ($1, $2, $3, $4, $5, '') RETURNING id",
          [guest.orgId, guest.spaceId, guest.guestId, filename, file.size],
        );
        return r.rows[0].id;
      });
      const key = uploadKey(guest.orgId, id);
      await putFile(key, Buffer.from(await file.arrayBuffer()));
      await withOrg(guest.orgId, async (db) => {
        await db.query("UPDATE space_uploads SET storage_key = $2 WHERE id = $1", [id, key]);
        await logActivity(db, guest.orgId, guest.spaceId, { guestId: guest.guestId }, "upload.added", filename);
      });
      return { id, filename };
    }),
  );
  return json({ uploads: saved });
});
