import { isUuid } from "@/lib/db";
import { zipDocuments } from "@/lib/file-tools";
import { readJson, route } from "@/lib/http";

export const maxDuration = 120;

/** Download the picked files as one zip. Like single downloads, it works in a read-only firm. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const ids = Array.isArray(body.ids) ? body.ids.filter(isUuid) : [];
  const zip = await zipDocuments(ctx.org.id, ctx.user.id, ids);
  return new Response(new Uint8Array(zip), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": "attachment; filename*=UTF-8''Whitlock%20files.zip", "Cache-Control": "private, no-store" },
  });
}, { always: true });
