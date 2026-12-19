import { saveToDms } from "@/lib/dms";
import { json, route } from "@/lib/http";

export const maxDuration = 120;

/** Save this file to iManage or NetDocuments as a new version (or a new document in the matter's workspace). */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => json(await saveToDms(ctx.org.id, ctx.user.id, id)));
