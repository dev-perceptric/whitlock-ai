import { z } from "zod";
import { requireDoc } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { saveTyped } from "@/lib/reading";

const MAX_CHANGES = 5000;
const MAX_TEXT = 50_000;
const text = z.string().max(MAX_TEXT);
const Body = z.object({
  version: z.number().int(),
  typed: z.array(z.object({ paragraph: z.number().int().min(0), was: text, text: text.nullable() })).max(MAX_CHANGES),
  added: z.array(z.object({ after: z.number().int().min(0), texts: z.array(text.min(1)).min(1).max(MAX_CHANGES) })).max(MAX_CHANGES),
});

/** Save typed edits to a Word file as a new version with tracked changes. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  await withOrg(ctx.org.id, (db) => requireDoc(db, ctx.user.id, id, "edit"));
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success || !(parsed.data.typed.length + parsed.data.added.length)) throw new HttpError(BAD_REQUEST, "There are no changes to save.");
  const { version, typed, added } = parsed.data;
  return json(await saveTyped(ctx.org.id, ctx.user, id, version, typed, added));
});
