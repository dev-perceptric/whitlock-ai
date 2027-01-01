import { isUuid } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { enqueue } from "@/lib/jobs";
import { importFromApp } from "@/lib/nango-files";

export const maxDuration = 300;

const MAX_FILES = 50;
const HOUR_MS = 3_600_000;

/** Import picked files from a connected app (Box, Dropbox, OneDrive) into this Vault. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
  if (!isUuid(body.connectionId) || !ids.length) throw new HttpError(BAD_REQUEST, "Pick a connection and one or more files.");
  if (ids.length > MAX_FILES) throw new HttpError(BAD_REQUEST, `Import at most ${MAX_FILES} files at a time. You picked ${ids.length}.`);
  const folderId = isUuid(body.folderId) ? body.folderId : null;
  const results = await importFromApp(ctx.org.id, ctx.user.id, id, body.connectionId, ids, folderId);
  if (results.some((r) => r.ok)) await enqueue("connector-sync", ctx.org.id, {}, { uniqueKey: `sync:${ctx.org.id}`, delayMs: HOUR_MS });
  return json({ results });
});
