import { isUuid } from "@/lib/db";
import { enqueue } from "@/lib/jobs";
import { importFiles } from "@/lib/connectors";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";

const MAX_FILES = 20;
const MAX_ID = 500;
const HOUR_MS = 3_600_000;

/** Import files picked in Google Drive or OneDrive into this Vault. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson<{ connectionId?: unknown; items?: unknown; folderId?: unknown }>(req);
  const ids = Array.isArray(body.items) ? body.items.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= MAX_ID) : [];
  if (!ids.length) throw new HttpError(BAD_REQUEST, "Choose at least one file.");
  if (ids.length > MAX_FILES) throw new HttpError(BAD_REQUEST, `Import at most ${MAX_FILES} files at a time.`);
  if (typeof body.connectionId !== "string") throw new HttpError(BAD_REQUEST, "Choose an account.");
  const folderId = isUuid(body.folderId) ? body.folderId : null;
  const results = await importFiles(ctx.org.id, ctx.user.id, id, body.connectionId, [...new Set(ids)], folderId);
  if (results.some((r) => r.ok)) await enqueue("connector-sync", ctx.org.id, {}, { uniqueKey: `sync:${ctx.org.id}`, delayMs: HOUR_MS });
  return json({ results });
});
