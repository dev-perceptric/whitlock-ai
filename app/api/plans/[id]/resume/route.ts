import { resumePlan } from "@/lib/task-plans";
import { json, route } from "@/lib/http";

/** Go on from the next step of a stopped or failed plan. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => json({ plan: await resumePlan(ctx.org.id, ctx.user.id, id) }));
