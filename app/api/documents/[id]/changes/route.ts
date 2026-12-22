import { z } from "zod";
import { assertWritable } from "@/lib/billing";
import { DOCX_MIME } from "@/lib/docx";
import { listChanges, settle } from "@/lib/file-changes";
import { BAD_REQUEST, fileResponse, HttpError, json, readJson, route } from "@/lib/http";

const MAX_DECISIONS = 5000;
const Body = z.object({
  version: z.number().int(),
  decisions: z.array(z.object({ id: z.string().max(60), accept: z.boolean() })).min(1).max(MAX_DECISIONS),
  save: z.boolean().optional(),
});

/** The tracked changes already in a Word file. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => json(await listChanges(ctx.org.id, ctx.user.id, id)));

/** Accept or reject changes. { save: true } keeps the result as a new version; otherwise it downloads. */
export const POST = route<{ id: string }>(
  async (req, ctx, { id }) => {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(BAD_REQUEST, "Pick at least one change to accept or reject.");
    const { version, decisions, save = false } = parsed.data;
    if (save) await assertWritable(ctx.org.id);
    const made = await settle(ctx.org.id, ctx.user.id, id, version, decisions, save);
    return save ? json({ version: made.version }) : fileResponse(made.file, made.filename, DOCX_MIME);
  },
  { always: true },
);
