import { closeFirm, undoClose } from "@/lib/data-controls";
import { json, readJson, route } from "@/lib/http";

/** Close the firm: {name} must match. Everything is deleted after 30 days. Owners only. */
export const POST = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const deleteAfter = await closeFirm(ctx.org.id, ctx.user.id, typeof body.name === "string" ? body.name : "");
    return json({ deleteAfter });
  },
  { owner: true, always: true },
);

/** Undo a close before the 30 days are up. */
export const DELETE = route(
  async (_req, ctx) => {
    await undoClose(ctx.org.id, ctx.user.id);
    return json({ ok: true });
  },
  { owner: true, always: true },
);
