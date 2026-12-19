import { disableTwoStep, twoStepStatus } from "@/lib/accounts";
import { json, readJson, route } from "@/lib/http";

export const GET = route(async (_req, ctx) => json(await twoStepStatus(ctx.user.id)), { allowMfaSetup: true, always: true });

/** Turn two-step off (needs a current code or a backup code). */
export const DELETE = route(async (req, ctx) => {
  const body = await readJson(req);
  await disableTwoStep(ctx.user.id, typeof body.code === "string" ? body.code : "");
  return json({ ok: true });
}, { always: true });
