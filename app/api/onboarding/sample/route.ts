import { json, route } from "@/lib/http";
import { removeSample } from "@/lib/onboarding";

/** Delete the sample Vault and thread. Any member can do it. */
export const DELETE = route(async (_req, ctx) => {
  const removed = await removeSample(ctx.org.id, ctx.user.id);
  return json({ removed });
});
