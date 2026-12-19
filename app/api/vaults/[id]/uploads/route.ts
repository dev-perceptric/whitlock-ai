import { z } from "zod";
import { requireVault } from "@/lib/access";
import { isUuid, withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError } from "@/lib/errors";
import { json, readJson, route } from "@/lib/http";
import { createBatch, MAX_BATCH_FILES, recentBatches } from "@/lib/uploads";

const RECENT_HOURS = 24;
const MAX_NAME_CHARS = 1000;
const MAX_PATH_CHARS = 2000;

const Body = z.object({
  folderId: z.string().nullish(),
  files: z
    .array(z.object({ name: z.string().min(1).max(MAX_NAME_CHARS), size: z.number().int().nonnegative(), path: z.string().max(MAX_PATH_CHARS).optional() }))
    .min(1)
    .max(MAX_BATCH_FILES),
});

/** Start an upload: one row per file, and where the browser sends each one. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => requireVault(db, ctx.user.id, id, "edit"));
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(BAD_REQUEST, "Send a list of files with names and sizes.");
  const folderId = parsed.data.folderId && isUuid(parsed.data.folderId) ? parsed.data.folderId : null;
  return json(await createBatch(ctx.org.id, ctx.user.id, id, folderId, parsed.data.files));
});

/** This user's uploads to the Vault in the last day, with each file's state. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => requireVault(db, ctx.user.id, id, "see"));
  return json({ batches: await recentBatches(ctx.org.id, ctx.user.id, id, RECENT_HOURS) });
});
