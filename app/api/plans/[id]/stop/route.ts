import { stopPlan } from "@/lib/task-plans";
import { json, route } from "@/lib/http";

/** Stop after the step that is running now. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => json({ plan: await stopPlan(ctx.org.id, ctx.user.id, id) }));
