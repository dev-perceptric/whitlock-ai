import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ensureLibrary, listPrompts, promptInput } from "@/lib/library";
import { json, readJson, route } from "@/lib/http";

/** The firm's saved prompts, for the Library and the "/" picker in the message box. */
export const GET = route(async (_req, ctx) => {
  await ensureLibrary(ctx.org.id);
  const prompts = await withOrg(ctx.org.id, listPrompts);
  return json({ prompts: prompts.map((p) => ({ id: p.id, title: p.title, prompt: p.prompt })) });
});

export const POST = route(async (req, ctx) => {
  const { title, prompt } = promptInput(await readJson(req));
  const id = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO saved_prompts (org_id, title, prompt, created_by) VALUES ($1, $2, $3, $4) RETURNING id",
      [ctx.org.id, title, prompt, ctx.user.id],
    );
    await audit(db, ctx.org.id, ctx.user.id, "prompt.saved", title, { promptId: r.rows[0].id });
    return r.rows[0].id;
  });
  return json({ id });
});
