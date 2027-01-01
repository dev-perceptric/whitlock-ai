import { json, route } from "@/lib/http";
import { removeSample } from "@/lib/onboarding";

/** Delete the sample's files, table and thread, and its Vault when nothing else is in it. Any member can do it. */
export const DELETE = route(async (_req, ctx) => {
  return json(await removeSample(ctx.org.id, ctx.user.id));
});
