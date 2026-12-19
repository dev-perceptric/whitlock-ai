import { confirmTwoStep } from "@/lib/accounts";
import { json, readJson, route } from "@/lib/http";

/** The first right code turns two-step on. Backup codes are returned once. */
export const POST = route(
  async (req, ctx) => {
    const body = await readJson(req);
    return json({ backupCodes: await confirmTwoStep(ctx.user.id, ctx.sessionHash, typeof body.code === "string" ? body.code : "") });
  },
  { allowMfaSetup: true, always: true },
);
