import { passTwoStep } from "@/lib/accounts";
import { json, readJson, route } from "@/lib/http";

/** Two-step is already on for this person, but this sign-in is older than that: check a code now. */
export const POST = route(
  async (req, ctx) => {
    const body = await readJson(req);
    await passTwoStep(ctx.user.id, ctx.sessionHash, typeof body.code === "string" ? body.code : "");
    return json({ ok: true });
  },
  { allowMfaSetup: true, always: true },
);
