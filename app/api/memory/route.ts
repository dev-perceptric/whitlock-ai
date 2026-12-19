import { withOrg } from "@/lib/db";
import { addMemory, listMemories, memoryOn, setMyMemory } from "@/lib/firm-profile";
import { json, readJson, route } from "@/lib/http";

/** My saved notes and whether memory is on. Nobody else can read them. */
export const GET = route(async (_req, ctx) =>
  json(await withOrg(ctx.org.id, async (db) => ({ notes: await listMemories(db, ctx.user.id), on: await memoryOn(db, ctx.user.id) }))),
);

/** Add a note. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const note = await withOrg(ctx.org.id, (db) => addMemory(db, ctx.org.id, ctx.user.id, typeof body.text === "string" ? body.text : "", "user"));
  return json({ note });
});

/** Turn my memory on or off. */
export const PATCH = route(async (req, ctx) => {
  const body = await readJson(req);
  await withOrg(ctx.org.id, (db) => setMyMemory(db, ctx.org.id, ctx.user.id, body.on !== false));
  return json({ ok: true });
});
