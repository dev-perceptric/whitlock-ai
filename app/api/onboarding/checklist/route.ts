import { json, route } from "@/lib/http";
import { hideChecklist } from "@/lib/onboarding";

/** Hide the getting-started checklist for this person. */
export const DELETE = route(async (_req, ctx) => {
  await hideChecklist(ctx.org.id, ctx.user.id);
  return json({ ok: true });
});
