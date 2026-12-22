import { json, route } from "@/lib/http";
import { uploadState } from "@/lib/uploads";

/** How one upload is going. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => json(await uploadState(ctx.org.id, ctx.user.id, id)));
